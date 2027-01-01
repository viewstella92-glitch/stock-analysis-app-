// What has actually tended to beat the market? Tests a few rules that were published in research long ago
// (fixed before looking at our own numbers). Every month, each rule buys its top fifth of ~120 large US stocks.
// Two yardsticks: the whole group held equally (fair: same survivors on both sides) and SPY.
import { toQuarters } from './quarters';
import { UNIVERSE } from './proof';
import { VALUE_UNIVERSE } from './valueproof';

export const EDGE_UNIVERSE = [...new Set([...UNIVERSE, ...VALUE_UNIVERSE])];
const MONTH = 21;
const YEAR = 252;
const DAY = 86400000;
const COST = 0.001; // per unit traded
export const RULES = ['mom', 'high', 'calm', 'quality', 'earn', 'combo'];

export function edgeFacts(facts, splits) {
  const g = facts['us-gaap'] || {};
  const get = (t, unit) => ((g[t] && g[t].units && g[t].units[unit]) || []);
  const adj = (filed) => (splits || []).reduce((k, s) => (s.date > filed ? k * s.ratio : k), 1);
  return {
    eps: get('EarningsPerShareDiluted', 'USD/shares').filter((e) => e.start).map(({ start, end, val, form, filed }) => ({ start, end, val: val / adj(filed), form, filed })),
    ni: get('NetIncomeLoss', 'USD').filter((e) => e.start).map(({ start, end, val, form, filed }) => ({ start, end, val, form, filed })),
    assets: get('Assets', 'USD').map(({ end, val, filed }) => ({ end, val, filed })),
  };
}

const age = (day, end) => (new Date(day) - new Date(end)) / DAY;
// Business numbers as known on a given day (filed strictly before it).
export function businessOn(f, day) {
  const out = { quality: null, earnQ: null };
  if (!f) return out;
  const ni = toQuarters(f.ni.filter((e) => e.filed < day)).slice(-4);
  const as = f.assets.filter((e) => e.filed < day).reduce((a, b) => (!a || b.end > a.end ? b : a), null);
  if (ni.length === 4 && as && as.val > 0 && age(ni[3].end, ni[0].end) < 300 && age(day, ni[3].end) < 200) out.quality = ni.reduce((s, x) => s + x.val, 0) / as.val;
  const q = toQuarters(f.eps.filter((e) => e.filed < day));
  const z = q[q.length - 1];
  const a = z && q.find((x) => Math.abs(age(z.end, x.end) - 365) <= 20);
  if (a && age(day, z.end) < 200) out.earnQ = z.val - a.val;
  return out;
}

// closes/adj: arrays up to and including today
export function priceSignals(closes, adj) {
  const n = adj.length;
  if (n < YEAR + 1) return null;
  const mom = adj[n - 1 - MONTH] / adj[n - 1 - YEAR] - 1; // last 12 months, skipping the latest one
  const high = closes[n - 1] / Math.max(...closes.slice(n - YEAR));
  const r = [];
  for (let i = n - YEAR; i < n; i++) r.push(adj[i] / adj[i - 1] - 1);
  const m = r.reduce((s, x) => s + x, 0) / r.length;
  const vol = Math.sqrt(r.reduce((s, x) => s + (x - m) ** 2, 0) / r.length);
  return { mom, high, calm: -vol };
}

// 0..1 rank of each stock on each rule; combo = average of momentum, quality and earnings change
export function rankAll(rows) {
  const out = rows.map((r) => ({ t: r.t }));
  for (const k of ['mom', 'high', 'calm', 'quality', 'earn']) {
    const have = rows.map((r, i) => [r[k], i]).filter(([v]) => v !== null && v !== undefined && isFinite(v)).sort((a, b) => a[0] - b[0]);
    have.forEach(([, i], j) => { out[i][k] = have.length > 1 ? j / (have.length - 1) : null; });
  }
  const raw = out.map((o, i) => [[o.mom, o.quality, o.earn].every((v) => v != null) ? (o.mom + o.quality + o.earn) / 3 : null, i]).filter(([v]) => v !== null).sort((a, b) => a[0] - b[0]);
  raw.forEach(([, i], j) => { out[i].combo = raw.length > 1 ? j / (raw.length - 1) : null; });
  return out;
}

const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const r1 = (v) => Math.round(v * 10) / 10;
const yearly = (m) => (Math.exp(mean(m.map((x) => Math.log(1 + x))) * 12) - 1) * 100;
function tstat(a) {
  const m = mean(a);
  return m / (Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)) / Math.sqrt(a.length));
}

// stocks: [{ t, bars, f }], spy: bars. Returns monthly series and a summary for each rule.
export function runEdge(stocks, spy) {
  const S = stocks.map((s) => ({ ...s, at: new Map(s.bars.map((b, i) => [b.date, i])), closes: s.bars.map((b) => b.close), adj: s.bars.map((b) => b.adj || b.close) }));
  const series = Object.fromEntries(RULES.map((r) => [r, []]));
  const all = [], mkt = [], days = [];
  const one = { any: [], mom: [], low: [] }; // a single stock bought and kept 12 months, versus SPY
  const held = {};
  const traded = Object.fromEntries(RULES.map((r) => [r, 0]));
  for (let i = YEAR; i + MONTH < spy.length; i += MONTH) {
    const day = spy[i].date, next = spy[i + MONTH].date;
    const rows = [];
    for (const s of S) {
      const a = s.at.get(day), b = s.at.get(next);
      if (a === undefined || b === undefined) continue;
      const p = priceSignals(s.closes.slice(Math.max(0, a - YEAR - 1), a + 1), s.adj.slice(Math.max(0, a - YEAR - 1), a + 1));
      if (!p) continue;
      const biz = businessOn(s.f, day);
      rows.push({ t: s.t, ...p, quality: biz.quality, earn: biz.earnQ === null ? null : biz.earnQ / s.closes[a], ret: s.adj[b] / s.adj[a] - 1 });
    }
    if (rows.length < 40) continue;
    const ranks = rankAll(rows);
    if (i + YEAR < spy.length) {
      const m = spy[i + YEAR].adj / spy[i].adj;
      rows.forEach((x, j) => {
        const s = S.find((y) => y.t === x.t), a = s.at.get(day), b = s.at.get(spy[i + YEAR].date);
        if (b === undefined) return;
        const e = (s.adj[b] / s.adj[a] / m - 1) * 100;
        one.any.push(e);
        if (ranks[j].mom >= 0.8) one.mom.push(e);
        if (ranks[j].mom <= 0.2) one.low.push(e);
      });
    }
    const avg = {};
    for (const r of RULES) {
      const have = ranks.map((x, j) => [x[r], j]).filter(([v]) => v != null);
      const top = have.filter(([v]) => v >= 0.8).map(([, j]) => rows[j]);
      if (have.length < 40) { avg[r] = null; continue; }
      const names = new Set(top.map((x) => x.t));
      const turn = held[r] ? top.filter((x) => !held[r].has(x.t)).length / top.length : 1;
      held[r] = names;
      traded[r] += turn;
      avg[r] = mean(top.map((x) => x.ret)) - 2 * turn * COST;
    }
    if (RULES.some((r) => avg[r] === null)) continue;
    for (const r of RULES) series[r].push(avg[r]);
    all.push(mean(rows.map((x) => x.ret)));
    mkt.push((spy[i + MONTH].adj || spy[i + MONTH].close) / (spy[i].adj || spy[i].close) - 1);
    days.push(day);
  }
  const n = all.length;
  if (n < 48) return null;
  const h = Math.floor(n / 2);
  const roll = (a, b) => { // share of 12-month stretches where a beat b
    let w = 0, c = 0, worst = 0;
    for (let i = 0; i + 12 <= a.length; i++) {
      const g = (x) => x.slice(i, i + 12).reduce((p, v) => p * (1 + v), 1);
      const d = (g(a) / g(b) - 1) * 100;
      c += 1; if (d > 0) w += 1; worst = Math.min(worst, d);
    }
    return { win: Math.round((w / c) * 100), worst: r1(worst) };
  };
  const rows = RULES.map((r) => {
    const s = series[r];
    const ex = s.map((x, i) => x - all[i]);
    return {
      key: r, yearly: r1(yearly(s)), vsGroup: r1(yearly(s) - yearly(all)), vsMarket: r1(yearly(s) - yearly(mkt)), t: r1(tstat(ex)), tMarket: r1(tstat(s.map((x, i) => x - mkt[i]))),
      first: r1(yearly(s.slice(0, h)) - yearly(all.slice(0, h))), second: r1(yearly(s.slice(h)) - yearly(all.slice(h))), group12: roll(s, all), market12: roll(s, mkt), turnover: Math.round((traded[r] / n) * 100),
    };
  });
  const pick = (l) => { const o = [...l].sort((a, b) => a - b); return { n: l.length, win: Math.round((l.filter((x) => x > 0).length / l.length) * 100), median: r1(o[Math.floor(o.length / 2)]), bad: Math.round((l.filter((x) => x < -20).length / l.length) * 100) }; };
  const single = one.mom.length ? { any: pick(one.any), mom: pick(one.mom), low: pick(one.low) } : null;
  return { single, from: days[0], to: days[n - 1], months: n, stocks: S.length, group: r1(yearly(all)), market: r1(yearly(mkt)), rows };
}

// Real funds that follow the same ideas, after fees, with no hindsight in the stock list.
export const FUNDS = [['SPMO', 'mom'], ['MTUM', 'mom'], ['QUAL', 'quality'], ['USMV', 'calm'], ['VLUE', 'cheap']];
export function fundResult(bars, spy) {
  const at = new Map(spy.map((b) => [b.date, b.adj || b.close]));
  const pts = bars.filter((b) => at.has(b.date)).map((b) => [b.date, b.adj || b.close, at.get(b.date)]);
  if (pts.length < 3 * YEAR) return null;
  const per = (a, b) => { const y = age(b[0], a[0]) / 365.25; return [((b[1] / a[1]) ** (1 / y) - 1) * 100, ((b[2] / a[2]) ** (1 / y) - 1) * 100]; };
  const z = pts[pts.length - 1], mid = pts[Math.floor(pts.length / 2)];
  const [f, m] = per(pts[0], z), a = per(pts[0], mid), b = per(mid, z);
  let w = 0, c = 0, worst = 0;
  for (let i = 0; i + YEAR < pts.length; i += MONTH) {
    const d = ((pts[i + YEAR][1] / pts[i][1]) / (pts[i + YEAR][2] / pts[i][2]) - 1) * 100;
    c += 1; if (d > 0) w += 1; worst = Math.min(worst, d);
  }
  return { from: pts[0][0], fund: r1(f), market: r1(m), gap: r1(f - m), first: r1(a[0] - a[1]), second: r1(b[0] - b[1]), win: Math.round((w / c) * 100), worst: r1(worst) };
}

// One honest word per rule: against the equally held group (not SPY), because the list is made of today's winners.
export function edgeWord(r) {
  if (r.first > 0 && r.second > 0 && r.t >= 2) return 'good';
  if (r.first > 0 && r.second > 0 && r.vsGroup >= 2) return 'maybe';
  if (r.first < 0 && r.second < 0 && r.vsGroup <= -2) return 'bad';
  return 'no';
}
