// Finnhub (https://finnhub.io) — every endpoint used here is on the free plan.
const BASE = 'https://finnhub.io/api/v1';

async function get(path, params = {}, revalidate = 60) {
  const key = process.env.FINNHUB_API_KEY;
  if (!key) return null;
  const qs = new URLSearchParams({ ...params, token: key.trim() });
  try {
    const res = await fetch(`${BASE}${path}?${qs}`, { ...(revalidate === 0 ? { cache: 'no-store' } : { next: { revalidate } }), signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function getQuote(symbol, { fresh = false } = {}) {
  const q = await get('/quote', { symbol }, fresh ? 0 : 60);
  if (!q || !q.c) return null;
  return {
    price: q.c,
    change: q.d,
    changePct: q.dp,
    prevClose: q.pc,
    time: q.t ? new Date(q.t * 1000).toISOString() : null,
    source: 'Finnhub',
  };
}

export async function getProfile(symbol) {
  const p = await get('/stock/profile2', { symbol }, 86400);
  if (!p || !p.name) return null;
  return { name: p.name, exchange: p.exchange, logo: p.logo, industry: p.finnhubIndustry };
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

// Recent headlines (last 14 days) — used only as context for the AI write-up.
export async function getNews(symbol, days = 14) {
  const to = new Date().toISOString().slice(0, 10);
  const from = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
  const data = await get('/company-news', { symbol, from, to }, 3600);
  if (!Array.isArray(data)) return [];
  return data
    .sort((a, b) => b.datetime - a.datetime)
    .slice(0, 8)
    .map((n) => ({ headline: n.headline, source: n.source, url: n.url, date: new Date(n.datetime * 1000).toISOString().slice(0, 10) }));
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
