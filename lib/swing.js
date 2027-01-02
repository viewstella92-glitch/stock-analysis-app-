// Buy a good business near a big support, add once at the next one, and keep it while it is still good.
// Big levels come from 5 years of weekly bars. target = the first big resistance 25-60% above the buy price (else +30%): a moment to check, not an order to sell.
// Tested in research/swing (EXIT_RULES.md, big.mjs, hold6.mjs).
const ADD_FROM = 0.95, ADD_TO = 0.75, UP_FROM = 1.25, UP_TO = 1.6;
export const NEAR = 1.05; // within 5% above the support counts as "at" it
const DAY = 86400000;
const solid = (x) => x.strength !== 'อ่อน';
const r2 = (v) => (v >= 100 ? Math.round(v * 10) / 10 : Math.round(v * 100) / 100);

// supports: nearest first (descending). resistances: nearest first (ascending). high: highest price in the period.
export function planFrom({ price, supports, resistances, high }) {
  const s = supports.find(solid);
  const ref = s ? s.level : price;
  const fits = (v) => v >= ref * UP_FROM && v <= ref * UP_TO && v > price;
  const r = resistances.find((x) => solid(x) && fits(x.level));
  let target = r ? r.level : fits(high) ? high : null;
  const flat = !target && Boolean(s) && ref * 1.3 > price;
  if (flat) target = r2(ref * 1.3);
  if (!s) return { big: true, near: false, buy: null, low: null, high: null, add: null, sell: target, flat };
  const a = supports.find((x) => solid(x) && x.level <= ref * ADD_FROM && x.level >= ref * ADD_TO);
  return { big: true, near: price >= ref * 0.97 && price <= ref * NEAR, buy: ref, low: r2(ref * 0.97), high: r2(ref * 1.02), add: a ? a.level : null, sell: target, flat };
}

const floorOf = (p) => (p.add || p.buy * ADD_FROM) * 0.97;
// Once the price has been at the support the plan is kept (since), so the target does not run away as the price climbs towards it.
// It ends when the price falls through the last level, after a year, or a week after the target is reached (reached).
export function keepPlan(fresh, prev0, price, bars, now = Date.now()) {
  const p = keep(fresh, prev0, price, bars, now);
  return p && { ...p, at: stageOf({ ...p, at: prev0 && prev0.buy === p.buy ? prev0.at : undefined }, price) };
}
function keep(fresh, prev0, price, bars, now) {
  const prev = prev0 && prev0.big ? prev0 : null; // plans from the older daily levels are dropped
  if (!fresh) return prev;
  const day = new Date(now).toISOString().slice(0, 10);
  if (prev && prev.sell) {
    const hit = Boolean(prev.since) && (bars || []).some((b) => b.date > prev.since && b.high >= prev.sell);
    if (prev.reached) {
      if (price >= prev.sell * 0.97 && now - new Date(prev.reached).getTime() < 7 * DAY) return prev;
    } else if (price >= prev.sell || (hit && price >= prev.sell * 0.97)) return { ...prev, reached: day };
    else if (!prev.since ? price >= prev.sell * 0.97 : !hit && price > floorOf(prev) && now - new Date(prev.since).getTime() < 365 * DAY) return prev;
  }
  return fresh.near && fresh.sell ? { ...fresh, since: day } : fresh;
}

// Where the price is on the plan: buy | add | between | sell (target reached) | hold (on the way up after being at support) | wait | none
export function stageOf(p, price) {
  if (!p || !(price > 0)) return 'none';
  if (p.sell && (price >= p.sell || (p.reached && price >= p.sell * 0.97))) return 'sell';
  if (!p.buy) return 'none';
  // Once in a stage, the price has to move clearly out of it (p.at = the stage last saved), so it does not flip every few days.
  if (p.add && price <= p.add * (p.at === 'add' ? 1.06 : 1.03)) return price > floorOf(p) ? 'add' : 'none';
  if (price < p.low * (p.at === 'between' || p.at === 'add' ? 1.03 : p.at === 'buy' ? 0.98 : 1)) return p.add ? 'between' : 'none';
  if (price <= p.buy * (p.at === 'buy' ? 1.1 : NEAR)) return 'buy';
  return p.since ? 'hold' : 'wait';
}

// Which yardstick fits this business. kind: lib/valuation.js. peak: profit far above its own normal (method pe-range).
export function typeOf({ kind, peak, glance }) {
  const { g, margin } = glance || {};
  if (kind === 'cyclical') return peak ? 'peak' : 'cycle';
  if (kind === 'financial') return 'lender';
  if (margin != null && margin < 0) return 'loss';
  if (g != null && g >= 15) return 'fast';
  return 'steady';
}
const s1 = (v) => Math.abs(v) < 1 ? 'ทรงตัว' : `${v < 0 ? 'ลด' : 'โต'} ${Math.abs(v).toFixed(0)}%`;
export const TYPES = {
  steady: { name: '', when: 'งบแย่ลงและกราฟหมดแรงพร้อมกัน หรือยอดขายลด 2 ปีติด' },
  fast: { name: 'หุ้นโตเร็ว', when: 'โตช้ากว่า 15% และกำไรบางลง พร้อมกับกราฟหมดแรง' },
  loss: { name: 'ยังไม่มีกำไร', when: 'โตช้าลงหรือเงินสดใกล้หมด พร้อมกับกราฟหมดแรง' },
  cycle: { name: 'หุ้นวัฏจักร', when: 'ยอดขาย 12 เดือนลดแรง และเงินสดหรือหนี้มีปัญหา' },
  peak: { name: 'หุ้นวัฏจักร ช่วงกำไรสูง', when: 'ยอดขายหรือกำไรเริ่มลดจากช่วงพีค พร้อมกับกราฟหมดแรง' },
  lender: { name: 'ประกันหรือการเงิน', when: 'ยอดขาย 12 เดือนลดลงหรือกำไรบางลง พร้อมกับกราฟหมดแรง' },
};

// Can it still go further? Chart: below the 200-day average for 10 days in a row = tired. Business: judged by the yardstick of its type.
// Both together (or, for steady companies, sales down two full years in a row) is the condition to sell. One of them alone is not.
// Only the steady rule and "thin margin while growing fast is not a reason to sell" were tested (research/swing). The others are judgement.
export function goingOn({ bars, signs, sales, kind, peak }) {
  const c = (bars || []).map((b) => b.close);
  // below: days in a row under the average. tired starts after 10 days under it and ends only after 10 days above it.
  let below = null, above = 0, tired = false;
  if (c.length >= 210) {
    below = 0;
    let sum = c.slice(0, 199).reduce((x, v) => x + v, 0);
    for (let i = 199; i < c.length; i++) {
      sum += c[i] - (i >= 200 ? c[i - 200] : 0);
      if (c[i] < sum / 200) { below += 1; above = 0; } else { above += 1; below = 0; }
      if (below >= 10) tired = true;
      else if (above >= 10) tired = false;
    }
  }
  const gl = (signs && signs.glance) || {};
  const type = typeOf({ kind, peak, glance: gl });
  if (!signs || signs.status === 'none') return { k: 'none', type, weak: false, tired, below, note: null };
  const bad = (k) => (signs.signs || []).some((x) => x.key === k && x.state === 'bad');
  const has = (v) => v !== null && v !== undefined;
  const thin = has(gl.move) && gl.move <= -3;
  const y = [...(sales || [])].filter((x) => x[1] > 0).sort((a, b) => a[0] - b[0]).slice(-3);
  const twice = y.length === 3 && y[2][1] < y[1][1] && y[1][1] < y[0][1];
  const short = has(gl.runway) && gl.runway < 1;
  const year = has(gl.yearG) ? `ยอดขาย 12 เดือน${s1(gl.yearG)}` : null;
  const cash = has(gl.runway) ? (gl.runway >= 10 ? 'เงินสดยังพออีกนาน' : gl.runway < 1 ? 'เงินสดพอไม่ถึง 1 ปี' : `เงินสดพอราว ${Math.floor(gl.runway)} ปีถ้าใช้เท่าเดิม`) : null;
  let weak, sell = null, note = null, watch = false;
  if (type === 'cycle') {
    const down = has(gl.yearG) && gl.yearG <= -10;
    weak = down && (short || bad('debt'));
    watch = down || bad('shares') || bad('debt') || short;
    note = [year, cash, bad('shares') && 'แต่ออกหุ้นเพิ่มบ่อย'].filter(Boolean);
  } else if (type === 'loss') {
    weak = (has(gl.g) && gl.g < 15) || thin || short;
    watch = true;
    note = cash;
  } else if (type === 'fast') {
    weak = false;
    watch = thin;
    note = thin ? 'กำไรบางลง แต่ยังโตเร็ว' : null;
  } else if (type === 'lender') {
    weak = (has(gl.yearG) && gl.yearG < 0) || thin;
    note = year;
  } else {
    weak = bad('sales') || thin || twice;
    if (type === 'steady') sell = twice;
    if (type === 'peak') note = 'กำไรตอนนี้สูงกว่าปกติมาก';
  }
  const k = sell || (weak && tired) ? 'sell' : weak || watch ? 'watch' : 'keep';
  return { k, type, weak, tired, below, twice, note: note || null };
}
