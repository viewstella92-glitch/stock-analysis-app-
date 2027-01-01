// Real results of the published monthly lists. Pure: no fetching, no clock.
const COST = 0.001; // same trading cost as the back-test
export const ENOUGH = 12; // finished months before the page draws any conclusion
const r1 = (v) => Math.round(v * 10) / 10;

const ny = (iso) => new Date(iso).toLocaleString('sv-SE', { timeZone: 'America/New_York' });
// First close that came after the list was published — earlier prices would be hindsight.
export function startIndex(rec, spy) {
  const [d, t] = ny(rec.created_at).split(' ');
  return spy.findIndex((b) => b.date > rec.day && (b.date > d || (b.date === d && t < '16:00')));
}

// The last price on or before a day, so a stock that stopped trading keeps its final price.
function at(bars, date) {
  let v = null;
  for (const b of bars || []) { if (b.date > date) break; v = b.adj; }
  return v;
}
function basket(tickers, bars, from, to) {
  const each = tickers.map((t) => { const a = at(bars[t], from), b = at(bars[t], to); return a && b ? { t, ret: b / a - 1 } : null; }).filter(Boolean);
  return { each, ret: each.length ? each.reduce((s, x) => s + x.ret, 0) / each.length : null };
}

// records: oldest first. bars: { ticker: [{date, adj}] }
export function trackPicks(records, bars, spy) {
  const months = [];
  let held = new Set();
  records.forEach((rec, i) => {
    const names = rec.picks.map((p) => p.t);
    const turn = names.filter((t) => !held.has(t)).length / names.length;
    held = new Set(names);
    const s = startIndex(rec, spy);
    if (s < 0) { months.push({ month: rec.month, state: 'waiting' }); return; }
    const next = records[i + 1];
    const n = next ? startIndex(next, spy) : -1;
    const e = n >= 0 ? n : spy.length - 1;
    const from = spy[s].date, to = spy[e].date;
    const mine = basket(names, bars, from, to), all = basket(rec.universe, bars, from, to);
    if (mine.ret === null || all.ret === null) { months.push({ month: rec.month, state: 'nodata' }); return; }
    const ret = mine.ret - 2 * turn * COST;
    const market = spy[e].adj / spy[s].adj - 1;
    months.push({ month: rec.month, state: n >= 0 ? 'done' : 'running', from, to, ret, market, group: all.ret, each: mine.each.map((x) => ({ t: x.t, ret: r1(x.ret * 100) })) });
  });
  const live = months.filter((m) => m.ret !== undefined);
  const grow = (k) => r1((live.reduce((p, m) => p * (1 + m[k]), 1) - 1) * 100);
  const done = live.filter((m) => m.state === 'done');
  return {
    months: months.map((m) => (m.ret === undefined ? m : { ...m, ret: r1(m.ret * 100), market: r1(m.market * 100), group: r1(m.group * 100) })),
    done: done.length, won: done.filter((m) => m.ret > m.market).length, enough: done.length >= ENOUGH,
    total: live.length ? { ret: grow('ret'), market: grow('market'), group: grow('group'), from: live[0].from, to: live[live.length - 1].to } : null,
  };
}
