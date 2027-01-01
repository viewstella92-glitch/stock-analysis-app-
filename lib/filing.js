// Text helpers for SEC filings (no fetching): HTML → plain text → the "Business" and "Risk Factors" parts.
const ENT = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", rsquo: "'", lsquo: "'", ldquo: '"', rdquo: '"', ndash: '-', mdash: '-', bull: '•', reg: '', trade: '' };

export function htmlToText(html) {
  return html
    .replace(/<ix:header[\s\S]*?<\/ix:header>/gi, ' ')
    .replace(/<(script|style|head)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/(p|div|tr|li|h[1-6]|table)>|<br\s*\/?>/gi, '\n')
    .replace(/<\/td>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? ' ')
    .replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, '-')
    .replace(/[ \t\u00a0\u200b]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{2,}/g, '\n');
}

// The headings also appear in the table of contents and in cross-references, so take the longest stretch.
function section(text, start, end, min = 3000) {
  const ends = [...text.matchAll(end)].map((m) => m.index);
  let best = '';
  for (const m of text.matchAll(start)) {
    const stop = ends.find((e) => e > m.index) ?? text.length;
    if (stop - m.index > best.length) best = text.slice(m.index, stop);
  }
  return best.length >= min ? best : '';
}

export function splitFiling(raw, form) {
  const text = '\n' + raw;
  const i = (n) => `item\\s*${n}\\s*[.:-]?\\s*`;
  const re = (s) => new RegExp(s, 'gi');
  let business = '';
  let risks = '';
  if (/^10-K/.test(form)) {
    business = section(text, re(`\\n${i('1')}(?:description of )?business`), re(`\\n${i('1a')}risk factors`)) || section(text, re(`\\n${i('1')}(?:description of )?business`), re(`\\n${i('2')}propert`));
    risks = section(text, re(`\\n${i('1a')}risk factors`), re(`\\n${i('1b')}unresolved|\\n${i('2')}propert`));
  } else if (/^(20-F|40-F)/.test(form)) {
    business = section(text, re(`\\n${i('4')}information on the company`), re(`\\n${i('4a')}|\\n${i('5')}operating`));
    risks = section(text, re(`\\n(?:d\\.?\\s*)?risk factors\\s*\\n`), re(`\\n${i('4')}information on the company`));
  } else {
    business = section(text, re(`\\n(?:our )?business\\s*\\n`), re(`\\nmanagement\\s*\\n`)) || section(text, re(`\\nprospectus summary\\s*\\n`), re(`\\nrisk factors\\s*\\n`));
    risks = section(text, re(`\\nrisk factors\\s*\\n`), re(`\\n(?:use of proceeds|special note regarding|cautionary note)[^\\n]*\\n`));
  }
  return { business, risks };
}

const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
// Checks that a short English phrase really stands in the filing.
export function quoteChecker(source) {
  const hay = ` ${norm(source)} `;
  return (q) => {
    const words = norm(q).split(' ');
    if (words.length < 4) return false;
    if (hay.includes(` ${words.join(' ')} `)) return true;
    // Almost word for word (a skipped footnote mark or "..."): at least 80% of its 5-word runs must be in the filing.
    if (words.length < 9) return false;
    const runs = words.slice(0, -4).map((_, i) => words.slice(i, i + 5).join(' '));
    return runs.filter((r) => hay.includes(` ${r} `)).length / runs.length >= 0.8;
  };
}
