const BASE = 'https://finnhub.io/api/v1';

async function get(path, params = {}, revalidate = 60) {
  const key = process.env.FINNHUB_API_KEY;
  if (!key) return null;
  const qs = new URLSearchParams({ ...params, token: key.trim() });
  try {
    const res = await fetch(`${BASE}${path}?${qs}`, { next: { revalidate } });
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
  return {
    peTTM: x.peTTM ?? x.peExclExtraTTM ?? x.peBasicExclExtraTTM ?? null,
    high52: x['52WeekHigh'] ?? null,
    low52: x['52WeekLow'] ?? null,
    ytdReturn: x.yearToDatePriceReturnDaily ?? null,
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
