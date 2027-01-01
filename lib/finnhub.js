// Finnhub (https://finnhub.io) — every endpoint used here is on the free plan.
import { freshHeader } from './fresh';

const BASE = 'https://finnhub.io/api/v1';

async function get(path, params = {}, revalidate = 60, exact = false) {
  const key = process.env.FINNHUB_API_KEY;
  if (!key) return null;
  const qs = new URLSearchParams({ ...params, token: key.trim() });
  try {
    const res = await fetch(`${BASE}${path}?${qs}`, { ...(revalidate === 0 ? { cache: 'no-store' } : { next: { revalidate }, ...(exact ? { headers: freshHeader(revalidate) } : {}) }), signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

// Backup source when Finnhub is down, over its limit, or has no data: Yahoo Finance chart "meta" (free, no key).
async function yahooMeta(symbol, revalidate) {
  const sym = symbol.replace('.', '-');
  for (const host of ['query1', 'query2']) {
    try {
      const res = await fetch(`https://${host}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=5d&interval=1d`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; stock-analysis-app)', ...(revalidate ? freshHeader(revalidate) : {}) },
        ...(revalidate === 0 ? { cache: 'no-store' } : { next: { revalidate } }),
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) continue;
      const d = await res.json();
      const m = d && d.chart && d.chart.result && d.chart.result[0] && d.chart.result[0].meta;
      if (m && m.regularMarketPrice) return m;
    } catch {}
  }
  return null;
}

export async function getQuote(symbol, { fresh = false } = {}) {
  const q = await get('/quote', { symbol }, fresh ? 0 : 60, true);
  if (q && q.c) {
    return {
      price: q.c,
      change: q.d,
      changePct: q.dp,
      prevClose: q.pc,
      time: q.t ? new Date(q.t * 1000).toISOString() : null,
      source: 'Finnhub',
    };
  }
  const y = await yahooMeta(symbol, fresh ? 0 : 60);
  if (!y) return null;
  const prev = y.chartPreviousClose || y.previousClose || null;
  return {
    price: y.regularMarketPrice,
    change: prev ? y.regularMarketPrice - prev : null,
    changePct: prev ? ((y.regularMarketPrice - prev) / prev) * 100 : null,
    prevClose: prev,
    time: y.regularMarketTime ? new Date(y.regularMarketTime * 1000).toISOString() : null,
    source: 'Yahoo Finance (สำรอง)',
  };
}

export async function getProfile(symbol) {
  const p = await get('/stock/profile2', { symbol }, 86400);
  if (p && p.name) return { name: p.name, exchange: p.exchange, logo: p.logo, industry: p.finnhubIndustry, source: 'Finnhub' };
  const y = await yahooMeta(symbol, 86400);
  return y ? { name: y.longName || y.shortName || symbol, exchange: y.fullExchangeName || '', logo: null, industry: null, source: 'Yahoo Finance (สำรอง)' } : null;
}

export async function getMetrics(symbol) {
  const m = await get('/stock/metric', { symbol, metric: 'all' }, 3600);
  const x = m && m.metric;
  if (!x) return null;
  const q = (m.series && m.series.quarterly) || {};
  // Quarterly P/E history (newest first from Finnhub) → keep the last ~5 years
  const peSeries = (q.peTTM || q.pe || (m.series && m.series.annual && m.series.annual.pe) || [])
    .map((p) => ({ period: p.period, v: Number(p.v) }))
    .filter((p) => p.v > 0 && p.v < 300)
    .sort((a, b) => String(b.period).localeCompare(String(a.period))) // newest first
    .slice(0, 20);
  const ser = (arr, max = 300) =>
    (arr || [])
      .map((p) => ({ period: p.period, v: Number(p.v) }))
      .filter((p) => isFinite(p.v) && p.v > 0 && p.v < max)
      .sort((a, b) => String(b.period).localeCompare(String(a.period)))
      .slice(0, 20);
  const a = (m.series && m.series.annual) || {};
  return {
    peTTM: x.peTTM ?? x.peExclExtraTTM ?? x.peBasicExclExtraTTM ?? null,
    epsTTM: x.epsTTM ?? x.epsExclExtraItemsTTM ?? null,
    high52: x['52WeekHigh'] ?? null,
    low52: x['52WeekLow'] ?? null,
    high52Date: x['52WeekHighDate'] ?? null,
    low52Date: x['52WeekLowDate'] ?? null,
    ytdReturn: x.yearToDatePriceReturnDaily ?? null,
    revenueGrowthTTM: x.revenueGrowthTTMYoy ?? null,
    epsGrowthTTM: x.epsGrowthTTMYoy ?? null,
    peSeries,
    // extra inputs for valuing banks, REITs, cyclical and loss-making companies
    pbSeries: ser(q.pb, 50),
    psSeries: ser(q.psTTM, 200),
    evEbitdaSeries: ser(q.evEbitdaTTM, 200),
    evLatest: (q.ev && q.ev[0] && Number(q.ev[0].v)) || null, // millions USD
    epsAnnual: (a.eps || []).map((p) => ({ period: p.period, v: Number(p.v) })).filter((p) => isFinite(p.v)).sort((x, y) => String(y.period).localeCompare(String(x.period))).slice(0, 10),
    peAnnual: ser(a.pe, 300).slice(0, 10),
    bvps: x.bookValuePerShareQuarterly ?? x.bookValuePerShareAnnual ?? null,
    roe: x.roeTTM ?? null, // percent
    pb: x.pbQuarterly ?? x.pb ?? null,
    psTTM: x.psTTM ?? null,
    salesPerShare: x.revenuePerShareTTM ?? null,
    marketCap: x.marketCapitalization ?? null, // millions USD
    dividendYield: x.currentDividendYieldTTM ?? x.dividendYieldIndicatedAnnual ?? null,
    source: 'Finnhub',
  };
}

export async function getNextEarnings(symbol) {
  const from = new Date().toISOString().slice(0, 10);
  const to = new Date(Date.now() + 200 * 86400000).toISOString().slice(0, 10);
  const data = await get('/calendar/earnings', { symbol, from, to }, 21600);
  const list = (data && data.earningsCalendar) || [];
  const next = list.filter((e) => e.symbol === symbol).sort((a, b) => a.date.localeCompare(b.date))[0];
  if (!next) return null;
  return { date: next.date, epsEstimate: next.epsEstimate, revenueEstimate: next.revenueEstimate, source: 'Finnhub' };
}

// Last 4 reported quarters: actual EPS vs analyst estimate.
export async function getEarningsHistory(symbol) {
  const data = await get('/stock/earnings', { symbol }, 21600);
  if (!Array.isArray(data)) return [];
  return data
    .filter((e) => e.actual !== null && e.actual !== undefined)
    .map((e) => ({ period: e.period, actual: e.actual, estimate: e.estimate, surprisePct: e.surprisePercent }))
    .sort((a, b) => b.period.localeCompare(a.period));
}

// Analyst buy/hold/sell counts (latest month).
export async function getRecommendation(symbol) {
  const data = await get('/stock/recommendation', { symbol }, 43200);
  if (!Array.isArray(data) || !data.length) return null;
  const r = data.sort((a, b) => b.period.localeCompare(a.period))[0];
  const buy = (r.strongBuy || 0) + (r.buy || 0);
  const sell = (r.strongSell || 0) + (r.sell || 0);
  const total = buy + sell + (r.hold || 0);
  return total ? { period: r.period, buy, hold: r.hold || 0, sell, total, buyPct: (buy / total) * 100 } : null;
}

// Companies in the same industry (Finnhub's own grouping), without the stock itself.
export async function getPeers(symbol) {
  const data = await get('/stock/peers', { symbol }, 86400);
  if (!Array.isArray(data)) return [];
  return [...new Set(data)].filter((t) => t && t !== symbol && !t.includes('.'));
}

// One headline metric per peer, for "cheap or expensive versus its group".
export async function getPeerMetric(symbol) {
  const m = await get('/stock/metric', { symbol, metric: 'all' }, 86400);
  const x = m && m.metric;
  if (!x) return null;
  return {
    symbol,
    pe: x.peTTM ?? x.peExclExtraTTM ?? null,
    pb: x.pbQuarterly ?? x.pb ?? null,
    ps: x.psTTM ?? null,
    evEbitda: x.evEbitdaTTM ?? null,
    marketCap: x.marketCapitalization ?? null,
  };
}

// Recent headlines (last 14 days) — used only as context for the AI write-up.
export async function getNews(symbol, days = 14) {
  const to = new Date().toISOString().slice(0, 10);
  const from = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
  const data = await get('/company-news', { symbol, from, to }, 3600);
  if (!Array.isArray(data)) return [];
  return data
    .sort((a, b) => b.datetime - a.datetime)
    .slice(0, 8)
    .map((n) => ({ headline: n.headline, summary: (n.summary || '').replace(/\s+/g, ' ').slice(0, 300), source: n.source, url: n.url, date: new Date(n.datetime * 1000).toISOString().slice(0, 10) }));
}

// Symbol search for the add-stock box: Finnhub (good at company names) + SEC ticker list (good at ticker prefixes,
// ordered by company size). Only US listings without share-class dots.
export async function searchSymbols(q) {
  const { searchSecTickers } = await import('./sec');
  const [data, sec] = await Promise.all([get('/search', { q, exchange: 'US' }, 86400), searchSecTickers(q)]);
  const up = q.toUpperCase().trim();
  const word = new RegExp(`(^|[^A-Z])${up.replace(/[^A-Z0-9 ]/g, '')}`);
  const pool = new Map();
  for (const r of sec) pool.set(r.symbol, { symbol: r.symbol, name: r.name, type: 'Common Stock', size: r.rank });
  ((data && data.result) || []).forEach((r, i) => {
    if (!r.symbol || r.symbol.includes('.') || !/^(Common Stock|ADR|REIT)$/i.test(r.type || 'Common Stock')) return;
    const prev = pool.get(r.symbol);
    pool.set(r.symbol, { symbol: r.symbol, name: r.description || (prev && prev.name), type: r.type, size: prev ? prev.size : 5000 + i });
  });
  const scored = [...pool.values()].map((x) => {
    const name = (x.name || '').toUpperCase();
    // best single reason it matched (ticker vs company name), not the sum of both
    const bySymbol = x.symbol === up ? 1000 : x.symbol.startsWith(up) ? 500 - x.symbol.length * 10 : 0;
    const byName = name.startsWith(up) ? 450 : word.test(name) ? 300 : 0;
    let s = Math.max(bySymbol, byName);
    if (s === 0) return null;
    s -= Math.log10(x.size + 1) * 40; // bigger companies (lower SEC rank) first among similar matches
    return { symbol: x.symbol, name: x.name, type: x.type, s };
  });
  return scored
    .filter(Boolean)
    .sort((a, b) => b.s - a.s)
    .slice(0, 8)
    .map(({ symbol, name, type }) => ({ symbol, name, type }));
}

// Short news for the home page: company news with summary + image (last `days` days).
export async function getShortNews(symbol, { days = 3, limit = 4 } = {}) {
  const to = new Date().toISOString().slice(0, 10);
  const from = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
  const data = await get('/company-news', { symbol, from, to }, 1800);
  if (!Array.isArray(data)) return [];
  const seen = new Set();
  return data
    .filter((n) => n.headline && !seen.has(n.headline) && seen.add(n.headline))
    .sort((a, b) => b.datetime - a.datetime)
    .slice(0, limit)
    .map((n) => ({
      id: String(n.id || n.url),
      headline: n.headline,
      summary: (n.summary || '').slice(0, 400),
      source: n.source,
      url: n.url,
      image: n.image || null,
      time: new Date(n.datetime * 1000).toISOString(),
    }));
}

// Market-wide headlines (free "general" category).
export async function getMarketNews(limit = 4) {
  const data = await get('/news', { category: 'general' }, 1800);
  if (!Array.isArray(data)) return [];
  return data
    .filter((n) => n.headline)
    .sort((a, b) => b.datetime - a.datetime)
    .slice(0, limit)
    .map((n) => ({
      id: String(n.id || n.url),
      headline: n.headline,
      summary: (n.summary || '').slice(0, 400),
      source: n.source,
      url: n.url,
      image: n.image || null,
      time: new Date(n.datetime * 1000).toISOString(),
    }));
}
