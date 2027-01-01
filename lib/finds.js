// Every US company's yearly filing, checked with the same rules a good business has to pass here. Rules were fixed before testing (research/finder).
import { unstable_cache } from 'next/cache';
import { secHeaders } from './sec';
import { groupOf } from './spread';


const SALES = ['RevenueFromContractWithCustomerExcludingAssessedTax', 'Revenues', 'RevenueFromContractWithCustomerIncludingAssessedTax', 'SalesRevenueNet'];
async function frame(tag, unit, period) {
  for (let k = 0; k < 3; k++) {
    const res = await fetch(`https://data.sec.gov/api/xbrl/frames/us-gaap/${tag}/${unit}/${period}.json`, { headers: secHeaders(), cache: 'no-store', signal: AbortSignal.timeout(20000) }).catch(() => null);
    if (res && res.status === 404) return [];
    if (res && res.ok) return (await res.json()).data.map((e) => [e.cik, e.val, e.end, e.entityName]);
    await new Promise((r) => setTimeout(r, 800 * (k + 1)));
  }
  throw new Error(`SEC ${tag} ${period}`);
}
async function pool(jobs, size) {
  const out = new Array(jobs.length);
  let i = 0;
  await Promise.all(Array.from({ length: size }, async () => { while (i < jobs.length) { const j = i++; out[j] = await jobs[j](); } }));
  return out;
}

// y: year → Map(cik → row). Returns why-not free list of those that pass.
export function passing(y, Y) {
  const out = [];
  for (const [cik, r] of y[Y]) {
    const [p, q, o] = [1, 2, 3].map((k) => y[Y - k].get(cik));
    if (!(r.rev >= 1e9) || !p || !q || !o || !(o.rev > 0) || r.op == null || o.op == null) continue;
    const fcf = [q, p, r].map((x) => (x.ocf == null ? null : x.ocf - (x.capex || 0)));
    const ni = [q, p, r].map((x) => x.ni);
    if (fcf.includes(null) || ni.some((v) => v == null) || !(r.sh > 0) || !(o.sh > 0)) continue;
    const g = (r.rev / o.rev) ** (1 / 3) - 1, m = r.op / r.rev, m0 = o.op / o.rev;
    // frames restate the last three years after a split, older ones not: undo a clean jump
    let s = r.sh / o.sh;
    for (const k of [2, 3, 4, 5, 10, 15, 20, 25, 50]) if (Math.abs(s / k - 1) < 0.12) { s /= k; break; }
    const cash = (r.cash || 0) + (r.near || 0), net = (r.debt || 0) - cash;
    const spare = r.ni > 0 ? Math.min(fcf[2], 1.5 * r.ni) : fcf[2];
    const sum = (a) => a.reduce((x, v) => x + v, 0);
    if (!(g >= 0.05 && r.rev >= p.rev && m >= 0.1 && m - m0 > -0.03 && Math.min(...fcf) > 0 && sum(fcf) >= 0.8 * sum(ni) && net <= 3 * spare && s ** (1 / 3) - 1 <= 0.01)) continue;
    const cap = (r.eq || 0) + net;
    out.push({ cik, name: r.name, rev: r.rev, g: g * 100, m: m * 100, roc: cap > 0 ? (r.op / cap) * 100 : null, sh: (s - 1) * 100 });
  }
  return out;
}

const SIC = (n) => (n >= 6000 && n < 6500 ? 'bank' : (n >= 7370 && n < 7380) || (n >= 3570 && n < 3580) || (n >= 3660 && n < 3680) || (n >= 4800 && n < 4900) || (n >= 7800 && n < 7850) ? 'tech' : (n >= 2830 && n < 2840) || (n >= 3840 && n < 3852) || n === 3826 || (n >= 8000 && n < 8100) || n === 8731 ? 'health' : (n >= 1200 && n < 1400) || (n >= 2900 && n < 3000) || (n >= 4900 && n < 4950) ? 'energy' : (n >= 5000 && n < 6000) || (n >= 2000 && n < 2400) || (n >= 7000 && n < 7100) || (n >= 2840 && n < 2850) || (n >= 3710 && n < 3717) ? 'retail' : n >= 1500 && n < 4800 ? 'industr' : 'x');

async function build(Y) {
  const t0 = Date.now();
  const years = [Y - 3, Y - 2, Y - 1, Y];
  const DUR = { rev: SALES, ni: ['NetIncomeLoss', 'ProfitLoss'], op: ['OperatingIncomeLoss'], ocf: ['NetCashProvidedByUsedInOperatingActivities'], capex: ['PaymentsToAcquirePropertyPlantAndEquipment', 'PaymentsToAcquireProductiveAssets'] };
  const INS = { eq: ['StockholdersEquity'], cash: ['CashAndCashEquivalentsAtCarryingValue'], near: ['MarketableSecuritiesCurrent', 'ShortTermInvestments'], debt: ['LongTermDebt', 'LongTermDebtNoncurrent'] };
  const jobs = [];
  for (const y of years) {
    for (const [k, tags] of Object.entries(DUR)) for (const t of tags) jobs.push([y, k, t, 'USD', `CY${y}`]);
    jobs.push([y, 'sh', 'WeightedAverageNumberOfDilutedSharesOutstanding', 'shares', `CY${y}`]);
  }
  for (const [k, tags] of Object.entries(INS)) for (const t of tags) jobs.push([Y, k, t, 'USD', `CY${Y}Q4I`]);
  const got = await pool(jobs.map(([, , t, u, p]) => () => frame(t, u, p)), 6);
  const data = Object.fromEntries(years.map((y) => [y, new Map()]));
  jobs.forEach(([y, k], i) => {
    for (const [cik, v, end, name] of got[i]) {
      if (end > `${y + 1}-03-31`) continue;
      let r = data[y].get(cik);
      if (!r) data[y].set(cik, (r = { name }));
      if (r[k] == null || ((k === 'rev' || k === 'debt') && v > r[k])) r[k] = v; // first tag wins; totals take the largest
    }
  });
  // The yearly rules can be a year old, so the newest quarter gets a say too. (Fourth quarters are not reported on their own.)
  const ago = new Date(Date.now() - 50 * 86400000);
  let qy = ago.getUTCFullYear(), qn = Math.floor(ago.getUTCMonth() / 3);
  if (qn === 0) { qy -= 1; qn = 3; }
  const sales = async (y) => { const m = new Map(); for (const f of await pool(SALES.slice(0, 3).map((t) => () => frame(t, 'USD', `CY${y}Q${qn}`)), 3)) for (const [cik, v] of f) if (!(m.get(cik) > v)) m.set(cik, v); return m; };
  const [s1, s0] = [await sales(qy), await sales(qy - 1)];
  const map = await (await fetch('https://www.sec.gov/files/company_tickers.json', { headers: secHeaders(), cache: 'no-store' })).json();
  const tick = new Map();
  for (const e of Object.values(map)) if (!tick.has(e.cik_str)) tick.set(e.cik_str, e.ticker);
  const list = passing(data, Y).filter((x) => tick.has(x.cik));
  const info = await pool(list.map((x) => async () => {
    const r = await fetch(`https://data.sec.gov/submissions/CIK${String(x.cik).padStart(10, '0')}.json`, { headers: secHeaders(), cache: 'no-store', signal: AbortSignal.timeout(9000) }).catch(() => null);
    const d = r && r.ok ? await r.json().catch(() => null) : null;
    return d ? { sic: Number(d.sic), what: d.sicDescription, name: d.name, ex: (d.exchanges || []).some((e) => /nasdaq|nyse|cboe/i.test(e || '')) } : null;
  }), 6);
  const r1 = (v) => (v === null ? null : Math.round(v * 10) / 10);
  const out = list.map((x, i) => { const n = info[i]; return n && !n.ex ? null : { t: tick.get(x.cik).replace('-', '.'), name: (n && n.name) || x.name, what: (n && n.what) || '', group: groupOf(n ? SIC(n.sic) : ''), rev: x.rev, g: r1(x.g), now: s1.get(x.cik) > 0 && s0.get(x.cik) > 0 ? r1((s1.get(x.cik) / s0.get(x.cik) - 1) * 100) : null, m: r1(x.m), roc: r1(x.roc) }; }).filter(Boolean).sort((a, b) => b.rev - a.rev);
  if (out.length < 30) throw new Error('too few companies');
  const checked = [...data[Y].values()].filter((r) => r.rev >= 1e9).length;
  console.log('[finds]', Y, out.length, 'of', checked, 'in', Date.now() - t0, 'ms');
  return { year: Y, quarter: `${qn}/${qy}`, list: out, checked, made: new Date().toISOString() };
}

// Most yearly reports are in by April; refreshed every week after that as late ones arrive.
export function getFinds() {
  const d = new Date();
  const Y = d.getUTCFullYear() - (d.getUTCMonth() >= 3 ? 1 : 2);
  return unstable_cache(() => build(Y), ['finds-1', String(Y), String(Math.floor(Date.now() / 604800000))], { revalidate: 1209600 })();
}
