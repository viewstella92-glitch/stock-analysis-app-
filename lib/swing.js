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
  if (p.add && price <= p.add * 1.03) return price > floorOf(p) ? 'add' : 'none';
  if (price < p.low) return p.add ? 'between' : 'none';
  if (price <= p.buy * NEAR) return 'buy';
  return p.since ? 'hold' : 'wait';
}

// Can it still go further? Chart: below the 200-day average for 10 days in a row = tired. Business: sales falling or margin clearly thinner = weak.
// Both together, or sales down two full years in a row, is the condition to sell. One of them alone is not.
export function goingOn({ bars, signs, sales }) {
  const c = (bars || []).map((b) => b.close);
  let below = null;
  if (c.length >= 210) {
    below = 0;
    let sum = c.slice(-200).reduce((s, v) => s + v, 0);
    for (let i = c.length - 1; i >= 199; i--) {
      if (c[i] >= sum / 200) break;
      below += 1;
      if (i >= 200) sum += c[i - 200] - c[i];
    }
  }
  const bad = (k) => ((signs && signs.signs) || []).some((x) => x.key === k && x.state === 'bad');
  const y = [...(sales || [])].filter((x) => x[1] > 0).sort((a, b) => a[0] - b[0]).slice(-3);
  const twice = y.length === 3 && y[2][1] < y[1][1] && y[1][1] < y[0][1];
  const unknown = !signs || signs.status === 'none';
  const move = signs && signs.glance ? signs.glance.move : null;
  const weak = bad('sales') || (move !== null && move !== undefined && move <= -3) || twice; // still losing money but not getting worse is a worry, not a change
  const tired = below !== null && below >= 10;
  return { k: unknown ? 'none' : twice || (weak && tired) ? 'sell' : weak ? 'watch' : 'keep', weak, tired, below, twice };
}
