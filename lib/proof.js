// How often did these reversal patterns really work? Walk-forward over 5 years on a broad fixed list of well-known
// US stocks (not just the ones on the watchlist), entering at the close of the day the pattern first shows as confirmed.
import { findBases, swings, volumeRatio } from './reversal';

export const UNIVERSE = 'AAPL MSFT AMZN GOOGL META NVDA TSLA AMD INTC QCOM TXN MU ORCL CRM ADBE INTU NFLX DIS CMCSA T VZ KO PEP MCD SBUX NKE LULU TGT WMT COST HD LOW AZO F GM BA CAT DE GE HON UPS FDX XOM CVX COP SLB JPM BAC WFC C GS MS V MA PYPL AXP JNJ PFE MRK ABBV BMY LLY UNH CVS GILD AMGN UBER SHOP ROKU SNAP PINS EBAY ETSY MELI'.split(' ');
const MONTH = 20;
const QUARTER = 60;

export function proofHits(bars, spy) {
  const mkt = new Map(spy.map((b) => [b.date, b.close]));
  const piv = swings(bars);
  const seen = new Set();
  const hits = [];
  const edge = (t, h) => {
    const a = mkt.get(bars[t].date);
    const b = mkt.get(bars[t + h].date);
    return a && b ? (bars[t + h].close / bars[t].close - b / a) * 100 : null;
  };
  let lastAny = -99;
  for (let t = 80; t + MONTH < bars.length; t++) {
    if (t - lastAny >= MONTH) { const e = edge(t, MONTH); if (e !== null) { lastAny = t; hits.push({ key: 'any', edge: e }); } }
    for (const p of findBases(bars, piv, t)) {
      if (p.state !== 'confirmed') continue;
      // one signal per base: the same last low seen as several patterns counts once per type
      const id = `${p.type}:${p.points[p.points.length - 1].i}`;
      if (seen.has(id)) continue;
      seen.add(id);
      if (t - p.breakout > 6) continue; // recognised too late to act on
      const e = edge(t, MONTH);
      if (e === null) continue;
      let out = null; // target first, or back under the lows first?
      for (let j = t + 1; j <= Math.min(t + QUARTER, bars.length - 1); j++) {
        if (bars[j].close < p.edge) { out = 'stop'; break; }
        if (bars[j].high >= p.target) { out = 'target'; break; }
      }
      if (out === null && t + QUARTER < bars.length) out = 'none';
      const vol = volumeRatio(bars, p.breakout);
      hits.push({ key: p.type, edge: e, out, vol: vol != null && vol >= 1.3 });
    }
  }
  return hits;
}

export function summarizeProof(hits) {
  const sum = (list) => {
    const n = list.length;
    if (!n) return null;
    const s = list.map((h) => h.edge).sort((a, b) => a - b);
    const ended = list.filter((h) => h.out);
    return { n, beatPct: Math.round((list.filter((h) => h.edge > 0).length / n) * 100), median: Math.round(s[Math.floor(n / 2)] * 10) / 10, ended: ended.length, target: ended.filter((h) => h.out === 'target').length, stop: ended.filter((h) => h.out === 'stop').length };
  };
  const base = sum(hits.filter((h) => h.key === 'any'));
  const rows = [
    ['double', 'Double Bottom ยืนยันแล้ว', (h) => h.key === 'double'],
    ['double-vol', 'Double Bottom + วอลุ่มหนุน', (h) => h.key === 'double' && h.vol],
    ['ihs', 'Inverse Head & Shoulders ยืนยันแล้ว', (h) => h.key === 'ihs'],
    ['ihs-vol', 'Inverse Head & Shoulders + วอลุ่มหนุน', (h) => h.key === 'ihs' && h.vol],
  ].map(([key, name, f]) => {
    const s = sum(hits.filter(f));
    if (!s || !base) return { key, name, n: 0 };
    const p = base.beatPct / 100;
    const noise = 200 * Math.sqrt(p * (1 - p) * (1 / s.n + 1 / base.n));
    const gap = s.beatPct - base.beatPct;
    return { key, name, ...s, useful: s.n < 30 ? 'few' : gap > noise ? 'yes' : gap < -noise ? 'opposite' : 'no' };
  });
  return { base, rows };
}
