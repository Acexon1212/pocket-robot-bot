const express = require('express');
const { webhookCallback } = require('grammy');
const config = require('./config');
const { PocketOptionClient } = require('./pocketOptionClient');
require('./brokerFix');
const { createBot } = require('./bot');

async function main() {
  const sharedAccountClient = new PocketOptionClient(
    config.POCKET_OPTION_SSID,
    config.POCKET_OPTION_WS_URL,
    config.EXECUTION_MODE,
    'DEMO'
  );
  // Both UI modes point to one session. setAccountMode() reconnects it with
  // the selected isDemo flag; it does not create a second authenticated session.
  const accountClients = {
    DEMO: sharedAccountClient,
    REAL: sharedAccountClient,
  };
  sharedAccountClient.connect();

  const bot = createBot(accountClients);

  const app = express();
  app.use(express.json());

  app.get('/', (_req, res) => {
    res.json({
      ok: true,
      bot: config.BOT_NAME,
      executionMode: config.EXECUTION_MODE,
      pocketOption: {
        accountMode: sharedAccountClient.accountMode,
        connected: sharedAccountClient.connected,
        authenticated: sharedAccountClient.authenticated,
        sessionConfigured: sharedAccountClient.hasSsid(),
      },
    });
  });

  app.get('/health', (_req, res) => {
    res.status(200).send('OK');
  });

  if (config.RENDER_EXTERNAL_URL) {
    const webhookPath = '/telegram-webhook';
    const webhookUrl = `${config.RENDER_EXTERNAL_URL.replace(/\/$/, '')}${webhookPath}`;
    // Trade sessions outlast the webhook time limit, so answer Telegram and keep working.
    app.use(webhookPath, webhookCallback(bot, 'express', { onTimeout: 'return' }));
    const registerWebhook = async () => {
      try {
        await bot.api.setWebhook(webhookUrl);
        console.log('[Bot] Telegram webhook registered.');
      } catch {
        // Do not terminate the web service on a transient Telegram API timeout.
        // Retry without logging the Bot API URL, which contains the bot token.
        console.error('[Bot] Telegram webhook registration failed; server remains online. Retrying in 30 seconds.');
        const retry = setTimeout(registerWebhook, 30000);
        if (typeof retry.unref === 'function') retry.unref();
      }
    };
    app.listen(config.PORT, () => {
      console.log(`[Server] Listening on port ${config.PORT} (webhook mode)`);
      void registerWebhook();
    });
  } else {
    app.listen(config.PORT, () => {
      console.log(`[Server] Listening on port ${config.PORT} (polling mode)`);
    });
    await bot.api.deleteWebhook({ drop_pending_updates: true });
    bot.start();
    console.log('[Bot] Started long polling.');
  }
}

main().catch((err) => {
  console.error('[Fatal]', err);
  process.exit(1);
});
