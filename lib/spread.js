// Are the stocks she follows really different from each other? By type of business, and by how they have moved.
const GROUPS = [
  ['tech', 'เทคและดิจิทัล', /tech|software|semicond|media|internet|communicat|telecom|interactive/i],
  ['money', 'การเงินและประกัน', /bank|insur|financ/i],
  ['health', 'สุขภาพ', /health|pharma|biotech|life sci/i],
  ['energy', 'พลังงาน', /energy|utilit|oil|gas|uranium/i],
  ['shop', 'ค้าปลีกและสินค้า', /retail|consumer|textile|apparel|luxury|beverage|food|tobacco|distributor|restaurant|hotel|auto/i],
  ['industry', 'อุตสาหกรรมและขนส่ง', /aerospace|defense|machin|industr|transport|logistic|airline|road|construct|building|electrical|marine|chemic|metal|packag|commercial/i],
];
export const groupOf = (industry) => { const g = GROUPS.find(([, , rx]) => rx.test(industry || '')); return g ? { key: g[0], name: g[1] } : { key: 'other', name: 'บริการและอื่นๆ' }; };

export function correlation(a, b) {
  const n = a.length;
  const ma = a.reduce((s, x) => s + x, 0) / n, mb = b.reduce((s, x) => s + x, 0) / n;
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < n; i++) { ab += (a[i] - ma) * (b[i] - mb); aa += (a[i] - ma) ** 2; bb += (b[i] - mb) ** 2; }
  return aa && bb ? ab / Math.sqrt(aa * bb) : 0;
}

// stocks: [{ t, industry, weeks: [{date, close}] }] — about a year of weekly changes, same weeks on both sides
export function spread(stocks) {
  const groups = new Map();
  for (const s of stocks) { const g = groupOf(s.industry); if (!groups.has(g.key)) groups.set(g.key, { ...g, list: [] }); groups.get(g.key).list.push(s.t); }
  const moves = stocks.map((s) => { const w = (s.weeks || []).slice(-53); return { t: s.t, m: new Map(w.slice(1).map((x, i) => [x.date, x.close / w[i].close - 1])) }; });
  const pairs = [];
  for (let i = 0; i < moves.length; i++) for (let j = i + 1; j < moves.length; j++) {
    const d = [...moves[i].m.keys()].filter((k) => moves[j].m.has(k));
    if (d.length >= 40) pairs.push({ a: moves[i].t, b: moves[j].t, c: correlation(d.map((k) => moves[i].m.get(k)), d.map((k) => moves[j].m.get(k))) });
  }
  pairs.sort((a, b) => b.c - a.c);
  const own = moves.map(({ t }) => { const p = pairs.filter((x) => x.a === t || x.b === t); return p.length ? { t, c: p.reduce((s, x) => s + x.c, 0) / p.length } : null; }).filter(Boolean).sort((a, b) => a.c - b.c);
  const avg = pairs.length ? pairs.reduce((s, x) => s + x.c, 0) / pairs.length : null;
  const close = pairs.filter((p) => p.c >= 0.5).slice(0, 4);
  const paired = new Set(pairs.filter((p) => p.c >= 0.5).flatMap((p) => [p.a, p.b]));
  return { n: stocks.length, groups: [...groups.values()].sort((a, b) => b.list.length - a.list.length), pairs: close, apart: own.filter((x) => x.c < 0.25 && !paired.has(x.t)).slice(0, 3), avg };
}
