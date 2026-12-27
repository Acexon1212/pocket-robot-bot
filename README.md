# Pocket Robot Bot

Telegram auto-trade & Smart Scaling bot matching the Pocket Robot workflow, with Pocket Option SSID WebSocket integration, AI market scanner (RSI, MACD, MA50, MA200), live session log, and dynamic PNG cards.

## Features

- **Main Menu**: `Trading mode (REAL/DEMO)`, Real & Demo balances, Available Tokens, `🚀 Start Autotrade`, `💰 Deposit`, `🔷 Get Tokens`, `👤 My Account`, `💬 Community`, `❓ FAQ`, `👥 Invite Friends`
- **AI Market Scanner**: Ranks the top 4 OTC pairs by win rate using RSI(14), MACD, MA50, and MA200
- **Signal & Amount Selection**: Dynamic red/green `BEARISH SIGNAL` / `BULLISH SIGNAL` PNG card with `$1`, `$3`, `$5`, `$10 RISK`, `$20 RISK`
- **Smart Scaling Session**: Live-updating trade log (`Trade 1|Step 1`, `Smart Scaling activated`, configurable trades/session, max steps, scaling factor, expiration time)
- **Result Card**: Green `PROFIT` or red `LOSS` card with result, updated balance, tokens used, `🚀 New Trade`, `🏠 Main Menu`, `⚙️ Manual Mode`
- **Safe Default**: Starts in `EXECUTION_MODE=paper` (simulated execution) until you explicitly switch to `EXECUTION_MODE=live` with your `POCKET_OPTION_SSID`.

## Render & GitHub Deployment

1. Push to a new GitHub repo (e.g. `pocket-robot-bot`).
2. In Render: **New + → Blueprint** and connect the repo (`render.yaml` is included).
3. Add `TELEGRAM_BOT_TOKEN` (and `POCKET_OPTION_SSID` when ready).
4. Keep `EXECUTION_MODE=paper` while testing; change to `live` only when you are ready for live WebSocket orders.
