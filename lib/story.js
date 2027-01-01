// Ten years of the business per share, and whether the price rose because profit grew or because people paid more for it.
export function buildStory(annual10) {
  const y = (annual10 || []).filter((r) => r.revenue > 0);
  if (y.length < 3) return null;
  const per = (r, v) => (v !== null && r.shares > 0 ? v / r.shares : null);
  return { years: y.map((r) => { const m = r.operating ?? r.profit; return { end: r.end, year: r.year, sales: r.revenue, eps: per(r, r.profit), sps: per(r, r.revenue), fcf: r.fcf, margin: m === null ? null : (m / r.revenue) * 100, shares: r.shares, thin: !(r.profit > r.revenue * 0.03) }; }), marginOf: y.filter((r) => r.operating !== null).length === y.length ? 'กำไรจากการดำเนินงาน' : 'กำไร' };
}

const gapDays = (a, b) => (new Date(b) - new Date(a)) / 86400000;
// weeks: [{date, close}] split-adjusted. Everything starts at 1 on the first year-end both have.
export function pricePath(story, weeks) {
  if (!story || !weeks || weeks.length < 60) return null;
  const at = (end) => { let c = gapDays(end, weeks[0].date) <= 21 ? weeks[0] : null; for (const w of weeks) { if (w.date > end) break; c = w; } return c; };
  const from = weeks[0].date;
  const build = (k, ok) => {
    const v = story.years.filter((r) => gapDays(r.end, from) <= 21 && r[k] !== null);
    const i = v.findIndex(ok);
    const s = i < 0 ? [] : v.slice(i);
    return s.length >= 3 && s[s.length - 1][k] > 0 ? s : null;
  };
  let key = 'eps', s = build('eps', (r) => r.eps > 0 && !r.thin);
  if (!s || s.length < story.years.filter((r) => r.end >= from).length - 2 || s.some((r) => !(r.eps > 0))) { const t = build('sps', (r) => r.sps > 0); if (t) { key = 'sps'; s = t; } }
  if (!s) return null;
  const a = s[0], z = s[s.length - 1], p0 = at(a.end), p1 = at(z.end);
  if (!p0 || !p1) return null;
  const biz = z[key] / a[key], price = p1.close / p0.close;
  return { key, from: a.end, to: z.end, biz, price, mult: price / biz, line: weeks.filter((w) => w.date >= p0.date).map((w) => ({ date: w.date, v: w.close / p0.close })), dots: s.map((r) => ({ date: r.end, year: r.year, v: r[key] > 0 ? r[key] / a[key] : null })) };
}
