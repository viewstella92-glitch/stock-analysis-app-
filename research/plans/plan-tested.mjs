// Trade planner: entry, stop and target from the chart, the risk they imply, and how often such distances worked before.
// Pure functions, used in the browser so the numbers follow the lines while they are dragged.
export const HOLD = 60; // trading days a plan gets before it is closed at the market
const COST = 0.002; // buy + sell
const r2 = (v) => (v >= 100 ? Math.round(v * 10) / 10 : Math.round(v * 100) / 100);

export function atrSeries(bars, n = 14) {
  const tr = bars.map((b, i) => (i ? Math.max(b.high - b.low, Math.abs(b.high - bars[i - 1].close), Math.abs(b.low - bars[i - 1].close)) : b.high - b.low));
  let s = 0;
  return tr.map((v, i) => { s += v; if (i >= n) s -= tr[i - n]; return i >= n ? s / n : null; });
}
function smaAt(bars, n) {
  let s = 0;
  return bars.map((b, i) => { s += b.close; if (i >= n) s -= bars[i - n].close; return i >= n - 1 ? s / n : null; });
}
// up: above a 200-day average that the 50-day is also above; down: the reverse
export function trendSeries(bars) {
  const a = smaAt(bars, 50), b = smaAt(bars, 200);
  return bars.map((x, i) => (b[i] === null ? null : x.close > b[i] && a[i] > b[i] ? 'up' : x.close < b[i] && a[i] < b[i] ? 'down' : 'side'));
}

// Buy at the close of day i with the same stop/target distance, measured in normal daily ranges (ATR). Result in R (1R = the risk taken).
export function tradeFrom(bars, i, stop, target, hold = HOLD) {
  const e = bars[i].close, risk = e - stop, cost = (e * COST) / risk;
  for (let j = i + 1; j <= i + hold && j < bars.length; j++) {
    const b = bars[j];
    if (b.open <= stop) return { how: 'stop', r: (b.open - e) / risk - cost }; // gapped through: worse than planned
    if (b.low <= stop) return { how: 'stop', r: -1 - cost }; // both on one day counts as the stop
    if (b.high >= target) return { how: 'target', r: (Math.max(b.open, target) - e) / risk - cost };
  }
  return i + hold < bars.length ? { how: 'time', r: (bars[i + hold].close - e) / risk - cost } : null;
}

const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
// prep = { bars, atr, trend } so dragging doesn't recompute the averages
export const prepare = (bars) => ({ bars, atr: atrSeries(bars), trend: trendSeries(bars) });
export function pastOdds({ bars, atr, trend }, { stopAtr, targetAtr, only = null }, end = bars.length) {
  const out = [];
  for (let i = 14; i < end - 1; i++) {
    if (only && trend[i] !== only) continue;
    const e = bars[i].close, a = atr[i], stop = e - stopAtr * a;
    if (!(a > 0) || stop <= 0 || (end < bars.length && i + HOLD >= end)) continue;
    const t = tradeFrom(bars, i, stop, e + targetAtr * a);
    if (t) out.push(t);
  }
  if (!out.length) return { n: 0 };
  const h = out.length >> 1, pct = (k) => Math.round((out.filter((x) => x.how === k).length / out.length) * 100);
  const first = mean(out.slice(0, h).map((x) => x.r)), second = mean(out.slice(h).map((x) => x.r));
  return { n: out.length, target: pct('target'), stop: pct('stop'), time: pct('time'), avg: mean(out.map((x) => x.r)), first, second };
}

export const riskReward = (p) => (p.target - p.entry) / (p.entry - p.stop);
export const needWin = (rr) => Math.ceil(100 / (1 + rr)); // share of wins that only breaks even, before costs
export const valid = (p) => p && p.stop > 0 && p.stop < p.entry && p.entry < p.target;

// Ready-made plans from the same supports, resistances and pattern the page already shows.
export function makePlans({ price, atr, levels, pattern }) {
  if (!(price > 0) || !(atr > 0) || !levels) return [];
  const res = (levels.resistances || []).map((x) => x.level);
  const above = (v, gap = 1) => res.find((x) => x >= v + gap * atr) || null;
  const out = [];
  const add = (p) => { const q = { ...p, entry: r2(p.entry), stop: r2(p.stop), target: r2(p.target) }; if (valid(q)) out.push(q); };
  const top = (e, s) => above(e) || Math.max(levels.high2y > e + atr ? levels.high2y : 0, e + 2 * (e - s));
  if (levels.zone && levels.stop) {
    const e = Math.min(price, levels.zone.high);
    add({ key: 'dip', name: 'รอย่อที่แนวรับ', entry: e, stop: levels.stop, target: top(e, levels.stop), now: price <= levels.zone.high, why: { entry: `ขอบบนของแนวรับ $${levels.zone.low}–${levels.zone.high}`, stop: levels.next ? 'ใต้แนวรับถัดไป' : 'ใต้โซนแนวรับ', target: above(e) ? 'แนวต้านแรก' : 'ยังไม่มีแนวต้านใกล้ ใช้ 2 เท่าของความเสี่ยงหรือจุดสูงสุด 2 ปี' } });
  }
  const live = pattern && pattern.state === 'forming' && pattern.neck > price ? pattern : null;
  const wall = live ? live.neck : res[0];
  if (wall && wall > price) {
    const e = wall * 1.003, s = wall - 2 * atr;
    const goal = live && live.target > e + atr ? live.target : above(e) || e + 2 * (e - s);
    add({ key: 'break', name: 'รอทะลุขึ้น', entry: e, stop: s, target: goal, now: false, why: { entry: live ? `ปิดเหนือเส้นคอ $${live.neck}` : `ปิดเหนือแนวต้าน $${wall}`, stop: 'กลับลงมาใต้จุดทะลุ 2 เท่าของการแกว่งปกติ', target: live && live.target > e + atr ? 'เป้าตามรูปแบบ' : above(e) ? 'แนวต้านถัดไป' : 'ยังไม่มีแนวต้านใกล้ ใช้ 2 เท่าของความเสี่ยง' } });
  }
  const s = levels.zone && levels.stop && levels.stop < price - atr ? levels.stop : price - 2 * atr;
  add({ key: 'now', name: 'ซื้อราคานี้', entry: price, stop: s, target: top(price, s), now: true, why: { entry: 'ราคาล่าสุด', stop: s === levels.stop ? 'ใต้แนวรับ' : 'ต่ำกว่าราคา 2 เท่าของการแกว่งปกติ', target: above(price) ? 'แนวต้านแรก' : 'ยังไม่มีแนวต้านใกล้' } });
  return out;
}

// What a careful trader checks before acting. Facts about the plan, not a forecast.
export function checkPlan(p, { atr, trend, earningsDays, today }) {
  const rr = riskReward(p), noise = (p.entry - p.stop) / atr, loss = (1 - p.stop / p.entry) * 100;
  return [
    { k: 'rr', ok: rr >= 1.5, text: `ได้ ${rr.toFixed(1)} ต่อเสีย 1`, more: rr >= 1.5 ? `ถูกแค่ ${needWin(rr)}% ของครั้งก็เท่าทุน` : `ต้องถูกถึง ${needWin(rr)}% ของครั้งจึงเท่าทุน` },
    { k: 'noise', ok: noise >= 1.5, text: noise >= 1.5 ? 'จุดตัดขาดทุนห่างพอ' : 'จุดตัดขาดทุนชิดเกินไป', more: `ห่าง ${noise.toFixed(1)} เท่าของการแกว่งปกติต่อวัน ควร 1.5 ขึ้นไป` },
    { k: 'loss', ok: loss <= 12, text: `ถ้าผิดเสียราว ${loss.toFixed(0)}%`, more: loss <= 12 ? 'อยู่ในระดับที่ยังคุมได้' : 'ลึกเกิน 12% ควรใส่เงินน้อยลง' },
    { k: 'trend', ok: trend !== 'down', text: trend === 'down' ? 'ยังเป็นขาลง' : trend === 'up' ? 'เป็นขาขึ้น' : 'แนวโน้มไม่ชัด', more: trend === 'down' ? 'แนวรับหลุดง่ายกว่าปกติ' : 'ไม่ได้สวนขาลง' },
    { k: 'event', ok: earningsDays === null || earningsDays > 7 || earningsDays < 0, text: earningsDays !== null && earningsDays >= 0 ? `งบอีก ${earningsDays} วัน` : 'ยังไม่รู้วันงบ', more: earningsDays !== null && earningsDays >= 0 && earningsDays <= 7 ? 'ราคาอาจกระโดดข้ามจุดตัดขาดทุน' : 'ไม่มีงบใน 7 วันเท่าที่รู้', unknown: !(earningsDays !== null && earningsDays >= 0) },
  ];
}

// Largest share of her money for one stock so that hitting the stop costs at most `risk`% of it all.
export const maxShare = (p, risk) => Math.min(100, (risk / ((1 - p.stop / p.entry) * 100)) * 100);
