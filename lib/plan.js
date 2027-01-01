// Trade planner: entry, stop and target from the chart, the risk they imply, and how often such distances ended well.
// It manages risk; it does not pick winners (tests in research/plans). Pure, runs in the browser while lines are dragged.
export const HOLD = 60; // trading days counted in the table below
const r2 = (v) => (v >= 100 ? Math.round(v * 10) / 10 : Math.round(v * 100) / 100);

// 76,402 entries, 108 large US stocks, 2006-2026: % that reached the target / the stop first within 60 days.
// Rows = stop distance, columns = target distance, both in normal daily ranges (ATR).
export const SAMPLE = { n: 76402, stocks: 108, years: 20 };
const S = [1, 1.5, 2, 3, 4, 6, 8];
const G = [1, 1.5, 2, 3, 4, 6, 8, 12];
const HIT = [[54, 45, 38, 30, 25, 17, 11, 4], [64, 55, 49, 40, 33, 22, 14, 5], [71, 63, 56, 47, 39, 26, 16, 5], [79, 72, 66, 56, 47, 31, 19, 6], [84, 77, 72, 61, 51, 33, 21, 7], [88, 82, 77, 65, 54, 35, 22, 7], [89, 84, 78, 67, 55, 36, 22, 7]];
const CUT = [[46, 55, 62, 69, 74, 78, 79, 80], [36, 45, 51, 59, 64, 69, 70, 71], [29, 37, 43, 51, 56, 61, 62, 63], [21, 27, 32, 39, 44, 47, 48, 49], [15, 20, 25, 30, 33, 36, 37, 38], [9, 12, 14, 17, 19, 21, 21, 22], [5, 7, 8, 10, 11, 12, 12, 12]];
// Share of waiting plans that never got their price within 20 days, same data.
export const NO_FILL = { dip: 30, break: 44 };

const spot = (axis, v) => {
  const x = Math.min(axis[axis.length - 1], Math.max(axis[0], v));
  const i = Math.min(axis.length - 2, axis.findIndex((a, k) => k === axis.length - 2 || x <= axis[k + 1]));
  return [i, (x - axis[i]) / (axis[i + 1] - axis[i])];
};
export function odds(p, atr) {
  const s = (p.entry - p.stop) / atr, g = (p.target - p.entry) / atr;
  const [i, a] = spot(S, s), [j, b] = spot(G, g);
  const at = (T) => (T[i][j] * (1 - a) + T[i + 1][j] * a) * (1 - b) + (T[i][j + 1] * (1 - a) + T[i + 1][j + 1] * a) * b;
  const target = Math.round(at(HIT)), stop = Math.round(at(CUT));
  return { target, stop, time: Math.max(0, 100 - target - stop), rough: s < S[0] || s > S[S.length - 1] || g < G[0] || g > G[G.length - 1] };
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

// Is the risk sensible? Facts about the plan, not a forecast.
export function checkPlan(p, { atr, earningsDays = null }) {
  const rr = riskReward(p), noise = (p.entry - p.stop) / atr, loss = (1 - p.stop / p.entry) * 100;
  const known = earningsDays !== null && earningsDays >= 0;
  return [
    { k: 'rr', ok: rr >= 1.5, text: rr >= 1.5 ? 'เป้าคุ้มกับที่เสี่ยง' : rr >= 1 ? 'เป้าได้มากกว่าเสียนิดเดียว' : 'เป้าได้น้อยกว่าที่เสี่ยง', more: `ได้ ${rr.toFixed(1)} ต่อเสีย 1 ควร 1.5 ขึ้นไป` },
    { k: 'noise', ok: noise >= 1.5, text: noise >= 1.5 ? 'จุดตัดขาดทุนห่างพอ' : 'จุดตัดขาดทุนชิดเกินไป', more: `ห่าง ${noise.toFixed(1)} เท่าของการแกว่งปกติต่อวัน ควร 1.5 ขึ้นไป` },
    { k: 'loss', ok: loss <= 12, text: loss <= 12 ? 'ถ้าผิดยังเสียไม่ลึก' : 'ถ้าผิดเสียลึก', more: `เสียราว ${loss.toFixed(1)}% ของเงินที่ใส่ ควรไม่เกิน 12%` },
    { k: 'event', ok: known && earningsDays > 7, unknown: !known, text: !known ? 'ยังไม่รู้วันประกาศงบ' : earningsDays > 7 ? 'ไม่มีงบใน 7 วันนี้' : `งบออกใน ${earningsDays} วัน`, more: known && earningsDays <= 7 ? 'ราคาอาจกระโดดข้ามจุดตัดขาดทุน' : known ? `งบอีก ${earningsDays} วัน` : 'เช็ควันงบก่อนเข้า' },
  ];
}

// The plan to open first: the one whose risk makes most sense. None if every one risks more than it can make.
export function pickPlan(plans, ctx) {
  const ok = plans.filter((p) => riskReward(p) >= 1);
  const score = (p) => checkPlan(p, ctx).filter((c) => c.ok).length * 10 + Math.min(3, riskReward(p));
  return [...ok].sort((a, b) => score(b) - score(a))[0] || null;
}

// Largest share of her money for one stock so that hitting the stop costs at most `risk`% of it all.
export const maxShare = (p, risk) => Math.min(100, (risk / ((1 - p.stop / p.entry) * 100)) * 100);

// How a plan is stored as an alert (sa_alerts.zone_label) and followed by the 10-minute check.
export const PLAN_LABEL = { dip: 'แผนรอย่อ', break: 'แผนรอทะลุ', held: 'แผนที่ซื้อแล้ว' };
export const isPlan = (label) => Object.values(PLAN_LABEL).includes(label);
export const planKind = (p, price) => (p.entry < price * 0.998 ? 'dip' : p.entry > price * 1.002 ? 'break' : 'held');
// Stop and target only matter once the entry was reached.
export function planState(a, price, prev = {}) {
  const kind = Object.keys(PLAN_LABEL).find((k) => PLAN_LABEL[k] === a.zone_label);
  const reached = kind === 'dip' ? price <= Number(a.zone_high) : kind === 'break' ? price >= Number(a.zone_low) : true;
  const entered = Boolean(prev.entered || reached);
  return { kind, entered, inZone: kind !== 'held' && entered && price > Number(a.notify_support) && price < Number(a.notify_target), belowSupport: entered && price <= Number(a.notify_support), aboveTarget: entered && price >= Number(a.notify_target) };
}
