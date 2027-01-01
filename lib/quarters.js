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

// Cash-flow statements (and some fiscal calendars) only report year-to-date totals: three, six, nine, twelve months.
// Subtracting one from the next gives the single quarters that toQuarters alone would miss.
export function allQuarters(entries) {
  const out = new Map(toQuarters(entries).map((q) => [q.end, q]));
  const runs = new Map();
  for (const e of entries || []) {
    if (!e.start || !/^10-[QK](\/A)?$/.test(e.form)) continue;
    const r = runs.get(e.start) || new Map();
    const p = r.get(e.end);
    if (!p || e.filed > p.filed) r.set(e.end, e);
    runs.set(e.start, r);
  }
  for (const r of runs.values()) {
    const s = [...r.values()].sort((a, b) => a.end.localeCompare(b.end));
    s.forEach((e, i) => {
      const from = i ? s[i - 1] : null;
      const len = days(from ? from.end : e.start, e.end);
      if (len < 70 || len > 125 || days(e.start, e.end) > 380 || out.has(e.end)) return;
      out.set(e.end, { end: e.end, val: e.val - (from ? from.val : 0), form: e.form, filed: e.filed, derived: Boolean(from) });
    });
  }
  return [...out.values()].sort((a, b) => a.end.localeCompare(b.end));
}
