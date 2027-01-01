// Today's 12-month momentum ("แรงส่ง") of ~110 large US stocks: the only rule in lib/edge.js that showed promise.
import { unstable_cache } from 'next/cache';
import { getYearsOfBars } from './ohlc';
import { EDGE_UNIVERSE, priceSignals } from './edge';

const done = (d) => (d.lastOpen ? d.bars.slice(0, -1) : d.bars).filter((b) => b.adj);
async function score(t) {
  const d = await getYearsOfBars(t, 1.3);
  if (!d) return { t, mom: null, why: 'nodata' };
  const b = done(d);
  const p = priceSignals(b.map((x) => x.close), b.map((x) => x.adj));
  return p ? { t, mom: Math.round(p.mom * 1000) / 10, day: b[b.length - 1].date } : { t, mom: null, why: 'short', days: b.length };
}

async function build() {
  const list = [];
  for (let i = 0; i < EDGE_UNIVERSE.length; i += 12) list.push(...(await Promise.all(EDGE_UNIVERSE.slice(i, i + 12).map(score))));
  const ok = list.filter((x) => x.mom !== null).sort((a, b) => b.mom - a.mom);
  if (ok.length < 90) throw new Error(`too few stocks (${ok.length})`); // thrown, so a bad day is never cached
  return { day: ok.map((x) => x.day).sort().pop(), list: ok.map(({ t, mom }) => ({ t, mom })) };
}

// A new table each day from 22:00 UTC, after the US close in both summer and winter time.
const slot = () => String(Math.floor((Date.now() / 1000 - 79200) / 86400));
export const getMomentum = () => unstable_cache(build, ['momentum-1', slot()], { revalidate: 172800 })();

// Where a stock stands: pct 100 = strongest. group: lead (top fifth, what the test bought), low (bottom fifth), mid.
export function place(list, mom) {
  const below = list.filter((x) => x.mom < mom).length;
  const at = below / Math.max(1, list.length - 1);
  return { pct: Math.min(100, Math.round(at * 100)), group: at >= 0.8 ? 'lead' : at <= 0.2 ? 'low' : 'mid' };
}

export async function momentumOf(tickers) {
  const m = await getMomentum();
  const mine = await Promise.all(tickers.map(async (t) => {
    const s = m.list.find((x) => x.t === t) || (await score(t));
    return s.mom === null ? { t, mom: null, why: s.why, days: s.days || null } : { t, mom: s.mom, ...place(m.list, s.mom) };
  }));
  const lead = m.list.filter((x) => place(m.list, x.mom).group === 'lead');
  return { day: m.day, total: m.list.length, lead, cut: lead[lead.length - 1].mom, mine };
}
