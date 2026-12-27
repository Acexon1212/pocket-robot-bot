const { Bot, InlineKeyboard, InputFile } = require('grammy');
const config = require('./config');
const { analyzeAsset } = require('./indicators');
const {
  renderMainMenuCard,
  renderAnalyzingCard,
  renderChoosePairCard,
  renderSignalCard,
  renderResultCard,
} = require('./cardGenerator');

// Per-user state
const sessions = new Map();

function getClientForMode(accountClients, mode = 'DEMO') {
  if (accountClients && accountClients[mode]) return accountClients[mode];
  return accountClients; // Backwards compatibility with the former single-client setup.
}

function connectionStatus(client, expectedMode) {
  if (!client || !client.hasSsid || !client.hasSsid()) return 'Not configured';
  if (expectedMode && client.accountMode && client.accountMode !== expectedMode) {
    return `Inactive (shared session on ${client.accountMode})`;
  }
  if (client.authenticated) return 'Connected ✅';
  if (client.connected) return 'Authenticating...';
  return 'Disconnected';
}

function getSession(userId) {
  if (!sessions.has(userId)) {
    sessions.set(userId, {
      mode: 'DEMO', // DEMO | REAL
      executionMode: config.EXECUTION_MODE, // paper | live
      demoBalance: null,
      realBalance: null,
      tokens: config.INITIAL_TOKENS,
      tradesPerSession: config.DEFAULT_TRADES_PER_SESSION,
      maxSteps: config.DEFAULT_MAX_STEPS,
      scalingFactor: config.DEFAULT_SCALING_FACTOR,
      expirationSeconds: config.DEFAULT_EXPIRATION_SECONDS,
      lastRanked: [],
      selectedSignal: null,
      runningSession: false,
    });
  }
  return sessions.get(userId);
}

function formatMoney(n) {
  return Number(n).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function buildMainMenuCaption(session, accountClients) {
  const realClient = getClientForMode(accountClients, 'REAL');
  const demoClient = getClientForMode(accountClients, 'DEMO');
  const realBal = realClient?.authenticated && Number.isFinite(realClient.realBalance) ? `${formatMoney(realClient.realBalance)} USD` : 'Unavailable — not synced';
  const demoBal = demoClient?.authenticated && Number.isFinite(demoClient.demoBalance) ? `${formatMoney(demoClient.demoBalance)} USD` : 'Unavailable — not synced';
  const modeBadge = session.mode === 'REAL' ? 'REAL 🟢' : 'DEMO 🟡';

  return (
    `<b>Trading mode: ${modeBadge}</b>\n\n` +
    `💰 Real Balance: <code>${realBal}</code>\n` +
    `💰 Demo Balance: <code>${demoBal}</code>\n` +
    `🔷 Available Tokens: <b>${session.tokens}</b>\n\n` +
    `Your bot is ready. Your balance is waiting.\n` +
    `Hit 🚀 <b>Start Autotrade</b>!`
  );
}

function buildMainMenuKeyboard() {
  return new InlineKeyboard()
    .text('🚀 Start Autotrade', 'start_autotrade')
    .row()
    .url('💰 Deposit', config.LINKS.DEPOSIT_URL)
    .text('🔷 Get Tokens', 'get_tokens')
    .row()
    .text('👤 My Account', 'my_account')
    .url('💬 Community', config.LINKS.COMMUNITY_URL)
    .row()
    .text('❓ FAQ', 'faq')
    .row()
    .url('👥 Invite Friends', config.LINKS.INVITE_URL);
}

function buildSettingsView(s, accountClients) {
  const realClient = getClientForMode(accountClients, 'REAL');
  const demoClient = getClientForMode(accountClients, 'DEMO');
  const activeClient = getClientForMode(accountClients, s.mode);
  const realBal = realClient?.authenticated && Number.isFinite(realClient.realBalance) ? `${formatMoney(realClient.realBalance)} USD` : 'Unavailable — not synced';
  const demoBal = demoClient?.authenticated && Number.isFinite(demoClient.demoBalance) ? `${formatMoney(demoClient.demoBalance)} USD` : 'Unavailable — not synced';
  const activeBal = s.mode === 'REAL' ? realBal : demoBal;
  const modeBadge = s.mode === 'REAL' ? 'REAL 🟢' : 'DEMO 🟡';
  const execBadge = s.executionMode === 'live' ? 'LIVE 🔒 (Disabled pending broker verification)' : 'PAPER 🟢 (Safe Simulation)';

  const text =
    `<b>👤 My Account & Bot Settings</b>\n\n` +
    `💰 <b>Real Balance:</b> <code>${realBal}</code>\n` +
    `💰 <b>Demo Balance:</b> <code>${demoBal}</code>\n` +
    `💵 <b>Active (${s.mode}):</b> <code>${activeBal}</code>\n` +
    `🔷 <b>Tokens:</b> <b>${s.tokens}</b>\n\n` +
    `• Trading mode: <b>${modeBadge}</b>\n` +
    `• Execution mode: <b>${execBadge}</b>\n` +
    `• Trades / session: <b>${s.tradesPerSession}</b>\n` +
    `• Max Smart Scaling steps: <b>${s.maxSteps}</b>\n` +
    `• Scaling factor: <b>${s.scalingFactor}x</b>\n` +
    `• Expiration time: <b>${s.expirationSeconds}s</b>\n` +
    `• DEMO connection: <b>${connectionStatus(demoClient, 'DEMO')}</b>\n` +
    `• REAL connection: <b>${connectionStatus(realClient, 'REAL')}</b>\n` +
    `• Active connection: <b>${connectionStatus(activeClient, s.mode)}</b>`;

  const kb = new InlineKeyboard()
    .text(`Switch Account: ${s.mode === 'DEMO' ? 'REAL 🟢' : 'DEMO 🟡'}`, 'toggle_mode')
    .row()
    .text(
      `Execution: ${s.executionMode === 'live' ? 'PAPER 🟢' : 'LIVE 🔒'}`,
      'toggle_exec_mode'
    )
    .row()
    .text('Scaling 2.0x', 'set_scale:2.0')
    .text('Scaling 2.2x', 'set_scale:2.2')
    .row()
    .text('3 Trades', 'set_trades:3')
    .text('5 Trades', 'set_trades:5')
    .row()
    .text('🏠 Main Menu', 'main_menu');

  return { text, kb };
}

function createBot(accountClients) {
  if (!config.TELEGRAM_BOT_TOKEN) {
    throw new Error('TELEGRAM_BOT_TOKEN is missing in environment variables.');
  }

  const bot = new Bot(config.TELEGRAM_BOT_TOKEN);

  bot.command('start', async (ctx) => {
    const session = getSession(ctx.from.id);
    const png = renderMainMenuCard();
    await ctx.replyWithPhoto(new InputFile(png, 'menu.png'), {
      caption: buildMainMenuCaption(session, accountClients),
      parse_mode: 'HTML',
      reply_markup: buildMainMenuKeyboard(),
    });
  });

  bot.callbackQuery('main_menu', async (ctx) => {
    await ctx.answerCallbackQuery();
    const session = getSession(ctx.from.id);
    const png = renderMainMenuCard();
    await ctx.replyWithPhoto(new InputFile(png, 'menu.png'), {
      caption: buildMainMenuCaption(session, accountClients),
      parse_mode: 'HTML',
      reply_markup: buildMainMenuKeyboard(),
    });
  });

  bot.callbackQuery('my_account', async (ctx) => {
    await ctx.answerCallbackQuery();
    const s = getSession(ctx.from.id);
    const { text, kb } = buildSettingsView(s, accountClients);
    await ctx.reply(text, { parse_mode: 'HTML', reply_markup: kb });
  });

  bot.callbackQuery('toggle_mode', async (ctx) => {
    const s = getSession(ctx.from.id);
    if (s.runningSession) {
      await ctx.answerCallbackQuery({ text: 'Finish the current session before switching accounts.', show_alert: true });
      return;
    }
    const nextMode = s.mode === 'DEMO' ? 'REAL' : 'DEMO';
    const nextClient = getClientForMode(accountClients, nextMode);
    if (!nextClient || !nextClient.hasSsid()) {
      await ctx.answerCallbackQuery({ text: 'Pocket Option session is not configured in Render.', show_alert: true });
      return;
    }
    try {
      if (typeof nextClient.setAccountMode === 'function') {
        nextClient.setAccountMode(nextMode);
      }
    } catch (err) {
      await ctx.answerCallbackQuery({ text: err.message || 'Could not switch account mode.', show_alert: true });
      return;
    }
    // A single credential has one active account mode for the whole bot.
    // Synchronize every Telegram user's session to avoid cross-user mode races.
    for (const otherSession of sessions.values()) {
      otherSession.mode = nextMode;
      otherSession.lastRanked = [];
      otherSession.selectedSignal = null;
      otherSession.selectedSignalMode = null;
    }
    s.mode = nextMode;
    await ctx.answerCallbackQuery({
      text: `Switching to ${s.mode}; waiting for Pocket Option to authenticate.`
    });
    const { text, kb } = buildSettingsView(s, accountClients);
    try {
      await ctx.editMessageText(text, { parse_mode: 'HTML', reply_markup: kb });
    } catch {
      await ctx.reply(text, { parse_mode: 'HTML', reply_markup: kb });
    }
  });

  bot.callbackQuery('toggle_exec_mode', async (ctx) => {
    const s = getSession(ctx.from.id);
    if (s.executionMode === 'live') {
      s.executionMode = 'paper';
      await ctx.answerCallbackQuery({ text: 'PAPER mode enabled.' });
    } else {
      await ctx.answerCallbackQuery({
        text: 'LIVE orders are locked until broker acknowledgements and real outcomes are verified.',
        show_alert: true,
      });
      return;
    }
    const { text, kb } = buildSettingsView(s, accountClients);
    try {
      await ctx.editMessageText(text, { parse_mode: 'HTML', reply_markup: kb });
    } catch {
      await ctx.reply(text, { parse_mode: 'HTML', reply_markup: kb });
    }
  });

  bot.callbackQuery(/^set_scale:(.+)$/, async (ctx) => {
    const s = getSession(ctx.from.id);
    s.scalingFactor = Number(ctx.match[1]);
    await ctx.answerCallbackQuery({ text: `Scaling set to ${s.scalingFactor}x` });
    const { text, kb } = buildSettingsView(s, accountClients);
    try {
      await ctx.editMessageText(text, { parse_mode: 'HTML', reply_markup: kb });
    } catch {
      // ignore unchanged
    }
  });

  bot.callbackQuery(/^set_trades:(\d+)$/, async (ctx) => {
    const s = getSession(ctx.from.id);
    s.tradesPerSession = Number(ctx.match[1]);
    await ctx.answerCallbackQuery({ text: `Trades/session set to ${s.tradesPerSession}` });
    const { text, kb } = buildSettingsView(s, accountClients);
    try {
      await ctx.editMessageText(text, { parse_mode: 'HTML', reply_markup: kb });
    } catch {
      // ignore unchanged
    }
  });

  bot.callbackQuery('get_tokens', async (ctx) => {
    await ctx.answerCallbackQuery();
    await ctx.reply(
      `🔷 <b>Tokens</b>\n\nTokens are tracked per completed trade step. Contact support or visit Deposit to manage your balance.`,
      {
        parse_mode: 'HTML',
        reply_markup: new InlineKeyboard()
          .url('💬 Support', config.LINKS.SUPPORT_URL)
          .text('🏠 Main Menu', 'main_menu'),
      }
    );
  });

  bot.callbackQuery('faq', async (ctx) => {
    await ctx.answerCallbackQuery();
    await ctx.reply(
      `❓ <b>FAQ</b>\n\n` +
        `1. Tap <b>🚀 Start Autotrade</b> to scan assets using RSI, MACD, MA50 & MA200.\n` +
        `2. Pick one of the top 4 pairs ranked by win rate.\n` +
        `3. Choose your base trade amount (<b>$1, $3, $5, $10 RISK, $20 RISK</b>).\n` +
        `4. The bot runs your session with <b>Smart Scaling</b> (${config.DEFAULT_SCALING_FACTOR}x, up to ${config.DEFAULT_MAX_STEPS} steps) and posts a live log + Profit/Loss card.\n\n` +
        `<i>Default execution mode is <b>${config.EXECUTION_MODE.toUpperCase()}</b>. Trading carries financial risk.</i>`,
      {
        parse_mode: 'HTML',
        reply_markup: new InlineKeyboard().text('🏠 Main Menu', 'main_menu'),
      }
    );
  });

  bot.callbackQuery('start_autotrade', async (ctx) => {
    await ctx.answerCallbackQuery({ text: 'Scanning markets...' });
    const session = getSession(ctx.from.id);
    const activeClient = getClientForMode(accountClients, session.mode);
    if (!activeClient || !activeClient.hasSsid()) {
      await ctx.reply(`The ${session.mode} Pocket Option SSID is not configured in Render.`);
      return;
    }
    if (!activeClient.authenticated) {
      await ctx.reply(`The ${session.mode} Pocket Option account is not authenticated yet. Check its SSID and Render logs, then try again.`);
      return;
    }

    const analyzingMsg = await ctx.replyWithPhoto(
      new InputFile(renderAnalyzingCard(), 'analyzing.png'),
      {
        caption: `🤖 <b>AI is reading the market...</b>\n\nScanning...\n<code>RSI · MACD · MA50 · MA200</code>`,
        parse_mode: 'HTML',
      }
    );

    // Analyse only genuine broker candles. Never rank synthetic/random data.
    const results = [];
    for (const asset of config.OTC_ASSETS) {
      const candles = await activeClient.getCandles(asset, 60);
      if (!Array.isArray(candles) || candles.length < 30) continue;
      results.push(analyzeAsset(asset, candles));
    }
    results.sort((a, b) => b.winRate - a.winRate);
    const top4 = results.slice(0, 4);
    session.lastRanked = top4;

    if (top4.length === 0) {
      try {
        await bot.api.editMessageCaption(ctx.chat.id, analyzingMsg.message_id, {
          caption: '⚠️ <b>No verified market candles available.</b>\n\nPocket Option is not authenticated or has not supplied candle history. No signal was generated. Please try again when live market data is available.',
          parse_mode: 'HTML',
        });
      } catch {
        await ctx.reply('⚠️ No verified market candles available. No signal was generated.');
      }
      return;
    }

    // Brief caption update reflects the actual number of assets analysed.
    try {
      await bot.api.editMessageCaption(ctx.chat.id, analyzingMsg.message_id, {
        caption: `🤖 <b>AI is reading the market...</b>\n\nAssets analysed: <b>${results.length}</b>\n<code>RSI · MACD · MA50 · MA200</code>`,
        parse_mode: 'HTML',
      });
    } catch {
      // ignore if unchanged
    }
    await new Promise((r) => setTimeout(r, 700));

    const lines = top4
      .map(
        (item, idx) =>
          `${idx === 0 ? '🏆' : '✅'} <b>${item.asset.display}</b>: Win rate <b>${item.winRate}%</b>`
      )
      .join('\n');

    const kb = new InlineKeyboard();
    top4.forEach((item, idx) => {
      kb.text(
        `${idx === 0 ? '🏆 ' : ''}${item.asset.display}`,
        `pick_pair:${idx}`
      ).row();
    });
    kb.text('🏠 Main Menu', 'main_menu');

    await ctx.replyWithPhoto(new InputFile(renderChoosePairCard(), 'pairs.png'), {
      caption:
        `🤖 <b>Bot Prediction:</b>\n\n` +
        `Highest chance to win right now:\n\n` +
        `${lines}\n\n` +
        `👇 Make your choice below`,
      parse_mode: 'HTML',
      reply_markup: kb,
    });
  });

  bot.callbackQuery(/^pick_pair:(\d+)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const session = getSession(ctx.from.id);
    const idx = Number(ctx.match[1]);
    const sig = session.lastRanked[idx];
    if (!sig) {
      await ctx.reply('Please tap 🚀 Start Autotrade again to refresh pairs.');
      return;
    }
    session.selectedSignal = sig;
    session.selectedSignalMode = session.mode;

    const header = sig.isBearish
      ? '🚨 <b>Strong Bearish Setup Detected</b>'
      : '🚀 <b>Strong Bullish Setup Detected</b>';
    const dirLabel = sig.isBearish ? 'DOWN 🔻' : 'UP 🔺';

    const kb = new InlineKeyboard()
      .text('$1', 'run_amount:1')
      .text('$3', 'run_amount:3')
      .text('$5', 'run_amount:5')
      .row()
      .text('$10 RISK', 'run_amount:10')
      .text('$20 RISK', 'run_amount:20')
      .row()
      .text('🏠 Main Menu', 'main_menu');

    await ctx.replyWithPhoto(
      new InputFile(renderSignalCard(sig.isBearish), 'signal.png'),
      {
        caption:
          `${header}\n\n` +
          `Trading pair: <code>#${sig.asset.symbol}</code>\n` +
          `RSI:         <code>${sig.rsiLabel} (${sig.rsi})</code>\n` +
          `MACD:        <code>${sig.macdLabel}</code>\n` +
          `MA50:        <code>${sig.ma50Label}</code>\n` +
          `MA200:       <code>${sig.ma200Label}</code>\n` +
          `Direction:   <b>${dirLabel}</b>\n\n` +
          `Select trade amount 👇`,
        parse_mode: 'HTML',
        reply_markup: kb,
      }
    );
  });

  bot.callbackQuery(/^run_amount:(\d+)$/, async (ctx) => {
    const session = getSession(ctx.from.id);
    if (session.runningSession) {
      await ctx.answerCallbackQuery({ text: 'A trade session is already running!' });
      return;
    }
    const sig = session.selectedSignal;
    if (!sig) {
      await ctx.answerCallbackQuery({ text: 'Pick a pair first.' });
      return;
    }
    if (session.selectedSignalMode && session.selectedSignalMode !== session.mode) {
      session.selectedSignal = null;
      await ctx.answerCallbackQuery({ text: 'Account changed. Scan again on the selected account.', show_alert: true });
      return;
    }
    if (session.mode === 'REAL') {
      await ctx.answerCallbackQuery({
        text: 'REAL account is available for connection and balance checks only. Order execution is not enabled.',
        show_alert: true,
      });
      return;
    }
    if (session.executionMode === 'live') {
      await ctx.answerCallbackQuery({ text: 'LIVE execution is locked pending verified broker order/results handling. Switch to PAPER mode.', show_alert: true });
      return;
    }
    const activeClient = getClientForMode(accountClients, session.mode);
    if (!activeClient || !activeClient.authenticated) {
      await ctx.answerCallbackQuery({ text: `${session.mode} account is not authenticated.`, show_alert: true });
      return;
    }

    await ctx.answerCallbackQuery({ text: 'Starting trade session...' });
    session.runningSession = true;

    const baseAmount = Number(ctx.match[1]);
    const isDemo = session.mode === 'DEMO';

    try {
      await ctx.editMessageCaption({
        caption:
          `Trading pair: <b>${sig.asset.display}</b>\n` +
          `Amount: <b>${baseAmount.toFixed(1)} USD</b>\n` +
          `Expiration time: <b>${session.expirationSeconds}s</b>\n` +
          `Strategy: <b>Custom 🦅</b> (${session.executionMode.toUpperCase()} / ${session.mode})`,
        parse_mode: 'HTML',
      });
    } catch {
      // ignore
    }

    const logLines = ['<b>Trade session initialized...</b>\n'];
    const logMsg = await ctx.reply(logLines.join('\n'), { parse_mode: 'HTML' });

    let sessionNet = 0;
    let tokensUsed = 0;

    for (let tradeNum = 1; tradeNum <= session.tradesPerSession; tradeNum++) {
      let currentAmount = baseAmount;
      for (let step = 1; step <= session.maxSteps; step++) {
        tokensUsed += 1;
        const result = await activeClient.executeTrade({
          asset: sig.asset,
          direction: sig.direction,
          amount: currentAmount,
          durationSeconds: session.expirationSeconds,
          isDemo,
          winRate: sig.winRate,
          executionMode: session.executionMode,
        });

        sessionNet += result.netDelta;
        const amtLabel = `$${Number(currentAmount.toFixed(1))}`;

        if (result.outcome === 'WIN') {
          logLines.push(
            `🟢 Trade ${tradeNum}|Step ${step}| 💰 ${amtLabel} → <b>+$${result.payoutAmount.toFixed(1)}</b>`
          );
        } else if (result.outcome === 'DRAW') {
          logLines.push(
            `🟡 Trade ${tradeNum}|Step ${step}| 💰 ${amtLabel} → <b>=$${currentAmount.toFixed(1)}</b>`
          );
        } else {
          logLines.push(
            `🔴 Trade ${tradeNum}|Step ${step}| 💰 ${amtLabel} → <b>-$${currentAmount.toFixed(1)}</b>`
          );
        }

        const shouldScale =
          result.outcome !== 'WIN' && step < session.maxSteps;
        if (shouldScale) {
          logLines.push(`  • <i>Smart Scaling activated</i>`);
          currentAmount =
            result.outcome === 'DRAW'
              ? currentAmount
              : Number((currentAmount * session.scalingFactor).toFixed(1));
        }

        try {
          await bot.api.editMessageText(
            ctx.chat.id,
            logMsg.message_id,
            logLines.join('\n'),
            { parse_mode: 'HTML' }
          );
        } catch {
          // ignore rate-limit or unchanged
        }

        if (result.outcome === 'WIN') break;
      }
    }

    // Update balance & tokens
    // Paper outcomes are simulations; never add them to the broker balance.
    session.tokens = Math.max(0, session.tokens - tokensUsed);
    session.runningSession = false;

    const isProfit = sessionNet >= 0;
    const brokerBalance = activeClient.authenticated
      ? (isDemo ? activeClient.demoBalance : activeClient.realBalance)
      : null;
    const balanceLabel = Number.isFinite(brokerBalance)
      ? `${formatMoney(brokerBalance)} USD`
      : 'Unavailable — broker balance not synced';
    const resultKb = new InlineKeyboard()
      .text('🚀 New Trade', 'start_autotrade')
      .row()
      .text('🏠 Main Menu', 'main_menu')
      .text('⚙️ Manual Mode', 'my_account');

    await ctx.replyWithPhoto(new InputFile(renderResultCard(isProfit), 'result.png'), {
      caption:
        `${isProfit ? '🎉 <b>Victory! Trade completed 🚀</b>' : '⚠️ <b>Session ended</b>'}\n\n` +
        `🔸 Result: <b>${sessionNet >= 0 ? '' : '-'}${Math.abs(sessionNet).toFixed(2)} USD</b>\n` +
        `🔸 Broker balance: <b>${balanceLabel}</b>\n` +
        `🔸 Paper P/L (simulation only): <b>${sessionNet.toFixed(2)} USD</b>\n` +
        `🔸 Tokens used: <b>${tokensUsed}</b>\n\n` +
        `${isProfit ? '🔥 Momentum is on your side. Keep going? 💪' : 'Adjust your settings and try again.'}`,
      parse_mode: 'HTML',
      reply_markup: resultKb,
    });
  });

  bot.catch((err) => {
    console.error('[Bot] Unhandled error:', err);
  });

  return bot;
}

module.exports = {
  createBot,
};
