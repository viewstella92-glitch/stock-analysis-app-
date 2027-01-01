import { toneKey } from './tone';
// What deserves a look today, most important first. Each stock gets one short reason; nothing here says "buy".
export function focusOf(i) {
  const good = toneKey(i.verdict) !== 'care';
  const zone = i.zone ? `$${i.zone.low}–${i.zone.high}` : '';
  if (i.verdict === 'opportunity') return { rank: 100, why: 'ผ่านเงื่อนไขครบ น่าศึกษาต่อ: ราคาต่ำกว่าสูตร งบดี และอยู่ใกล้แนวรับ' };
  const p = i.reversal && i.reversal.pattern;
  if (p && p.state === 'confirmed' && p.age <= 5) return { rank: 85, why: `${p.name} ยืนยันแล้ว ปิดเหนือ $${p.neck}` };
  if (i.verdictChange) return { rank: i.verdict === 'wait' ? 95 : 80, why: `คำตัดสินเปลี่ยนเป็น “${i.verdictLabel}”` };
  if (i.review) return { rank: 78, why: 'งบใหม่ออกแล้ว ทบทวนเหตุผลที่จดไว้' };
  if (i.daysToEarnings != null && i.daysToEarnings <= 3) return { rank: 75, why: i.daysToEarnings === 0 ? 'ประกาศงบวันนี้ ราคาอาจแกว่งแรง' : `อีก ${i.daysToEarnings} วันประกาศงบ ราคาอาจแกว่งแรง` };
  if (i.broken || i.freefall) return { rank: 70, why: 'ราคาหลุดแนวรับ ควรทบทวนแผน' };
  if (i.status === 'in' && i.trend !== 'down' && good) return { rank: 60, why: `ราคาลงมาที่แนวรับ ${zone}` };
  if (i.changePct != null && Math.abs(i.changePct) >= 5) return { rank: 55, why: `ราคา${i.changePct > 0 ? 'ขึ้น' : 'ลง'}แรง ${Math.abs(i.changePct).toFixed(1)}% ในวันล่าสุด` };
  if (p && p.state === 'forming' && p.away != null && p.away <= 3) return { rank: 52, why: `อีก ${Math.max(0, p.away).toFixed(1)}% จะยืนยัน ${p.name} ที่ $${p.neck}` };
  if (i.pending) return { rank: 50, why: `คำตัดสินอาจเปลี่ยนเป็น “${i.pending}” รอยืนยันอีกวัน` };
  if (i.zoneDist != null && i.zoneDist > 0 && i.zoneDist <= 2 && i.trend !== 'down' && good) return { rank: 40, why: `อีก ${i.zoneDist.toFixed(1)}% ถึงแนวรับ ${zone}` };
  return { rank: 0, why: null };
}

const ORDER = { opportunity: 6, watch: 5, neutral: 4, unrated: 3, wait: 2, expensive: 1, trap: 0 };
export function arrange(items) {
  const list = items.map((i) => ({ ...i, focus: focusOf(i) }));
  const far = (i) => (i.zoneDist == null ? 999 : i.zoneDist);
  list.sort((a, b) => b.focus.rank - a.focus.rank || (ORDER[b.verdict] ?? 3) - (ORDER[a.verdict] ?? 3) || far(a) - far(b) || a.ticker.localeCompare(b.ticker));
  return { list, today: list.filter((i) => i.focus.rank >= 40).slice(0, 3) };
}
