// Daily OHLCV bars (about 2 years) for support/resistance and the price chart.
// Free sources, no key: Yahoo Finance chart API first, Stooq as a fallback, Alpha Vantage if a key is set.
// Bars are split-adjusted. Cached in 3-hour slots (one starts at 21:00 UTC, right after the US close, for the nightly analysis).
import { freshHeader } from './fresh';

const SLOT = 10800;

const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; stock-analysis-app)' };

// Adjusted and plain daily returns should differ only by a dividend. Yahoo sometimes misplaces a spin-off (Danaher, July 2016:
// +61% in the adjusted price, +4% in reality). When they are far apart, believe the smaller move and rescale the days before it.
export function repairAdj(bars) {
  let k = 1;
  const out = bars.map((b) => ({ ...b }));
  for (let i = bars.length - 1; i > 0; i--) {
    if (out[i].adj) out[i].adj = bars[i].adj * k;
    const a = bars[i].adj / bars[i - 1].adj, c = bars[i].close / bars[i - 1].close;
    if (Math.abs(a - c) > 0.15 && Math.abs(c - 1) < Math.abs(a - 1)) k *= a / c;
  }
  if (out.length && out[0].adj) out[0].adj = bars[0].adj * k;
  return out;
}

async function fromYahoo(symbol, range = '2y', years = 0) {
  const sym = symbol.replace('.', '-');
  for (const host of ['query1', 'query2']) {
    try {
      const url = `https://${host}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?${years ? `period1=${Math.floor(Date.now() / 86400000 - years * 365.25) * 86400}&period2=${Math.floor(Date.now() / 86400000 + 1) * 86400}` : `range=${range}`}&interval=1d&includePrePost=false&events=split&includeAdjustedClose=true`;
      const res = await fetch(url, { headers: { ...UA, ...freshHeader(SLOT) }, next: { revalidate: SLOT }, signal: AbortSignal.timeout(8000) });
      if (!res.ok) continue;
      const data = await res.json();
      const r = data && data.chart && data.chart.result && data.chart.result[0];
      const q = r && r.indicators && r.indicators.quote && r.indicators.quote[0];
      if (!r || !q || !Array.isArray(r.timestamp)) continue;
      const ac = r.indicators.adjclose && r.indicators.adjclose[0] && r.indicators.adjclose[0].adjclose;
      const bars = [];
      r.timestamp.forEach((t, i) => {
        const o = q.open[i], h = q.high[i], l = q.low[i], c = q.close[i];
        if ([o, h, l, c].some((v) => v === null || v === undefined || !isFinite(v))) return;
        bars.push({ date: new Date(t * 1000).toISOString().slice(0, 10), open: o, high: h, low: l, close: c, volume: q.volume[i] || 0, ...(years && ac && ac[i] > 0 ? { adj: ac[i] } : {}) });
      });
      // Is the newest bar still trading? (chart signals only use finished days)
      const t = r.meta && r.meta.regularMarketTime;
      const ny = t ? new Date(t * 1000).toLocaleString('sv-SE', { timeZone: 'America/New_York' }) : null; // "YYYY-MM-DD HH:mm:ss"
      // Yahoo leaves the newest day's row empty for some hours after the close, but its summary already has the numbers.
      const day = ny && ny.slice(0, 10);
      const m = r.meta || {};
      const prevBar = bars[bars.length - 1];
      if (prevBar && day > prevBar.date && ny.slice(11, 16) >= '16:00' && [m.regularMarketPrice, m.regularMarketDayHigh, m.regularMarketDayLow].every((v) => v > 0)) {
        const i = r.timestamp.findIndex((x) => new Date(x * 1000).toISOString().slice(0, 10) === day);
        const o = i >= 0 ? q.open[i] : null;
        const open = Math.min(m.regularMarketDayHigh, Math.max(m.regularMarketDayLow, o > 0 ? o : prevBar.close));
        bars.push({ date: day, open, high: m.regularMarketDayHigh, low: m.regularMarketDayLow, close: m.regularMarketPrice, volume: m.regularMarketVolume || 0, openGuess: !(o > 0) });
      }
      const lastOpen = Boolean(ny && bars.length && ny.slice(0, 10) === bars[bars.length - 1].date && ny.slice(11, 16) < '16:00');
      if (bars.length >= 60) return { bars: years ? repairAdj(bars) : bars, source: 'Yahoo Finance', lastOpen, splits: Object.values((r.events && r.events.splits) || {}).map((x) => ({ date: new Date(x.date * 1000).toISOString().slice(0, 10), ratio: x.numerator / x.denominator })) };
    } catch {}
  }
  return null;
}

async function fromStooq(symbol) {
  try {
    const url = `https://stooq.com/q/d/l/?s=${encodeURIComponent(symbol.toLowerCase().replace('.', '-'))}.us&i=d`;
    const res = await fetch(url, { headers: { ...UA, ...freshHeader(SLOT) }, next: { revalidate: SLOT }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const text = await res.text();
    if (!text.startsWith('Date,')) return null;
    const cutoff = new Date(Date.now() - 2 * 365 * 86400000).toISOString().slice(0, 10);
    const bars = text
      .trim()
      .split('\n')
      .slice(1)
      .map((line) => {
        const [date, o, h, l, c, v] = line.split(',');
        return { date, open: +o, high: +h, low: +l, close: +c, volume: +v || 0 };
      })
      .filter((b) => b.date >= cutoff && [b.open, b.high, b.low, b.close].every((x) => isFinite(x) && x > 0));
    return bars.length >= 60 ? { bars, source: 'Stooq' } : null;
  } catch {
    return null;
  }
}

async function fromAlphaVantage(symbol) {
  const key = process.env.ALPHAVANTAGE_API_KEY;
  if (!key) return null;
  try {
    const url = `https://www.alphavantage.co/query?function=TIME_SERIES_DAILY&symbol=${encodeURIComponent(symbol)}&outputsize=full&apikey=${key}`;
    const res = await fetch(url, { next: { revalidate: 43200 }, signal: AbortSignal.timeout(8000) });
    const data = await res.json();
    const s = data['Time Series (Daily)'];
    if (!s) return null;
    const cutoff = new Date(Date.now() - 2 * 365 * 86400000).toISOString().slice(0, 10);
    const bars = Object.keys(s)
      .filter((d) => d >= cutoff)
      .sort()
      .map((d) => ({ date: d, open: +s[d]['1. open'], high: +s[d]['2. high'], low: +s[d]['3. low'], close: +s[d]['4. close'], volume: +s[d]['5. volume'] }));
    return bars.length >= 60 ? { bars, source: 'Alpha Vantage' } : null;
  } catch {
    return null;
  }
}

// Longer history for the pattern test only.
export const getLongBars = (symbol, range = '5y') => fromYahoo(symbol, range);

// Many years, with dividend-adjusted closes (adj), for the rule tests.
export const getYearsOfBars = (symbol, years) => fromYahoo(symbol, null, years);

export async function getDailyBars(symbol) {
  return (await fromYahoo(symbol)) || (await fromStooq(symbol)) || (await fromAlphaVantage(symbol));
}
