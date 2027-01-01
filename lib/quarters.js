// Single quarters from SEC filings; the 4th quarter is the full year minus the first nine months.
const DAY = 86400000;
const days = (a, b) => (new Date(b) - new Date(a)) / DAY;

export function toQuarters(entries) {
  if (!entries || !entries.length) return [];
  const filed = entries.filter((e) => e.form === '10-Q' || e.form === '10-K' || e.form === '10-Q/A' || e.form === '10-K/A');
  const byEnd = new Map();
  const put = (q) => {
    const prev = byEnd.get(q.end);
    if (!prev || q.filed > prev.filed) byEnd.set(q.end, q);
  };
  for (const e of filed) {
    if (!e.start) continue;
    const d = days(e.start, e.end);
    if (d >= 80 && d <= 100) put({ end: e.end, val: e.val, form: e.form, filed: e.filed, derived: false });
  }
  for (const fy of filed) {
    if (!fy.start) continue;
    const d = days(fy.start, fy.end);
    if (d < 340 || d > 380) continue;
    if (byEnd.has(fy.end)) continue;
    const nine = filed.find((e) => e.start === fy.start && e.start && days(e.start, e.end) >= 260 && days(e.start, e.end) <= 285);
    if (nine) put({ end: fy.end, val: fy.val - nine.val, form: fy.form, filed: fy.filed, derived: true });
  }
  return [...byEnd.values()].sort((a, b) => a.end.localeCompare(b.end));
}
