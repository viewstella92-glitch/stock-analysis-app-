// The earnings release comes out days to weeks before the numbers reach SEC's data files. This reads the newest quarter from the release itself.
// A figure is accepted only when the same table row also holds the year-ago quarter that SEC already has, so a wrong row or wrong unit cannot slip in.
const DAY = 86400000;
const gap = (a, b) => (new Date(b) - new Date(a)) / DAY;
const SALES = /^(total (net )?(revenues?|sales)|net (revenues?|sales)|revenues?)\b/i;
const PROFIT = /^((total )?operating (income|profit)|(income|profit) from operations)\b/i;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const close = (a, b, tol) => Math.abs(a / b - 1) <= tol;

const plain = (h) => h.replace(/<[^>]+>/g, ' ').replace(/&#160;|&nbsp;|&#8203;/g, ' ').replace(/&#821[12];/g, '-').replace(/&#\d+;/g, ' ').replace(/\s+/g, ' ').trim();
const numbers = (r) => [...r.matchAll(/(\()?\$?\s*(\d[\d,]*(?:\.\d+)?)/g)].map((m) => (m[1] ? -1 : 1) * Number(m[2].replace(/,/g, '')));

// known: SEC quarters, oldest first. Returns the new quarter's value, or null.
function find(rows, label, known) {
  const last = known[known.length - 1];
  const ago = last && known.find((q) => Math.abs(gap(q.end, last.end) - 273) <= 20); // the quarter a year before the new one
  if (!ago || !ago.val) return null;
  const found = [];
  for (const r of rows) {
    if (!label.test(r)) continue;
    const n = numbers(r);
    for (const k of [1e3, 1e6, 1]) {
      // the newest quarter is the first column; its year-ago figure follows within the next few
      const j = n.slice(0, 5).findIndex((v) => close(v * k, ago.val, k === 1e6 ? 0.002 : 0.0005));
      const v = n[0] * k;
      if (j >= 1 && !close(v, last.val, 0.0001) && v / ago.val > 0.3 && v / ago.val < 3.5) found.push(v);
    }
  }
  // two different answers (say, with and without special items) = not sure, so no answer
  return found.length && found.every((v) => close(v, found[0], 0.005)) ? { val: found[0], ago } : null;
}

export function readRelease(html, rev, profit) {
  const rows = [...html.matchAll(/<tr[\s\S]*?<\/tr>/gi)].map((m) => plain(m[0]));
  const s = find(rows, SALES, rev), p = find(rows, PROFIT, profit);
  if (!s || !p || s.ago.end !== p.ago.end || p.val > s.val) return null;
  // The exact last day of the quarter as written in the release, near the same date a year later.
  const want = new Date(s.ago.end).getTime() + 364 * DAY;
  let end = null;
  for (const m of plain(html).matchAll(new RegExp(`(${MONTHS.join('|')}) (\\d{1,2}), (\\d{4})`, 'g'))) {
    const t = Date.UTC(+m[3], MONTHS.indexOf(m[1]), +m[2]);
    if (Math.abs(t - want) <= 8 * DAY && (!end || Math.abs(t - want) < Math.abs(end - want))) end = t;
  }
  return end ? { end: new Date(end).toISOString().slice(0, 10), rev: s.val, profit: p.val } : null;
}
