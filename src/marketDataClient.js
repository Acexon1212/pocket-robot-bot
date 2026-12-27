'use strict';

// Independent, read-only Pocket Option market-data source.
// It uses an OTCharts API key, never the user's Pocket Option SSID.
const cache = new Map();
const CACHE_TTL_MS = 30000;

async function fetchPocketOptionCandles(apiKey, symbol, timeframeSeconds = 60) {
  if (!apiKey || !symbol) return null;
  const cacheKey = `${symbol}:${timeframeSeconds}`;
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.candles;
  }

  const url = new URL('https://otcharts.com/v1/candles');
  url.searchParams.set('venue', 'otc');
  url.searchParams.set('symbol', symbol);
  url.searchParams.set('tf', String(timeframeSeconds));
  url.searchParams.set('limit', '250');

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      console.warn(`[MarketData:OTCharts] Candle request failed for ${symbol} (HTTP ${response.status}).`);
      return cached?.candles || null;
    }

    const body = await response.json();
    const rows = Array.isArray(body?.candles) ? body.candles : [];
    const candles = rows.map((c) => ({
      time: Number(c.time),
      open: Number(c.open),
      high: Number(c.high),
      low: Number(c.low),
      close: Number(c.close),
    })).filter((c) =>
      Number.isFinite(c.time) &&
      Number.isFinite(c.open) &&
      Number.isFinite(c.high) &&
      Number.isFinite(c.low) &&
      Number.isFinite(c.close)
    );

    if (candles.length < 30) {
      console.warn(`[MarketData:OTCharts] Insufficient candle history for ${symbol} (${candles.length} bars).`);
      return null;
    }

    cache.set(cacheKey, { fetchedAt: Date.now(), candles });
    console.log(`[MarketData:OTCharts] Loaded ${candles.length} real OTC candles for ${symbol}.`);
    return candles;
  } catch (err) {
    console.warn(`[MarketData:OTCharts] Candle feed unavailable for ${symbol} (${err.name || 'request error'}).`);
    return cached?.candles || null;
  }
}

module.exports = { fetchPocketOptionCandles };
