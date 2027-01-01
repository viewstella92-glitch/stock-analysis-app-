// After each report: what got better, what got worse, and is the reason to own it still there?
import { ttm, yearAgo } from './hold';
import { bigMoney, pct } from './format';

const p1 = (v) => `${v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}%`;
const state = (d, band) => (d >= band ? 'up' : d <= -band ? 'down' : 'same');

export function reviewQuarter(sec, signs, history) {
  const q = sec && sec.quarters;
  if (!q || !q.rev.length) return null;
  const z = q.rev[q.rev.length - 1];
  if ((Date.now() - new Date(z.end)) / 86400000 > 200) return null;
  const rows = [];
  const put = (key, title, st, text) => rows.push({ key, title, st, text });
  const at = (list, end) => list.find((x) => x.end === end);
  const grow = (list, x) => { const y = x && yearAgo(list, x); return y && y.val > 0 ? (x.val / y.val - 1) * 100 : null; };

  const g = grow(q.rev, z), g0 = grow(q.rev, q.rev[q.rev.length - 2]);
  if (g !== null) put('sales', 'ยอดขาย', g < 0 ? 'down' : g0 === null ? (g > 2 ? 'up' : 'same') : state(g - g0, Math.max(2, Math.abs(g0) * 0.2)), `${bigMoney(z.val)} เทียบปีก่อน ${pct(g, 0)}${g0 === null ? '' : ` ไตรมาสก่อนหน้า ${pct(g0, 0)}`}`);

  const p = at(q.profit, z.end), ry = yearAgo(q.rev, z), py = p && yearAgo(q.profit, p);
  if (p && py && ry && z.val > 0 && ry.val > 0) {
    const a = (p.val / z.val) * 100, b = (py.val / ry.val) * 100;
    put('margin', 'กำไรต่อยอดขาย', state(a - b, 1), `${q.profitName}เหลือ ${p1(a)} ของยอดขาย ปีก่อน ${p1(b)}`);
  }
  const f0 = ttm(q.fcf), f1 = ttm(q.fcf, 4) ?? (q.full ? q.full.fcf : null);
  const lender = signs.signs.some((s) => s.key === 'cash' && s.state === 'none');
  if (!lender && f0 !== null && f1 != null && q.fcf[q.fcf.length - 1].end === z.end) put('cash', 'เงินสดที่เหลือ', f0 < 0 && f1 < 0 ? state(f0 - f1, Math.abs(f1) * 0.1) : state((f0 - f1) / Math.max(Math.abs(f1), 1), 0.1), `รอบปี ${bigMoney(f0)} ${q.full ? `ปี ${q.full.year}` : 'ปีก่อนหน้า'} ${bigMoney(f1)}`);
  if (q.shares && q.shares.end === z.end && Math.abs(q.shares.yoy) < 50) /* bigger: going public or a merger, not dilution as usual */ put('shares', 'จำนวนหุ้น', state(-q.shares.yoy, 0.5), Math.abs(q.shares.yoy) < 0.05 ? 'เท่าปีก่อน' : `${q.shares.yoy > 0 ? 'เพิ่ม' : 'ลด'} ${Math.abs(q.shares.yoy).toFixed(1)}% จากปีก่อน ${q.shares.yoy > 0 ? 'ส่วนของเราเล็กลง' : 'ส่วนของเราใหญ่ขึ้น'}`);
  const e = (history || [])[0];
  if (e && e.period && e.surprisePct != null && Math.abs(new Date(e.period) - new Date(z.end)) / 86400000 <= 45) put('expect', 'เทียบที่ตลาดคาด', state(e.surprisePct, 2), `กำไรต่อหุ้น${Math.abs(e.surprisePct) < 2 ? 'ใกล้เคียงที่คาด' : e.surprisePct > 0 ? 'ดีกว่าคาด' : 'แย่กว่าคาด'} ${pct(e.surprisePct, 0)} · มีผลกับราคาระยะสั้นมากกว่าธุรกิจ`);
  if (rows.length < 2) return null;
  const n = (s) => rows.filter((r) => r.st === s && r.key !== 'expect').length;
  const end = { good: ['good', 'ธุรกิจยังเข้าเกณฑ์ เหตุผลที่ถือยังอยู่'], warn: ['mid', 'เหตุผลที่ถือยังอยู่ แต่มีข้อให้จับตา'], bad: ['bad', 'ควรทบทวนว่ายังอยากถือไหม'], none: ['none', 'งบยังไม่ครบพอให้ตอบ'] }[signs.status];
  return { newer: sec.newer || null, oneOff: sec.oneOff ? sec.oneOff.extra : null, period: z.end, source: q.source || 'SEC EDGAR', rows, up: n('up'), down: n('down'), tone: end[0], verdict: end[1], watch: signs.signs.filter((s) => s.state === 'bad' || s.state === 'warn').map((s) => s.title) };
}
