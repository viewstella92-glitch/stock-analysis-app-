import { annualHistory } from './yearly';
import { toQuarters, allQuarters } from './quarters';
import { readRelease } from './release';
import { getYahooQuarters } from './yquarters';

const UA = () => process.env.SEC_USER_AGENT || 'StockAnalysisApp (personal use) contact@example.com';

export const secHeaders = () => ({ 'User-Agent': UA() });

async function secFetch(url, revalidate) {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA(), Accept: 'application/json' }, next: { revalidate }, signal: AbortSignal.timeout(12000) });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function getCik(ticker) {
  const map = await secFetch('https://www.sec.gov/files/company_tickers.json', 86400);
  if (!map) return null;
  const t = ticker.toUpperCase();
  for (const k of Object.keys(map)) {
    if (map[k].ticker === t) return String(map[k].cik_str).padStart(10, '0');
  }
  return null;
}

const DAY = 86400000;
const days = (a, b) => (new Date(b) - new Date(a)) / DAY;

function latestInstant(entries) {
  if (!entries || !entries.length) return null;
  const list = entries.filter((e) => !e.start && (e.form || '').startsWith('10-'));
  list.sort((a, b) => a.end.localeCompare(b.end) || a.filed.localeCompare(b.filed));
  const e = list[list.length - 1];
  return e ? { end: e.end, val: e.val, form: e.form, filed: e.filed } : null;
}

function pick(facts, tags, unit = 'USD') {
  const g = facts && facts['us-gaap'];
  if (!g) return null;
  let best = null;
  for (const t of tags) {
    const u = g[t] && g[t].units && g[t].units[unit];
    if (!u || !u.length) continue;
    const lastEnd = u.reduce((m, e) => (e.end > m ? e.end : m), '');
    if (!best || lastEnd > best.lastEnd) best = { list: u, lastEnd, tag: t };
  }
  return best ? best.list : null;
}

function largest(lists) {
  const out = new Map();
  for (const l of lists) for (const q of l) if (!out.has(q.end) || q.val > out.get(q.end).val) out.set(q.end, q);
  return [...out.values()].sort((a, b) => a.end.localeCompare(b.end));
}

function yoy(quarters) {
  if (quarters.length < 2) return null;
  const last = quarters[quarters.length - 1];
  const prior = quarters.find((q) => Math.abs(days(q.end, last.end) - 365) <= 20);
  if (!prior || !prior.val) return null;
  return ((last.val - prior.val) / Math.abs(prior.val)) * 100;
}

// Date of the newest earnings release (8-K item 2.02). The detailed numbers can follow weeks later.
async function lastRelease(cik) {
  const d = await secFetch(`https://data.sec.gov/submissions/CIK${cik}.json`, 21600);
  const r = d && d.filings && d.filings.recent;
  const i = r ? r.form.findIndex((f, j) => f === '8-K' && (r.items[j] || '').split(',').includes('2.02')) : -1;
  return i < 0 ? null : { date: r.filingDate[i], folder: `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${r.accessionNumber[i].replace(/-/g, '')}` };
}

// The newest quarter straight from the release, when SEC's data files do not have it yet.
async function fromRelease(told, rev, profit) {
  const list = await secFetch(`${told.folder}/index.json`, 86400 * 7);
  const names = ((list && list.directory && list.directory.item) || []).map((x) => x.name).filter((n) => /\.htm$/i.test(n) && !/^R\d|index/i.test(n));
  names.sort((a, b) => Number(/ex.?99|release/i.test(b)) - Number(/ex.?99|release/i.test(a)));
  for (const n of names.slice(0, 2)) {
    try {
      const res = await fetch(`${told.folder}/${n}`, { headers: secHeaders(), next: { revalidate: 86400 * 7 }, signal: AbortSignal.timeout(8000) });
      const got = res.ok ? readRelease(await res.text(), rev, profit) : null;
      if (got) return got;
    } catch {}
  }
  return null;
}

// A quarter where net profit beats operating profit holds something unusual: a break-up fee, a gain on shares.
// What the last four quarters would have earned without it, going by the usual share of operating profit that is left.
export function withoutOneOffs(ni, op) {
  const pair = ni.slice(-4).map((n) => ({ n: n.val, o: (op.find((q) => q.end === n.end) || {}).val, end: n.end }));
  if (pair.length < 4 || pair.some((p) => p.o === undefined)) return null;
  const odd = pair.filter((p) => p.o > 0 && p.n > p.o * 1.02);
  if (!odd.length) return null;
  const usual = pair.filter((p) => p.o > 0 && p.n > 0 && p.n <= p.o * 1.02).map((p) => p.n / p.o).sort((a, b) => a - b);
  if (usual.length < 2) return null;
  const keep = Math.min(0.9, Math.max(0.6, usual[Math.floor(usual.length / 2)]));
  const all = pair.reduce((s, p) => s + p.n, 0);
  const core = pair.reduce((s, p) => s + (odd.includes(p) ? p.o * keep : p.n), 0);
  return core > 0 && core / all < 0.97 ? { share: core / all, extra: all - core, ends: odd.map((p) => p.end) } : null;
}

// Raw facts for the valuation test (several MB: never cached, trimmed by the caller).
export async function getRawFacts(ticker) {
  const cik = await getCik(ticker);
  if (!cik) return null;
  try {
    const res = await fetch(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`, { headers: secHeaders(), cache: 'no-store', signal: AbortSignal.timeout(20000) });
    return res.ok ? (await res.json()).facts : null;
  } catch {
    return null;
  }
}

export async function getSecFundamentals(ticker) {
  const cik = await getCik(ticker);
  if (!cik) return null;
  const data = await secFetch(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`, 21600);
  if (!data || !data.facts) return null;
  const f = data.facts;

  // "Contract" revenue can leave out interest and the like (MELI: $20B of $29B), so the largest total of each quarter counts.
  const revQ = largest(['RevenueFromContractWithCustomerExcludingAssessedTax', 'Revenues', 'SalesRevenueNet'].map((t) => allQuarters(pick(f, [t]))));
  const niQ = allQuarters(pick(f, ['NetIncomeLoss']));
  const gpQ = toQuarters(pick(f, ['GrossProfit']));
  const costQ = toQuarters(pick(f, ['CostOfRevenue', 'CostOfGoodsAndServicesSold']));
  const ocfQ = allQuarters(pick(f, ['NetCashProvidedByUsedInOperatingActivities']));
  const capexQ = allQuarters(pick(f, ['PaymentsToAcquirePropertyPlantAndEquipment']));
  const opQ = allQuarters(pick(f, ['OperatingIncomeLoss']));
  const epsQ = toQuarters(pick(f, ['EarningsPerShareDiluted'], 'USD/shares'));
  const cash = latestInstant(pick(f, ['CashAndCashEquivalentsAtCarryingValue']));
  const securities = latestInstant(pick(f, ['MarketableSecuritiesCurrent', 'ShortTermInvestments', 'AvailableForSaleSecuritiesDebtSecuritiesCurrent']));
  const debt = latestInstant(pick(f, ['LongTermDebt', 'LongTermDebtNoncurrent']));

  const annual = annualHistory(f);
  const last = (q) => (q.length ? q[q.length - 1] : null);
  const rev = last(revQ);
  const out = { cik, company: data.entityName, period: rev ? rev.end : null, filed: rev ? rev.filed : null, form: rev ? rev.form : null, annual, annual10: annualHistory(f, 11) };

  out.revenue = rev ? { val: rev.val, yoy: yoy(revQ), end: rev.end } : null;
  const ni = last(niQ);
  out.netIncome = ni ? { val: ni.val, yoy: yoy(niQ), end: ni.end } : null;

  // Last 9 quarters for the holding check. Operating profit where reported, otherwise net profit.
  const useOp = Boolean(rev && opQ.length >= 8 && opQ[opQ.length - 1].end === rev.end);
  const short = (q) => q.slice(-9).map(({ end, val }) => ({ end, val }));
  out.quarters = { rev: short(revQ), profit: short(useOp ? opQ : niQ), profitName: useOp ? 'กำไรจากการดำเนินงาน' : 'กำไรสุทธิ', fcf: [] };

  out.oneOff = withoutOneOffs(niQ, opQ);
  const told = await lastRelease(cik);
  out.newer = told && rev && days(rev.filed, told.date) > 2 ? told.date : null;
  if (out.newer && useOp) {
    const got = await fromRelease(told, revQ, opQ);
    if (got && got.end > rev.end) {
      out.quarters.rev = short([...revQ, { end: got.end, val: got.rev }]);
      out.quarters.profit = short([...opQ, { end: got.end, val: got.profit }]);
      out.quarters.source = 'ใบประกาศผลประกอบการ (SEC 8-K)';
      out.newer = null;
    }
  }

  let gp = gpQ.find((q) => rev && q.end === rev.end);
  if (!gp && rev) {
    const c = costQ.find((q) => q.end === rev.end);
    if (c) gp = { val: rev.val - c.val, end: rev.end };
  }
  out.grossMargin = gp && rev && rev.val ? { pct: (gp.val / rev.val) * 100, end: rev.end } : null;

  const ocf = last(ocfQ);
  if (ocf) {
    const cap = capexQ.find((q) => q.end === ocf.end);
    const fcfQ = ocfQ.map((o) => {
      const c = capexQ.find((q) => q.end === o.end);
      return { end: o.end, val: o.val - (c ? c.val : 0) };
    });
    out.quarters.fcf = short(fcfQ);
    out.fcf = { val: ocf.val - (cap ? cap.val : 0), yoy: yoy(fcfQ), end: ocf.end };
  } else out.fcf = null;

  // Payment and delivery apps hold their customers' money. When that money is a big part of the cash, a rising cash flow says little.
  const total = latestInstant(pick(f, ['CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents', 'CashAndCashEquivalentsAtCarryingValue']));
  const held = latestInstant(pick(f, ['RestrictedCashAndCashEquivalentsAtCarryingValue', 'RestrictedCashCurrent', 'DepositLiabilityCurrent', 'CustomerFundsCurrent']));
  const y = annual[annual.length - 1];
  out.quarters.customers = Boolean(total && held && held.val > total.val * 0.25 && y && y.profit > 0 && y.ocf > y.profit * 2.5);

  // Share count: both years are read from the same report, so a stock split cannot fake a change.
  const shares = (pick(f, ['WeightedAverageNumberOfDilutedSharesOutstanding'], 'shares') || []).filter((e) => e.start && days(e.start, e.end) >= 80 && days(e.start, e.end) <= 100);
  const sz = shares.reduce((m, e) => (!m || e.end > m.end || (e.end === m.end && e.filed > m.filed) ? e : m), null);
  const sa = sz && shares.find((e) => e.filed === sz.filed && Math.abs(days(e.end, sz.end) - 365) <= 20);
  out.quarters.shares = sa && sa.val > 0 ? { end: sz.end, yoy: (sz.val / sa.val - 1) * 100 } : null;

  if (!rev || days(rev.end, new Date()) > 200) {
    const yq = await getYahooQuarters(ticker);
    const newest = yq && yq.rev[yq.rev.length - 1].end;
    if (yq && (!rev || newest > rev.end)) {
      // only five quarters there, so the last full year stands in for "a year earlier"
      const full = y && newest > y.end && y.revenue > 0 ? { year: y.year, rev: y.revenue, profit: yq.profitName === 'กำไรสุทธิ' ? y.profit : y.operating, fcf: y.fcf } : null;
      out.quarters = { ...out.quarters, ...yq, full };
    }
  }

  out.cash = cash ? { val: cash.val + (securities && securities.end === cash.end ? securities.val : 0), end: cash.end, includesSecurities: Boolean(securities && securities.end === cash.end) } : null;
  out.debt = debt ? { val: debt.val, end: debt.end } : { val: 0, end: cash ? cash.end : null, notReported: true };

  const eps4 = epsQ.slice(-4);
  out.epsTTM = eps4.length === 4 && days(eps4[0].end, eps4[3].end) < 300 ? eps4.reduce((s, q) => s + q.val, 0) : null;
  out.latestEps = last(epsQ);
  out.source = `SEC EDGAR ${out.form || ''}`.trim();
  out.url = `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${cik}&type=10-&dateb=&owner=include&count=40`;
  return out;
}

// Ticker/name lookup from SEC's list of filers (ordered roughly by company size, so big names come first).
export async function searchSecTickers(q, limit = 20) {
  const map = await secFetch('https://www.sec.gov/files/company_tickers.json', 86400);
  if (!map) return [];
  const up = q.toUpperCase().trim();
  const out = [];
  const keys = Object.keys(map);
  for (let i = 0; i < keys.length && out.length < 200; i++) {
    const e = map[keys[i]];
    const t = e.ticker;
    const name = (e.title || '').toUpperCase();
    if (t.startsWith(up) || name.startsWith(up) || name.includes(' ' + up)) out.push({ symbol: t, name: e.title, rank: i });
  }
  return out.slice(0, limit * 4);
}
