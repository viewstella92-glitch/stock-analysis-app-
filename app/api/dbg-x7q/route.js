import { NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;
const K = () => process.env.FINNHUB_API_KEY.trim();
async function fh(p, q) { const r = await fetch(`https://finnhub.io/api/v1${p}?${new URLSearchParams({ ...q, token: K() })}`, { cache: 'no-store' }); return r.ok ? r.json() : { status: r.status }; }
export async function GET(req) {
  const t = new URL(req.url).searchParams.get('t') || 'JPM';
  const [m, prof, peers] = await Promise.all([fh('/stock/metric', { symbol: t, metric: 'all' }), fh('/stock/profile2', { symbol: t }), fh('/stock/peers', { symbol: t })]);
  const q = (m.series && m.series.quarterly) || {};
  const a = (m.series && m.series.annual) || {};
  const pick = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, (v || []).slice(0, 2)]));
  const mk = m.metric || {};
  const want = Object.fromEntries(Object.entries(mk).filter(([k]) => /book|pb|ps|sales|fcf|cash|dividend|payout|roe|beta|marketCap|enterprise|ev/i.test(k)));
  let y = null;
  try { const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${t}?range=5d&interval=1d`, { headers: { 'User-Agent': 'Mozilla/5.0' }, cache: 'no-store' }); const d = await r.json(); y = d.chart.result[0].meta; } catch (e) { y = String(e); }
  return NextResponse.json({ industry: prof.finnhubIndustry, peers, quarterlyKeys: Object.keys(q), annualKeys: Object.keys(a), q: pick(q), want, yahooMeta: y });
}
