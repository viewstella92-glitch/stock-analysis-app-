// Buy near a support, add once at the next one, take profit at the resistance. For good businesses held for weeks to months.
// sell = first resistance rated medium or better at least 6% above the buy price (else the 2-year high);
// add  = first support rated medium or better at least 5% below it. Tested in research/swing: this rule, 108 stocks, 2013-2025.
const GAP = 1.06, ADD = 0.95;
export const NEAR = 1.03; // within 3% above the support counts as "at" it
const DAY = 86400000;
const solid = (x) => x.strength !== 'อ่อน';

// supports: nearest first (descending). resistances: nearest first (ascending).
export function planFrom({ price, zone, supports, resistances, high2y }) {
  const near = Boolean(zone && price >= zone.low && price <= zone.level * NEAR);
  const ref = !zone ? price : near ? price : zone.level;
  const r = resistances.find((x) => solid(x) && x.level >= ref * GAP);
  const sell = r ? r.level : high2y >= ref * GAP ? high2y : null;
  if (!zone) return { near: false, buy: null, low: null, high: null, add: null, sell };
  const a = supports.find((x) => solid(x) && x.level <= ref * ADD);
  return { near, buy: zone.level, low: zone.low, high: zone.high, add: a ? a.level : null, sell };
}

const floorOf = (p) => (p.add || p.buy * ADD) * 0.97;
// Once the price has been at the support the plan is kept (since), so the selling price does not run away as the price climbs towards it.
// It ends when the price falls through the last level, after a year, or a week after the selling price is reached (reached).
export function keepPlan(fresh, prev, price, bars, now = Date.now()) {
  if (!fresh) return prev || null;
  const day = new Date(now).toISOString().slice(0, 10);
  if (prev && prev.sell) {
    if (prev.reached) {
      if (price >= prev.sell * 0.97 && now - new Date(prev.reached).getTime() < 7 * DAY) return prev;
    } else if (price >= prev.sell || (prev.since && price >= prev.sell * 0.97 && (bars || []).some((b) => b.date > prev.since && b.high >= prev.sell))) return { ...prev, reached: day };
    else if (!prev.since ? price >= prev.sell * 0.97 : !(bars || []).some((b) => b.date > prev.since && b.high >= prev.sell) && price > floorOf(prev) && now - new Date(prev.since).getTime() < 365 * DAY) return prev;
  }
  return fresh.near && fresh.sell ? { ...fresh, since: day } : fresh;
}

// Where the price is on the plan: buy | add | between | sell | hold (on the way up after being at support) | wait | none
export function stageOf(p, price) {
  if (!p || !(price > 0)) return 'none';
  if (p.sell && (price >= p.sell || (p.reached && price >= p.sell * 0.97))) return 'sell';
  if (!p.buy) return 'none';
  if (p.add && price <= p.add * NEAR) return price > floorOf(p) ? 'add' : 'none';
  if (price < p.low) return p.add ? 'between' : 'none';
  if (price <= p.buy * NEAR) return 'buy';
  return p.since ? 'hold' : 'wait';
}

// What happened in the past for a selling price this far away (share that got there within a year; share that first fell 15%+).
export function odds(p, price) {
  if (!p || !p.sell || !p.buy) return null;
  const up = p.sell / (price <= p.buy * NEAR ? price : p.buy) - 1;
  if (up < 0.055 || up > 0.35) return null;
  return up < 0.08 ? { hit: '9 ใน 10 ครั้ง', time: '1 เดือน', dip: '1 ใน 5 ครั้ง' }
    : up < 0.12 ? { hit: '8 ใน 10 ครั้ง', time: '2 เดือน', dip: '1 ใน 4 ครั้ง' }
      : up < 0.2 ? { hit: '3 ใน 4 ครั้ง', time: '3 เดือน', dip: '1 ใน 3 ครั้ง' }
        : { hit: '6 ใน 10 ครั้ง', time: '3 เดือน', dip: 'ครึ่งหนึ่งของครั้ง' };
}
