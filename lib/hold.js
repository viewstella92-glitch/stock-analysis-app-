// For buying good businesses and holding for years: is the reason to own it still true? No price stops.
import { bigMoney, pct } from './format';

export const HOLD_TONE = { good: 'opportunity', warn: 'watch', bad: 'trap', none: 'neutral' }; // keys of lib/tone.js

// From research/hold: 5-year holds of 108 large US stocks, 2006-2026.
export const PAST = { n: 19446, stocks: 108, under10: 61, under30: 29, back: 71, lost: 10, splitCost: 1.3, splitBetter: 39, dipCame: 46, dipBetter: 49 };

const DAY = 86400000;
const gap = (a, b) => (new Date(b) - new Date(a)) / DAY;
const yearAgo = (q, x) => q.find((y) => Math.abs(gap(y.end, x.end) - 365) <= 20);
// Sum of four quarters in a row ending `back` quarters before the newest.
function ttm(q, back = 0) {
  const s = q.slice(0, q.length - back).slice(-4);
  return s.length === 4 && gap(s[0].end, s[3].end) < 300 ? s.reduce((t, x) => t + x.val, 0) : null;
}
const p1 = (v) => `${v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}%`;

export { ttm, yearAgo };

// Five warning signs in the business itself. ok | warn | bad | none
export function businessSigns(sec, health, industry = '') {
  const q = (sec && sec.quarters) || { rev: [], profit: [], fcf: [] };
  const lender = /bank|insurance|financial/i.test(industry || '');
  const old = !q.rev.length || gap(q.rev[q.rev.length - 1].end, new Date().toISOString()) > 200;
  const out = [];
  const put = (key, title, state, text) => out.push({ key, title, state, text });

  const grow = q.rev.slice(-2).map((x) => { const y = yearAgo(q.rev, x); return y && y.val > 0 ? (x.val / y.val - 1) * 100 : null; });
  const g = grow[grow.length - 1];
  if (old || g == null) put('sales', 'ยอดขายหดตัว', 'none', 'ไม่มีงบไตรมาสล่าสุดพอให้เทียบ');
  else put('sales', 'ยอดขายหดตัว', g < 0 && grow.length === 2 && grow[0] != null && grow[0] < 0 ? 'bad' : g < 0 ? 'warn' : 'ok', `เทียบปีก่อน ไตรมาสล่าสุด ${pct(g, 0)}${grow.length === 2 && grow[0] != null ? ` ก่อนหน้านั้น ${pct(grow[0], 0)}` : ''}`);

  const was = q.full || {}; // last full year, when older quarters are missing
  const r0 = ttm(q.rev), r1 = ttm(q.rev, 4) ?? was.rev ?? null, m0 = ttm(q.profit), m1 = ttm(q.profit, 4) ?? was.profit ?? null;
  const same = q.rev.length && q.profit.length && q.rev[q.rev.length - 1].end === q.profit[q.profit.length - 1].end;
  if (old || !same || !(r0 > 0) || !(r1 > 0) || m0 === null || m1 === null) put('margin', 'กำไรบางลงหรือยังขาดทุน', 'none', 'ไม่มีงบ 2 ปีล่าสุดครบให้เทียบ');
  else { const a = (m0 / r0) * 100, b = (m1 / r1) * 100; put('margin', 'กำไรบางลงหรือยังขาดทุน', a < 0 || a - b <= -3 ? 'bad' : a - b <= -1.5 ? 'warn' : 'ok', `${q.profitName}ต่อยอดขายในรอบปี ${p1(b)} → ${p1(a)}${a < 0 ? ' ยังขาดทุน' : ''}`); }

  const f0 = ttm(q.fcf), f1 = ttm(q.fcf, 4) ?? was.fcf ?? null;
  if (lender) put('cash', 'เงินสดแห้งลง', 'none', 'ใช้วัดธนาคารหรือประกันไม่ได้');
  else if (q.customers) put('cash', 'เงินสดแห้งลง', 'none', 'เงินสดที่เข้ามามีเงินที่ลูกค้าฝากไว้ปนอยู่ จึงบอกไม่ได้ว่าเป็นของบริษัทเท่าไร');
  else if (old || f0 === null) put('cash', 'เงินสดแห้งลง', 'none', 'ไม่มีข้อมูลเงินสด 4 ไตรมาสล่าสุดครบ');
  else put('cash', 'เงินสดแห้งลง', f0 < 0 ? (r0 > 0 && -f0 < r0 * 0.01 ? 'warn' : 'bad') : f1 > 0 && f0 < f1 * 0.7 ? 'warn' : 'ok', `เงินสดเหลือในรอบปี ${bigMoney(f0)}${f1 !== null ? ` ${q.full ? `ปี ${q.full.year}` : 'ปีก่อนหน้า'} ${bigMoney(f1)}` : ''}`);

  const from = (k) => (health.checks || []).find((c) => c.key === k) || { status: 'none', text: '' };
  for (const [k, t] of [['debt', 'หนี้หนักเกินไป'], ['shares', 'ออกหุ้นเพิ่มเร็ว']]) { const c = from(k); put(k, t, { good: 'ok', mid: 'warn', bad: 'bad' }[c.status] || 'none', c.text); }

  const n = (s) => out.filter((x) => x.state === s).length;
  const known = 5 - n('none');
  return { signs: out, known, status: known < 3 ? 'none' : n('bad') >= 2 ? 'bad' : n('bad') || n('warn') >= 2 ? 'warn' : 'good', bad: out.filter((x) => x.state === 'bad').map((x) => x.title), source: q.source || null, glance: { g: old || g == null ? null : g, margin: !old && r0 > 0 && m0 !== null && same ? (m0 / r0) * 100 : null, move: !old && r0 > 0 && r1 > 0 && m0 !== null && m1 !== null && same ? (m0 / r0 - m1 / r1) * 100 : null, yearG: !old && r0 > 0 && r1 > 0 ? (r0 / r1 - 1) * 100 : null, runway: !old && f0 < 0 && sec.cash && sec.cash.val > 0 ? sec.cash.val / -f0 : null }, period: q.rev.length ? q.rev[q.rev.length - 1].end : null };
}

// The one-line answer at the top. Price is a question about expectations, not a forecast.
export function holdAnswer(health, signs, price) {
  if (health.status === 'none' || signs.status === 'none') return { k: 'none', label: 'งบยังไม่พอให้ตัดสิน', text: 'ยังบอกไม่ได้ว่าเป็นธุรกิจที่ควรถือยาวไหม' };
  if (health.status === 'bad' || signs.status === 'bad') return { k: 'bad', label: 'ยังไม่เข้าเกณฑ์ธุรกิจดีถือยาว', text: 'มีข้อกังวลในธุรกิจหลายข้อ ดูด้านล่างก่อน' };
  if (health.status !== 'good' || signs.status !== 'good') return { k: 'warn', label: 'ธุรกิจยังมีข้อกังวล', text: 'ศึกษาข้อที่ขึ้นเตือนก่อนตัดสินใจ' };
  if (price === 'bad') return { k: 'warn', label: 'ธุรกิจดี แต่ราคาคาดหวังสูง', text: 'ต้องโตเร็วกว่าที่เคยทำได้ ราคานี้ถึงจะคุ้ม' };
  return { k: 'good', label: 'เข้าเกณฑ์ธุรกิจดี', text: price === 'good' ? 'และราคาไม่ได้ต้องการการเติบโตเกินจริง' : 'ส่วนราคายังสรุปไม่ชัดว่าคุ้มไหม' };
}

// Daily bars → weekly, for the long chart.
export function weekly(bars) {
  const out = [];
  let key = null;
  for (const b of bars) {
    const k = Math.floor((new Date(b.date).getTime() / DAY + 3) / 7); // weeks start on Monday
    if (k !== key) { out.push({ date: b.date, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume || 0 }); key = k; }
    else { const w = out[out.length - 1]; w.high = Math.max(w.high, b.high); w.low = Math.min(w.low, b.low); w.close = b.close; w.volume += b.volume || 0; }
  }
  return out;
}

// What holding this stock has felt like: yearly result and the deepest fall, dividends included.
export function journey(bars) {
  const v = bars.filter((b) => b.adj > 0);
  if (v.length < 252) return null;
  const a = v[0], z = v[v.length - 1], years = gap(a.date, z.date) / 365.25;
  let top = v[0], worst = { drop: 0 };
  for (const b of v) { if (b.adj > top.adj) top = b; const d = (b.adj / top.adj - 1) * 100; if (d < worst.drop) worst = { drop: d, from: top.date, to: b.date, peak: top.adj }; }
  const back = worst.to ? v.find((b) => b.date > worst.to && b.adj >= worst.peak) : null;
  return { years: Math.round(years * 10) / 10, yearly: years >= 2 ? ((z.adj / a.adj) ** (1 / years) - 1) * 100 : null, drop: worst.drop, from: worst.from, to: worst.to, back: back ? back.date : null, months: back ? Math.round(gap(worst.from, back.date) / 30.4) : null };
}
