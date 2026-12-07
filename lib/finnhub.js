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

// Symbol search for the add-stock box (US-listed common stocks and ADRs only).
export async function searchSymbols(q) {
  const data = await get('/search', { q, exchange: 'US' }, 86400);
  const list = (data && data.result) || [];
  const up = q.toUpperCase().trim();
  const word = new RegExp(`(^|[^A-Z])${up.replace(/[^A-Z0-9 ]/g, '')}`); // query at the start of a word in the name
  const score = (r, i) => {
    const sym = r.symbol;
    const name = (r.description || '').toUpperCase();
    let s = 0;
    if (sym === up) s += 1000;
    else if (sym.startsWith(up)) s += 500 - sym.length * 10;
    if (name.startsWith(up)) s += 300;
    else if (word.test(name)) s += 150;
    if (s === 0) return 0; // no ticker or name-word match → drop
    if (r.type === 'Common Stock') s += 20;
    return s - i * 0.5; // keep Finnhub's own relevance order as the tie-breaker
  };
  return list
    .map((r, i) => ({ r, i }))
    .filter(({ r }) => r.symbol && !r.symbol.includes('.') && /^(Common Stock|ADR|REIT)$/i.test(r.type || 'Common Stock'))
    .map(({ r, i }) => ({ symbol: r.symbol, name: r.description, type: r.type, s: score(r, i) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, 8)
    .map(({ symbol, name, type }) => ({ symbol, name, type }));
}
