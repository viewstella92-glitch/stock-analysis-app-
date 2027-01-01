// Did "cheap" and "expensive" mean anything? Replays the app's own P/E formula once a quarter over ~10 years,
// each time using only results already filed with the SEC that day, and looks at the next 12 months versus SPY.
import { peMethod } from './valuation';
import { toQuarters } from './quarters';
import { UNIVERSE } from './proof';

// The app values banks, chips, energy and car makers with other methods, so they are left out here.
const OTHER = new Set('JPM BAC WFC C GS MS AXP NVDA AMD INTC QCOM TXN MU XOM CVX COP SLB F GM TSLA'.split(' '));
const MORE = 'CSCO IBM ACN NOW ISRG TMO DHR ABT MDT SYK ADP CTAS PAYX ROST TJX DG DLTR ORLY KMB CL PG PM MO MDLZ GIS HSY LMT NOC RTX MMM EMR ITW UNP CSX NSC'.split(' ');
export const VALUE_UNIVERSE = [...UNIVERSE.filter((t) => !OTHER.has(t)), ...MORE];
const STEP = 63;
const YEAR = 252;
const DAY = 86400000;

const TAGS = { eps: ['EarningsPerShareDiluted'], ni: ['NetIncomeLoss'], rev: ['RevenueFromContractWithCustomerExcludingAssessedTax', 'Revenues', 'SalesRevenueNet'] };
export function pickFacts(facts, splits) {
  const g = facts['us-gaap'] || {};
  const get = (t, unit) => ((g[t] && g[t].units && g[t].units[unit]) || []).filter((e) => e.start).map(({ start, end, val, form, filed }) => ({ start, end, val, form, filed }));
  // Prices are in today's shares, so per-share numbers filed before a split are restated the same way.
  const adj = (filed) => (splits || []).reduce((k, s) => (s.date > filed ? k * s.ratio : k), 1);
  return {
    eps: get(TAGS.eps[0], 'USD/shares').map((e) => ({ ...e, val: e.val / adj(e.filed) })),
    ni: get(TAGS.ni[0], 'USD'),
    rev: TAGS.rev.map((t) => get(t, 'USD')),
  };
}

const known = (list, day) => list.filter((e) => e.filed < day); // strictly before: no same-day peeking
function yoy(q) {
  const z = q[q.length - 1];
  if (!z) return null;
  const a = q.find((x) => Math.abs((new Date(z.end) - new Date(x.end)) / DAY - 365) <= 20);
  return a && a.val ? ((z.val - a.val) / Math.abs(a.val)) * 100 : null;
}

export function valueHits(bars, f, spy) {
  const mkt = new Map(spy.map((b) => [b.date, b.close]));
  const pes = [];
  const hits = [];
  for (let t = STEP; t < bars.length; t += STEP) {
    const day = bars[t].date;
    const price = bars[t].close;
    const q4 = toQuarters(known(f.eps, day)).slice(-4);
    const fresh = q4.length === 4 && (new Date(q4[3].end) - new Date(q4[0].end)) / DAY < 300 && (new Date(day) - new Date(q4[3].end)) / DAY < 200;
    const eps = fresh ? q4.reduce((s, x) => s + x.val, 0) : null;
    if (!(eps > 0)) continue;
    pes.unshift({ v: price / eps });
    const ni = yoy(toQuarters(known(f.ni, day)));
    const rev = f.rev.map((l) => toQuarters(known(l, day))).filter((l) => l.length).sort((a, b) => b[b.length - 1].end.localeCompare(a[a.length - 1].end))[0];
    const rg = rev ? yoy(rev) : null;
    if (t + YEAR >= bars.length) continue;
    const a = mkt.get(day);
    const b = mkt.get(bars[t + YEAR].date);
    const v = peMethod({ price, eps, epsSource: '', m: { peSeries: pes.filter((p) => p.v < 300).slice(0, 8) }, growthRaw: ni });
    if (!a || !b || !v) continue;
    const ratio = v.fair / price;
    if (ratio < 0.35 || ratio > 3) continue; // the app says "can't value" here
    const d = (v.fair - price) / v.fair;
    hits.push({ size: d >= 0.15 ? 'cheap' : d <= -0.2 ? 'dear' : 'fair', grow: rg !== null && ni !== null && rg > 0 && ni > 0, shrink: rg !== null && ni !== null && rg < 0 && ni < 0, edge: (bars[t + YEAR].close / price - b / a) * 100 });
  }
  return hits;
}

const ROWS = [
  ['cheap', 'แอพบอกว่าถูก', 'up', (h) => h.size === 'cheap'],
  ['fair', 'แอพบอกว่าเหมาะสม', null, (h) => h.size === 'fair'],
  ['dear', 'แอพบอกว่าแพง', 'down', (h) => h.size === 'dear'],
  ['grow', 'รายได้และกำไรโตทั้งคู่', 'up', (h) => h.grow],
  ['shrink', 'รายได้และกำไรลดทั้งคู่', 'down', (h) => h.shrink],
  ['cheap-grow', 'ถูก และธุรกิจยังโต', 'up', (h) => h.size === 'cheap' && h.grow],
  ['trap', 'ถูก แต่ธุรกิจหดตัว (กับดัก)', 'down', (h) => h.size === 'cheap' && h.shrink],
];
export function summarizeValue(hits) {
  const sum = (l) => {
    const s = l.map((h) => h.edge).sort((a, b) => a - b);
    return { n: l.length, beatPct: Math.round((l.filter((h) => h.edge > 0).length / l.length) * 100), median: Math.round(s[Math.floor(s.length / 2)] * 10) / 10 };
  };
  if (!hits.length) return { base: null, rows: [] };
  const base = sum(hits);
  const rows = ROWS.map(([key, name, claim, f]) => {
    const l = hits.filter(f);
    if (!l.length) return { key, name, claim, n: 0 };
    const s = sum(l);
    const p = base.beatPct / 100;
    // quarterly samples with 12-month results overlap 4 times, so only a quarter of them count as separate evidence
    const noise = 200 * Math.sqrt(p * (1 - p) * (4 / s.n + 4 / base.n));
    const gap = (s.beatPct - base.beatPct) * (claim === 'down' ? -1 : 1);
    return { key, name, claim, ...s, useful: !claim ? null : s.n < 80 ? 'few' : gap > noise ? 'yes' : gap < -noise ? 'opposite' : 'no' };
  });
  return { base, rows };
}
