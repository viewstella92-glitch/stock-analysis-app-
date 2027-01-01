// "สมุดพกความแม่น": how the app's own calls turned out, always measured against the market (SPY) over the same days.
// Pure functions — no fetching here.
import { computeLevels } from './support';
import { analyzeChart } from './chart';

export const HORIZON = 20; // trading days ≈ 1 month
export const MIN_SAMPLE = 10; // fewer finished calls than this = no conclusion

// What each verdict claims. "up": should beat the market. "down": should lag it. null: no claim, only observed.
export const CLAIM = { opportunity: 'up', watch: null, expensive: 'down', trap: 'down', wait: 'down' };
export const NAMES = { opportunity: 'ผ่านเงื่อนไข', watch: 'ตัวเลขผ่าน แต่กราฟไม่ผ่าน', expensive: 'แพงตามสูตร', trap: 'ระวังกับดัก', wait: 'ราคาหลุดแนวรับ' };

// Old names stay here so calls recorded before the 1 Jan 2027 rename are still counted.
const LABEL_TO_KEY = [[/^(โอกาสจริง|ผ่านเงื่อนไข)/, 'opportunity'], [/^(น่าสนใจ|ตัวเลขผ่าน)/, 'watch'], [/^(แพงกว่าปกติ|แพงตามสูตร)/, 'expensive'], [/กับดัก/, 'trap'], [/^(รอก่อน|ราคาหลุดแนวรับ)/, 'wait'], [/^(ราคาเหมาะสม|ราคากลางๆ)/, 'neutral'], [/^(ประเมินมูลค่าไม่ได้|มูลค่ายังไม่ชัด)/, 'unrated']];
export function verdictFromLabel(label) {
  const hit = label && LABEL_TO_KEY.find(([re]) => re.test(label));
  return hit ? hit[1] : null;
}
export const verdictFromMessage = (message) => verdictFromLabel((String(message).match(/เปลี่ยนเป็น “([^”]+)”/) || [])[1]);

// Daily snapshots + verdict-change events → one record per stretch of the same verdict.
// Same day recorded twice: the later record wins (it used the newer price).
export function episodes(snapshots, events) {
  const byTicker = {};
  const put = (ticker, day, verdict, at) => {
    if (!verdict) return;
    const days = (byTicker[ticker] = byTicker[ticker] || {});
    if (!days[day] || days[day].at < at) days[day] = { verdict, at };
  };
  for (const s of snapshots) put(s.ticker, s.day, s.verdict, new Date(s.created_at).getTime());
  for (const e of events) put(e.ticker, new Date(e.created_at).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }), verdictFromMessage(e.message), new Date(e.created_at).getTime());
  const out = [];
  for (const [ticker, days] of Object.entries(byTicker)) {
    let cur = null;
    for (const day of Object.keys(days).sort()) {
      const v = days[day].verdict;
      if (!cur || cur.verdict !== v) out.push((cur = { ticker, verdict: v, start: day }));
    }
  }
  return out;
}

const indexOn = (bars, day) => {
  // the last bar on or before that day
  let k = -1;
  for (let i = 0; i < bars.length && bars[i].date <= day; i++) k = i;
  return k;
};
const ret = (a, b) => (b / a - 1) * 100;
const r1 = (v) => Math.round(v * 10) / 10;

// Result of one call after ~1 month, or so far if the month isn't over.
export function measure(ep, bars, spy) {
  const i = bars ? indexOn(bars, ep.start) : -1;
  const s = indexOn(spy, ep.start);
  if (i < 0 || s < 0) return null;
  const j = Math.min(i + HORIZON, bars.length - 1);
  const held = j - i;
  const s2 = indexOn(spy, bars[j].date);
  const move = ret(bars[i].close, bars[j].close);
  const market = ret(spy[s].close, spy[s2].close);
  const edge = move - market;
  const done = held >= HORIZON;
  const claim = CLAIM[ep.verdict] || null;
  return { ...ep, from: bars[i].close, to: bars[j].close, end: bars[j].date, held, done, move: r1(move), market: r1(market), edge: r1(edge), right: claim && held > 0 ? (claim === 'up' ? edge > 0 : edge < 0) : null };
}

export function summarize(results) {
  const groups = Object.keys(CLAIM).map((verdict) => {
    const all = results.filter((r) => r.verdict === verdict);
    const done = all.filter((r) => r.done);
    return {
      verdict, name: NAMES[verdict], claim: CLAIM[verdict], total: all.length, done: done.length,
      right: done.filter((r) => r.right).length,
      avgEdge: done.length ? r1(done.reduce((s, r) => s + r.edge, 0) / done.length) : null,
    };
  }).filter((g) => g.total);
  const judged = results.filter((r) => r.done && r.right !== null);
  return { groups, judged: judged.length, right: judged.filter((r) => r.right).length, enough: judged.length >= MIN_SAMPLE };
}

// Replays the chart rules day by day over the past, each day seeing only the bars that existed then.
// Returns raw hits; calls of the same kind within a month of each other count once per stock.
export function replay(ticker, bars, spy, { start = 200 } = {}) {
  const spyAt = new Map(spy.map((b) => [b.date, b.close]));
  const last = {};
  const hits = [];
  let prevZone = null;
  const add = (key, i) => {
    if (last[key] !== undefined && i - last[key] < HORIZON) return;
    const a = spyAt.get(bars[i].date);
    const b = spyAt.get(bars[i + HORIZON].date);
    if (!a || !b) return;
    last[key] = i;
    hits.push({ ticker, key, edge: ret(bars[i].close, bars[i + HORIZON].close) - ret(a, b), up: bars[i + HORIZON].close > bars[i].close });
  };
  for (let i = start; i + HORIZON < bars.length; i++) {
    const seen = bars.slice(0, i + 1);
    const close = bars[i].close;
    const levels = computeLevels(seen, close);
    if (!levels) continue;
    // buy-zone alert: yesterday's zone, price drops into it today
    if (prevZone && bars[i - 1].close > prevZone.high && close <= prevZone.high && close >= prevZone.low) add(levels.trend === 'down' ? 'zone-down' : 'zone-ok', i);
    prevZone = levels.zone;
    add('any', i);
    if (i % 3 === 0) {
      const c = analyzeChart(seen, levels);
      if (c) add('chart-' + c.bias, i);
    }
  }
  return hits;
}

export const REPLAY_ROWS = [
  { key: 'chart-up', name: 'กราฟเอียงขาขึ้น', claim: 'up' },
  { key: 'chart-turning', name: 'ยังขาลง แต่เริ่มกลับตัว', claim: 'up' },
  { key: 'chart-down', name: 'กราฟเอียงขาลง', claim: 'down' },
  { key: 'zone-ok', name: 'ลงมาเข้าโซนซื้อ (ไม่ใช่ขาลง)', claim: 'up' },
  { key: 'zone-down', name: 'ลงมาเข้าโซนซื้อ ตอนขาลง', claim: 'up' },
];

export function summarizeReplay(hits) {
  const stat = (key) => {
    const h = hits.filter((x) => x.key === key);
    if (!h.length) return null;
    const sorted = h.map((x) => x.edge).sort((a, b) => a - b);
    return { n: h.length, stocks: new Set(h.map((x) => x.ticker)).size, beat: h.filter((x) => x.edge > 0).length, median: r1(sorted[Math.floor((sorted.length - 1) / 2)] / 2 + sorted[Math.ceil((sorted.length - 1) / 2)] / 2) };
  };
  const base = stat('any');
  const rows = REPLAY_ROWS.map((r) => {
    const s = stat(r.key);
    if (!s || !base) return { ...r, n: 0 };
    const beatPct = Math.round((s.beat / s.n) * 100);
    const basePct = Math.round((base.beat / base.n) * 100);
    // gap needed before it's more than luck: ~2 standard errors of a coin-flip-like count
    const noise = 200 * Math.sqrt((basePct / 100) * (1 - basePct / 100) * (1 / s.n + 1 / base.n));
    const gap = (beatPct - basePct) * (r.claim === 'up' ? 1 : -1);
    return { ...r, ...s, beatPct, useful: s.n < MIN_SAMPLE ? 'few' : gap > noise ? 'yes' : gap < -noise ? 'opposite' : 'no' };
  });
  return { base: base ? { n: base.n, beatPct: Math.round((base.beat / base.n) * 100), median: base.median } : null, rows };
}
