// Foreign companies (GRAB, NBIS…) give the SEC machine-readable numbers only once or twice a year.
// Yahoo Finance keeps their last five quarters, so it fills the gap. Free, no key; dollars only.
const TYPES = { rev: 'quarterlyOperatingRevenue', op: 'quarterlyOperatingIncome', ni: 'quarterlyNetIncome', fcf: 'quarterlyFreeCashFlow' };

export async function getYahooQuarters(ticker) {
  const s = encodeURIComponent(ticker.replace('.', '-'));
  const now = Math.floor(Date.now() / 86400000) * 86400;
  try {
    const res = await fetch(`https://query1.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/${s}?symbol=${s}&type=${Object.values(TYPES).join(',')}&period1=${now - 86400 * 900}&period2=${now + 86400}`, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; stock-analysis-app)' }, next: { revalidate: 21600 }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    return readYahoo(await res.json());
  } catch {
    return null;
  }
}

export function readYahoo(d) {
  const out = {};
  for (const [k, t] of Object.entries(TYPES)) {
    const r = ((d.timeseries && d.timeseries.result) || []).find((x) => x[t]);
    const list = ((r && r[t]) || []).filter(Boolean);
    if (list.some((x) => x.currencyCode !== 'USD')) return null;
    out[k] = list.map((x) => ({ end: x.asOfDate, val: x.reportedValue.raw })).sort((a, b) => a.end.localeCompare(b.end));
  }
  if (out.rev.length < 4) return null;
  const useOp = out.op.length === out.rev.length;
  return { rev: out.rev, profit: useOp ? out.op : out.ni, profitName: useOp ? 'กำไรจากการดำเนินงาน' : 'กำไรสุทธิ', fcf: out.fcf, source: 'Yahoo Finance' };
}
