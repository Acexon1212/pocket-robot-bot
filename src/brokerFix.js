// Fixes for pocketOptionClient: binary messages (balances, history) and real DEMO orders.
const { PocketOptionClient } = require('./pocketOptionClient');

const P = PocketOptionClient.prototype;
const handle = P.handleMessage;
const paperTrade = P.executeTrade;
const switchMode = P.setAccountMode;

P.handleMessage = function (msg) {
  // Pocket Option sends "451-[event, placeholder]" and then the data in a binary frame.
  const head = msg.match(/^45\d+-/);
  if (head) {
    try { this.pendingEvent = JSON.parse(msg.slice(head[0].length))[0]; } catch { this.pendingEvent = null; }
    return undefined;
  }
  if (this.pendingEvent && (msg.startsWith('{') || msg.startsWith('['))) {
    const event = this.pendingEvent;
    this.pendingEvent = null;
    let data;
    try { data = JSON.parse(msg); } catch { return undefined; }
    this.onOrderEvent(event, data);
    if (data && Array.isArray(data.data) && !data.candles) data.candles = data.data;
    return handle.call(this, `42${JSON.stringify([event, data])}`);
  }
  if (msg.startsWith('42')) {
    try { this.onOrderEvent(...JSON.parse(msg.slice(2))); } catch { /* not JSON */ }
  }
  return handle.call(this, msg);
};

P.onOrderEvent = function (event, data) {
  // The server does not always send "successauth". Account data only follows a login,
  // so treat it as proof and stop the timer that would drop this connection.
  if (!this.authenticated && (event === 'updateAssets' || event === 'successupdateBalance')) {
    this.authenticated = true;
    clearTimeout(this.authTimer);
    this.authTimer = null;
    console.log(`[PocketOption:${this.accountMode}] Session accepted (${event}).`);
    this.sendRaw('42["ps"]');
  }
  if (!this.orders || !data) return;
  if (event === 'successopenOrder') {
    const order = this.orders.get(Number(data.requestId));
    if (order) order.id = data.id;
  } else if (event === 'failopenOrder') {
    for (const [key, order] of this.orders) {
      this.orders.delete(key);
      order.reject(new Error(`Order refused: ${data.error || 'unknown reason'}`));
    }
  } else if (event === 'successcloseOrder') {
    for (const deal of data.deals || []) {
      for (const [key, order] of this.orders) {
        if (order.id === deal.id) {
          this.orders.delete(key);
          order.resolve(Number(deal.profit));
        }
      }
    }
  }
};

// DEMO_ORDERS=on places real orders on the demo account. Real money is never traded.
P.executeTrade = async function (options) {
  if (process.env.DEMO_ORDERS !== 'on') return paperTrade.call(this, options);
  const { asset, direction, amount, durationSeconds, isDemo } = options;
  if (!isDemo || this.accountMode !== 'DEMO') throw new Error('Real-money orders are switched off.');
  if (!this.authenticated) throw new Error('Demo session is not connected. Refresh the SSID.');

  if (!this.orders) this.orders = new Map();
  const requestId = Date.now();
  const profit = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      this.orders.delete(requestId);
      reject(new Error('No result from Pocket Option. Check the demo account before retrying.'));
    }, (durationSeconds + 30) * 1000);
    this.orders.set(requestId, {
      id: null,
      resolve: (value) => { clearTimeout(timer); resolve(value); },
      reject: (error) => { clearTimeout(timer); reject(error); },
    });
    this.sendRaw(`42["openOrder",${JSON.stringify({
      asset: asset.symbol,
      amount: Number(amount.toFixed(2)),
      action: direction === 'UP' ? 'call' : 'put',
      isDemo: 1,
      requestId,
      optionType: 100,
      time: durationSeconds,
    })}]`);
  });

  const outcome = profit > 0 ? 'WIN' : profit < 0 ? 'LOSS' : 'DRAW';
  const payoutAmount = outcome === 'WIN' ? Number((amount + profit).toFixed(2)) : outcome === 'DRAW' ? amount : 0;
  return { outcome, payoutAmount, netDelta: outcome === 'LOSS' ? -amount : profit, mode: 'demo' };
};

// The real balance needs its own SSID, captured while on the real account.
P.setAccountMode = function (mode) {
  if (!this.demoSsid) this.demoSsid = this.rawSsid;
  if (mode === 'REAL') {
    const real = (process.env.POCKET_OPTION_SSID_REAL || '').trim();
    if (!real) throw new Error('Add POCKET_OPTION_SSID_REAL in Render to see the real balance.');
    this.rawSsid = real;
  } else {
    this.rawSsid = this.demoSsid;
  }
  return switchMode.call(this, mode);
};
