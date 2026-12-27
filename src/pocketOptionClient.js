const WebSocket = require('ws');
const config = require('./config');
const { fetchPocketOptionCandles } = require('./marketDataClient');

/**
 * Pocket Option WebSocket client supporting:
 * - SSID authentication
 * - Live real/demo balance tracking
 * - Live candle history + fallback synthetic candles
 * - Paper (simulated) or Live (openOrder) trade execution
 */
class PocketOptionClient {
  constructor(ssid, wsUrl, executionMode = 'paper', accountMode = 'DEMO') {
    this.rawSsid = (ssid || '').trim();
    this.wsUrlOverride = wsUrl || '';
    this.wsUrl = this.wsUrlOverride || this.resolveWsUrl();
    this.executionMode = executionMode;
    this.accountMode = accountMode === 'REAL' ? 'REAL' : 'DEMO';
    this.ws = null;
    this.connected = false;
    this.authenticated = false;
    this.realBalance = null;
    this.demoBalance = null;
    this.candlesBySymbol = new Map();
    this.pendingHistoryResolvers = new Map();
    this.reconnectTimer = null;
    this.orderSeq = 1;
    this.switchingAccountMode = false;
    this.authRejected = false;
  }

  resolveWsUrl() {
    if (this.accountMode === 'DEMO') {
      return 'wss://demo-api-eu.po.market/socket.io/?EIO=4&transport=websocket';
    }
    return 'wss://api-eu.po.market/socket.io/?EIO=4&transport=websocket';
  }

  hasSsid() {
    return Boolean(this.rawSsid);
  }

  setAccountMode(mode) {
    const nextMode = mode === 'REAL' ? 'REAL' : 'DEMO';
    if (!this.hasSsid()) {
      throw new Error('Pocket Option session is not configured.');
    }
    if (nextMode === this.accountMode) return false;

    this.accountMode = nextMode;
    this.wsUrl = this.wsUrlOverride || this.resolveWsUrl();
    this.authRejected = false;
    this.authenticated = false;
    this.candlesBySymbol.clear();
    for (const resolve of this.pendingHistoryResolvers.values()) resolve(null);
    this.pendingHistoryResolvers.clear();
    clearTimeout(this.reconnectTimer);

    // Re-authenticate the same credential with the selected account flag.
    if (this.ws && (
      this.ws.readyState === WebSocket.OPEN ||
      this.ws.readyState === WebSocket.CONNECTING
    )) {
      this.switchingAccountMode = true;
      this.ws.close();
    } else {
      this.connect();
    }
    console.log(`[PocketOption] Account mode changed to ${nextMode}; reconnecting the shared session.`);
    return true;
  }

  formatAuthFrame() {
    if (!this.rawSsid) return null;
    const expectedDemo = this.accountMode === 'DEMO' ? 1 : 0;

    // A complete browser-captured Socket.IO auth frame is forwarded verbatim.
    // Do not rename fields, drop optional flags, or rewrite isDemo: the broker
    // may require fields added after this client was written.
    if (this.rawSsid.startsWith('42')) {
      try {
        const packet = JSON.parse(this.rawSsid.slice(2));
        const auth = Array.isArray(packet) && packet[0] === 'auth' ? packet[1] : null;
        if (!auth || typeof auth !== 'object' || typeof auth.session !== 'string' || !auth.session) {
          console.warn('[PocketOption] Rejected malformed captured auth frame (required fields unavailable).');
          return null;
        }
        if (Number(auth.isDemo) !== expectedDemo) {
          console.warn('[PocketOption] Captured session account type does not match selected account mode; refusing to rewrite it.');
          return null;
        }
        return this.rawSsid;
      } catch {
        console.warn('[PocketOption] Captured auth frame is not valid JSON.');
        return null;
      }
    }

    // A bare JSON auth object is wrapped without changing any of its fields.
    if (this.rawSsid.startsWith('{')) {
      try {
        const auth = JSON.parse(this.rawSsid);
        if (!auth || typeof auth !== 'object' || typeof auth.session !== 'string' || !auth.session) return null;
        if (Number(auth.isDemo) !== expectedDemo) return null;
        return `42["auth",${JSON.stringify(auth)}]`;
      } catch {
        return null;
      }
    }

    // Never invent uid/platform values or convert sessionToken into session.
    console.warn('[PocketOption] Bare session value rejected; a complete captured auth frame is required.');
    return null;
  }

  connect() {
    if (this.authRejected) {
      console.warn(`[PocketOption:${this.accountMode}] Reconnect paused because the server rejected authentication. Correct the session before reconnecting.`);
      return;
    }
    if (!this.hasSsid()) {
      console.log(
        `[PocketOption:${this.accountMode}] SSID not set — this account connection is disabled.`
      );
      return;
    }
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN ||
        this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    try {
      this.ws = new WebSocket(this.wsUrl, {
        headers: {
          Origin: 'https://pocketoption.com',
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        },
      });

      this.ws.on('open', () => {
        this.connected = true;
        console.log(`[PocketOption:${this.accountMode}] WebSocket connected.`);
      });

      this.ws.on('upgrade', (response) => {
        console.log(`[PocketOption:${this.accountMode}] Upgrade accepted (HTTP ${response.statusCode || 'unknown'}).`);
      });

      this.ws.on('message', (raw) => {
        const frame = raw.toString();
        // Log only protocol frame type/length; never log credentials or payload contents.
        const frameType = frame.startsWith('0') ? 'engine-open'
          : frame.startsWith('40') ? 'namespace-connect'
          : frame.startsWith('42') ? 'socket-event'
          : frame === '2' ? 'ping'
          : frame === '3' ? 'pong'
          : 'other';
        console.log(`[PocketOption:${this.accountMode}] Received ${frameType} frame (${frame.length} chars).`);
        this.handleMessage(frame);
      });

      this.ws.on('close', (code, reason) => {
        this.connected = false;
        this.authenticated = false;
        const delay = this.authRejected ? 0 : (this.switchingAccountMode ? 300 : 10000);
        this.switchingAccountMode = false;
        console.warn(`[PocketOption:${this.accountMode}] WebSocket closed (code ${code}, reason length ${reason ? reason.length : 0}). Reconnecting in ${delay}ms...`);
        clearTimeout(this.reconnectTimer);
        if (!this.authRejected) this.reconnectTimer = setTimeout(() => this.connect(), delay);
      });

      this.ws.on('unexpected-response', (_request, response) => {
        console.warn(`[PocketOption:${this.accountMode}] Handshake rejected (HTTP ${response.statusCode || 'unknown'}).`);
      });

      this.ws.on('error', (err) => {
        console.warn(`[PocketOption:${this.accountMode}] WebSocket error (${err.code || 'no-code'}): ${err.message}`);
      });
    } catch (err) {
      console.warn('[PocketOption] Failed to open WebSocket:', err.message);
    }
  }

  handleMessage(msg) {
    if (msg === '2') {
      this.sendRaw('3');
      return;
    }
    if (msg.startsWith('0{')) {
      this.sendRaw('40');
      return;
    }
    if (msg.startsWith('40')) {
      const authFrame = this.formatAuthFrame();
      if (authFrame) {
        // Safe diagnostics only: never log the session, UID, or payload values.
        let shape = { parseable: false, hasSession: false, hasUid: false, hasIsDemo: false, hasPlatform: false, isDemo: null };
        try {
          const packet = authFrame.startsWith('42[') ? JSON.parse(authFrame.slice(2)) : null;
          const auth = Array.isArray(packet) && packet[0] === 'auth' ? packet[1] : null;
          if (auth && typeof auth === 'object') {
            shape = {
              parseable: true,
              hasSession: typeof auth.session === 'string' && auth.session.length > 0,
              hasUid: auth.uid !== undefined && auth.uid !== null && String(auth.uid).length > 0,
              hasIsDemo: auth.isDemo !== undefined,
              hasPlatform: auth.platform !== undefined,
              isDemo: auth.isDemo === 1 || auth.isDemo === '1' ? 1 : auth.isDemo === 0 || auth.isDemo === '0' ? 0 : 'unexpected',
            };
          }
        } catch {
          // Keep diagnostics credential-free if parsing fails.
        }
        console.log(`[PocketOption:${this.accountMode}] Auth payload shape: ${JSON.stringify(shape)}.`);
        this.sendRaw(authFrame);
      }
      return;
    }
    if (msg.startsWith('42')) {
      try {
        const [event, data] = JSON.parse(msg.slice(2));
        if (event === 'NotAuthorized') {
          this.authRejected = true;
          this.authenticated = false;
          console.error(`[PocketOption:${this.accountMode}] Broker rejected the supplied session (NotAuthorized). Automatic reconnect stopped.`);
          return;
        }
        console.log(`[PocketOption:${this.accountMode}] Socket.IO event received: ${String(event).slice(0, 48)}.`);
        if (event === 'successauth' || event === 'auth') {
          this.authenticated = true;
          console.log(`[PocketOption:${this.accountMode}] Authenticated with SSID.`);
        }
        if (event === 'successupdateBalance' || event === 'updateBalance') {
          if (typeof data?.balance === 'number') {
            const incomingMode = data.isDemo === undefined
              ? this.accountMode
              : (Number(data.isDemo) === 1 ? 'DEMO' : 'REAL');
            if (incomingMode !== this.accountMode) {
              console.warn(`[PocketOption:${this.accountMode}] Ignored balance update tagged for ${incomingMode}.`);
            } else if (this.accountMode === 'DEMO') {
              this.demoBalance = data.balance;
            } else {
              this.realBalance = data.balance;
            }
          }
        }
        if ((event === 'loadHistoryPeriod' || event === 'history') && data) {
          const symbol = data.asset || data.symbol;
          const candles = Array.isArray(data.candles)
            ? data.candles.map((c) => ({
                time: c[0] || c.time,
                open: Number(c[1] ?? c.open),
                close: Number(c[2] ?? c.close),
                high: Number(c[3] ?? c.high),
                low: Number(c[4] ?? c.low),
              }))
            : [];
          if (symbol && candles.length > 0) {
            this.candlesBySymbol.set(symbol, candles);
            const resolver = this.pendingHistoryResolvers.get(symbol);
            if (resolver) {
              resolver(candles);
              this.pendingHistoryResolvers.delete(symbol);
            }
          }
        }
      } catch {
        // Ignore non-JSON frames
      }
    }
  }

  sendRaw(data) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(data);
    }
  }

  async getCandles(asset, periodSeconds = 60) {
    const symbol = asset.symbol;
    if (this.authenticated && this.ws && this.ws.readyState === WebSocket.OPEN) {
      const cached = this.candlesBySymbol.get(symbol);
      if (cached && cached.length >= 30) {
        return cached;
      }

      const promise = new Promise((resolve) => {
        const timer = setTimeout(() => {
          this.pendingHistoryResolvers.delete(symbol);
          resolve(null);
        }, 1800);
        this.pendingHistoryResolvers.set(symbol, (candles) => {
          clearTimeout(timer);
          resolve(candles);
        });
      });

      this.sendRaw(`42["changeSymbol",{"asset":"${symbol}","period":${periodSeconds}}]`);
      this.sendRaw(
        `42["loadHistoryPeriod",{"asset":"${symbol}","index":0,"time":${Math.floor(
          Date.now() / 1000
        )},"offset":3600,"period":${periodSeconds}}]`
      );

      const live = await promise;
      if (live && live.length >= 20) return live;
    }

    // No fabricated candles: callers must treat missing broker history as
    // unavailable market data rather than analysing random synthetic prices.
    // Independent read-only Pocket Option OTC feed; it does not use the broker SSID.
    const externalCandles = await fetchPocketOptionCandles(
      config.OTCHARTS_API_KEY,
      symbol,
      periodSeconds
    );
    return externalCandles;
  }

  buildSyntheticCandles(basePrice, periodSeconds, count = 80) {
    const candles = [];
    const vol = basePrice * 0.0005;
    let price = basePrice - vol * (Math.random() - 0.5) * 8;
    const now = Math.floor(Date.now() / 1000);
    for (let i = count; i > 0; i--) {
      const open = price;
      const close = Math.max(basePrice * 0.9, open + (Math.random() - 0.495) * vol * 2.2);
      candles.push({
        time: now - i * periodSeconds,
        open,
        close,
        high: Math.max(open, close) + Math.random() * vol,
        low: Math.min(open, close) - Math.random() * vol,
      });
      price = close;
    }
    return candles;
  }

  /**
   * Executes a single trade step.
   * Returns { outcome: 'WIN' | 'LOSS' | 'DRAW', payoutAmount, netDelta, mode }
   */
  async executeTrade({ asset, direction, amount, durationSeconds, isDemo, winRate, executionMode }) {
    const mode = (executionMode || this.executionMode || 'paper').toLowerCase();
    const requestedAccount = isDemo ? 'DEMO' : 'REAL';
    if (requestedAccount !== this.accountMode) {
      throw new Error(`Account mismatch: ${requestedAccount} trade routed to ${this.accountMode} connection.`);
    }
    if (mode === 'live') {
      throw new Error('Live order submission is disabled until broker acknowledgements and actual outcomes are implemented.');
    }
    const action = direction === 'UP' ? 'call' : 'put';

    if (
      mode === 'live' &&
      this.authenticated &&
      this.ws &&
      this.ws.readyState === WebSocket.OPEN
    ) {
      const requestId = `pr_${Date.now()}_${this.orderSeq++}`;
      const orderPayload = {
        asset: asset.symbol,
        amount: Number(amount.toFixed(2)),
        action,
        isDemo: isDemo ? 1 : 0,
        requestId,
        optionType: 100,
        time: durationSeconds,
      };
      this.sendRaw(`42["openOrder",${JSON.stringify(orderPayload)}]`);
      console.log(`[PocketOption] Sent LIVE openOrder:`, orderPayload);
    }

    // Wait briefly (in paper mode keep snappy; in live mode wait for expiration)
    const waitMs =
      mode === 'live' && this.authenticated
        ? Math.max(1000, durationSeconds * 1000)
        : 650;
    await new Promise((r) => setTimeout(r, waitMs));

    // Determine outcome for paper/simulation tracking
    const r = Math.random();
    const winProb = Math.min(0.75, Math.max(0.45, (winRate || 62) / 100));
    const drawProb = 0.06;

    if (r < drawProb) {
      return {
        outcome: 'DRAW',
        payoutAmount: Number(amount.toFixed(2)),
        netDelta: 0,
        mode,
      };
    }
    if (r < drawProb + winProb) {
      const totalReturn = Number((amount * (1 + asset.payout)).toFixed(2));
      const profit = Number((totalReturn - amount).toFixed(2));
      return {
        outcome: 'WIN',
        payoutAmount: totalReturn,
        netDelta: profit,
        mode,
      };
    }
    return {
      outcome: 'LOSS',
      payoutAmount: 0,
      netDelta: -Number(amount.toFixed(2)),
      mode,
    };
  }
}

module.exports = {
  PocketOptionClient,
};
