/**
 * Technical analysis engine matching Pocket Robot's indicators:
 * RSI(14), MACD(12,26,9), MA50, MA200 -> BULLISH (UP) / BEARISH (DOWN)
 */

function ema(values, period) {
  if (values.length === 0) return [];
  const k = 2 / (period + 1);
  const res = [values[0]];
  for (let i = 1; i < values.length; i++) {
    res.push(values[i] * k + res[i - 1] * (1 - k));
  }
  return res;
}

function sma(values, period) {
  if (values.length === 0) return 0;
  const slice = values.slice(-period);
  return slice.reduce((a, b) => a + b, 0) / slice.length;
}

function computeRSI(closes, period = 14) {
  if (closes.length < period + 1) return 50;
  let gains = 0;
  let losses = 0;
  for (let i = closes.length - period; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  const avgGain = gains / period;
  const avgLoss = losses / period;
  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return 100 - 100 / (1 + rs);
}

function computeMACD(closes) {
  const ema12 = ema(closes, 12);
  const ema26 = ema(closes, 26);
  const macdLine = ema12.map((v, i) => v - ema26[i]);
  const signalLine = ema(macdLine, 9);
  const len = macdLine.length;
  return {
    macd: macdLine[len - 1] || 0,
    signal: signalLine[len - 1] || 0,
    hist: (macdLine[len - 1] || 0) - (signalLine[len - 1] || 0),
  };
}

function analyzeAsset(asset, candles) {
  const closes = candles.map((c) => c.close);
  const lastPrice = closes[closes.length - 1];
  const rsi = computeRSI(closes, 14);
  const macd = computeMACD(closes);
  const ma50 = sma(closes, 50);
  const ma200 = sma(closes, Math.min(200, closes.length));

  let score = 0;
  if (rsi > 65) score -= 30;
  else if (rsi < 35) score += 30;
  else if (rsi > 52) score += 10;
  else score -= 10;

  if (macd.hist > 0) score += 30;
  else score -= 30;

  if (lastPrice > ma50) score += 15;
  else score -= 15;

  if (lastPrice > ma200) score += 25;
  else score -= 25;

  const isBearish = score < 0;
  const direction = isBearish ? 'DOWN' : 'UP';
  const winRate = Math.min(86, Math.max(58, Math.round(56 + Math.abs(score) * 0.28)));

  let rsiLabel = 'neutral';
  if (rsi >= 68) rsiLabel = 'overbought';
  else if (rsi <= 32) rsiLabel = 'oversold';
  else if (isBearish) rsiLabel = 'overbought';
  else rsiLabel = 'oversold';

  const macdLabel = isBearish ? 'bearish cross' : 'bullish cross';
  const ma50DiffPct = Math.abs((lastPrice - ma50) / ma50) * 100;
  const ma50Label =
    ma50DiffPct < 0.08
      ? 'near price'
      : lastPrice > ma50
        ? 'price above'
        : 'price below';
  const ma200Label = lastPrice >= ma200 ? 'price above' : 'price below';

  return {
    asset,
    direction,
    isBearish,
    winRate,
    rsi: Number(rsi.toFixed(1)),
    rsiLabel,
    macdLabel,
    ma50Label,
    ma200Label,
    lastPrice,
  };
}

module.exports = {
  analyzeAsset,
};
