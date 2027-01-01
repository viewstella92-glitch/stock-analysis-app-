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

function toQuarters(entries) {
  if (!entries || !entries.length) return [];
  const filed = entries.filter((e) => e.form === '10-Q' || e.form === '10-K' || e.form === '10-Q/A' || e.form === '10-K/A');
  const byEnd = new Map();
  const put = (q) => {
    const prev = byEnd.get(q.end);
    if (!prev || q.filed > prev.filed) byEnd.set(q.end, q);
  };
  for (const e of filed) {
    if (!e.start) continue;
    const d = days(e.start, e.end);
    if (d >= 80 && d <= 100) put({ end: e.end, val: e.val, form: e.form, filed: e.filed, derived: false });
  }
  for (const fy of filed) {
    if (!fy.start) continue;
    const d = days(fy.start, fy.end);
    if (d < 340 || d > 380) continue;
    if (byEnd.has(fy.end)) continue;
    const nine = filed.find((e) => e.start === fy.start && e.start && days(e.start, e.end) >= 260 && days(e.start, e.end) <= 285);
    if (nine) put({ end: fy.end, val: fy.val - nine.val, form: fy.form, filed: fy.filed, derived: true });
  }
  return [...byEnd.values()].sort((a, b) => a.end.localeCompare(b.end));
}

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

function yoy(quarters) {
  if (quarters.length < 2) return null;
  const last = quarters[quarters.length - 1];
  const prior = quarters.find((q) => Math.abs(days(q.end, last.end) - 365) <= 20);
  if (!prior || !prior.val) return null;
  return ((last.val - prior.val) / Math.abs(prior.val)) * 100;
}

// Last 5 fiscal years of sales and profit. Companies switch tags over the years, so tags are merged per year.
export function annualHistory(facts) {
  const books = [
    [facts['us-gaap'], ['RevenueFromContractWithCustomerExcludingAssessedTax', 'Revenues', 'RevenueFromContractWithCustomerIncludingAssessedTax', 'SalesRevenueNet'], ['NetIncomeLoss', 'ProfitLoss']],
    [facts['ifrs-full'], ['Revenue', 'RevenueFromContractsWithCustomers'], ['ProfitLossAttributableToOwnersOfParent', 'ProfitLoss']],
  ];
  const years = (book, tags) => {
    const out = new Map();
    for (const t of tags) {
      const found = new Map();
      for (const e of (book[t] && book[t].units && book[t].units.USD) || []) {
        if (!e.start || !/^(10-K|20-F|40-F)/.test(e.form || '')) continue;
        const d = days(e.start, e.end);
        if (d < 340 || d > 380) continue;
        const p = found.get(e.end);
        if (!p || e.filed > p.filed) found.set(e.end, e);
      }
      for (const [end, e] of found) if (!out.has(end)) out.set(end, e.val);
    }
    return out;
  };
  let best = [];
  for (const [book, rev, ni] of books) {
    if (!book) continue;
    const r = years(book, rev);
    const n = years(book, ni);
    const list = [...r.keys()].sort().slice(-5).map((end) => ({ end, year: Number(end.slice(0, 4)), revenue: r.get(end), profit: n.has(end) ? n.get(end) : null }));
    if (list.length && (!best.length || list[list.length - 1].end > best[best.length - 1].end)) best = list;
  }
  return best;
}

export async function getSecFundamentals(ticker) {
  const cik = await getCik(ticker);
  if (!cik) return null;
  const data = await secFetch(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`, 21600);
  if (!data || !data.facts) return null;
  const f = data.facts;

  const revQ = toQuarters(pick(f, ['RevenueFromContractWithCustomerExcludingAssessedTax', 'Revenues', 'SalesRevenueNet']));
  const niQ = toQuarters(pick(f, ['NetIncomeLoss']));
  const gpQ = toQuarters(pick(f, ['GrossProfit']));
  const costQ = toQuarters(pick(f, ['CostOfRevenue', 'CostOfGoodsAndServicesSold']));
  const ocfQ = toQuarters(pick(f, ['NetCashProvidedByUsedInOperatingActivities']));
  const capexQ = toQuarters(pick(f, ['PaymentsToAcquirePropertyPlantAndEquipment']));
  const epsQ = toQuarters(pick(f, ['EarningsPerShareDiluted'], 'USD/shares'));
  const cash = latestInstant(pick(f, ['CashAndCashEquivalentsAtCarryingValue']));
  const securities = latestInstant(pick(f, ['MarketableSecuritiesCurrent', 'ShortTermInvestments', 'AvailableForSaleSecuritiesDebtSecuritiesCurrent']));
  const debt = latestInstant(pick(f, ['LongTermDebt', 'LongTermDebtNoncurrent']));

  const annual = annualHistory(f);
  const last = (q) => (q.length ? q[q.length - 1] : null);
  const rev = last(revQ);
  const out = { cik, company: data.entityName, period: rev ? rev.end : null, filed: rev ? rev.filed : null, form: rev ? rev.form : null, annual };

  out.revenue = rev ? { val: rev.val, yoy: yoy(revQ), end: rev.end } : null;
  const ni = last(niQ);
  out.netIncome = ni ? { val: ni.val, yoy: yoy(niQ), end: ni.end } : null;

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
    out.fcf = { val: ocf.val - (cap ? cap.val : 0), yoy: yoy(fcfQ), end: ocf.end };
  } else out.fcf = null;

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
