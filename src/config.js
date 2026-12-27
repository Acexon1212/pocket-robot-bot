require('dotenv').config();

const OTC_ASSETS = [
  { display: 'CSCO OTC', symbol: 'CSCO_otc', payout: 0.92, basePrice: 54.25 },
  { display: 'LBP/USD OTC', symbol: 'LBPUSD_otc', payout: 0.89, basePrice: 1.042 },
  { display: 'NZD/JPY OTC', symbol: 'NZDJPY_otc', payout: 0.91, basePrice: 91.15 },
  { display: 'GBP/JPY OTC', symbol: 'GBPJPY_otc', payout: 0.90, basePrice: 197.82 },
  { display: 'EUR/USD OTC', symbol: 'EURUSD_otc', payout: 0.92, basePrice: 1.0845 },
  { display: 'GBP/USD OTC', symbol: 'GBPUSD_otc', payout: 0.88, basePrice: 1.2985 },
  { display: 'USD/JPY OTC', symbol: 'USDJPY_otc', payout: 0.91, basePrice: 152.35 },
  { display: 'AUD/CAD OTC', symbol: 'AUDCAD_otc', payout: 0.87, basePrice: 0.9171 },
];

module.exports = {
  TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN || '',
  // One authenticated session is reused; account mode is selected at reconnect time.
  POCKET_OPTION_SSID:
    process.env.POCKET_OPTION_SSID ||
    process.env.POCKET_OPTION_DEMO_SSID ||
    process.env.POCKET_OPTION_REAL_SSID ||
    '',
  // Empty by default: the client selects the correct regional endpoint for DEMO/REAL.
  POCKET_OPTION_WS_URL: process.env.POCKET_OPTION_WS_URL || '',
  // Optional read-only OTC candle feed; key is stored only in Render env.
  OTCHARTS_API_KEY: process.env.OTCHARTS_API_KEY || '',
  EXECUTION_MODE: (process.env.EXECUTION_MODE || 'paper').toLowerCase(),
  DEFAULT_TRADES_PER_SESSION: Number(process.env.DEFAULT_TRADES_PER_SESSION || 5),
  DEFAULT_MAX_STEPS: Number(process.env.DEFAULT_MAX_STEPS || 6),
  DEFAULT_SCALING_FACTOR: Number(process.env.DEFAULT_SCALING_FACTOR || 2.2),
  DEFAULT_EXPIRATION_SECONDS: Number(process.env.DEFAULT_EXPIRATION_SECONDS || 10),
  INITIAL_DEMO_BALANCE: Number(process.env.INITIAL_DEMO_BALANCE || 10000),
  INITIAL_TOKENS: Number(process.env.INITIAL_TOKENS || 100),
  BOT_NAME: process.env.BOT_NAME || 'POCKET ROBOT',
  PORT: Number(process.env.PORT || 3000),
  RENDER_EXTERNAL_URL: process.env.RENDER_EXTERNAL_URL || '',
  LINKS: {
    DEPOSIT_URL: process.env.DEPOSIT_URL || 'https://pocketoption.com',
    COMMUNITY_URL: process.env.COMMUNITY_URL || 'https://t.me/Telegram',
    SUPPORT_URL: process.env.SUPPORT_URL || 'https://t.me/Telegram',
    INVITE_URL: process.env.INVITE_URL || 'https://t.me/Telegram',
  },
  OTC_ASSETS,
};
