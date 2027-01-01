// What deserves a look today for someone who buys to hold: the business first, then results, then price. Nothing here says "buy".
export function focusOf(i) {
  const good = i.hold && i.hold.k === 'good';
  if (i.verdictChange) return { rank: i.verdictChange.worse ? 100 : 80, why: i.verdictChange.text };
  if (i.daysToEarnings != null && i.daysToEarnings <= 3) return { rank: 75, why: i.daysToEarnings === 0 ? 'ประกาศงบวันนี้ รอดูว่าธุรกิจยังดีอยู่ไหม' : `อีก ${i.daysToEarnings} วันประกาศงบ รอดูว่าธุรกิจยังดีอยู่ไหม` };
  if (good && i.changePct != null && i.changePct <= -5) return { rank: 60, why: `ธุรกิจดี แต่ราคาลงแรง ${Math.abs(i.changePct).toFixed(1)}% ดูข่าวว่าเพราะอะไร` };
  if (good && i.status === 'in') return { rank: 50, why: `ธุรกิจดี และราคาอยู่ที่แนวรับ $${i.zone.low}–${i.zone.high}` };
  return { rank: 0, why: null };
}

const ORDER = { good: 3, warn: 2, none: 1, bad: 0 };
export function arrange(items) {
  const list = items.map((i) => ({ ...i, focus: focusOf(i) }));
  const o = (i) => (i.hold ? ORDER[i.hold.k] : 1);
  list.sort((a, b) => b.focus.rank - a.focus.rank || o(b) - o(a) || a.ticker.localeCompare(b.ticker));
  return { list, today: list.filter((i) => i.focus.rank >= 40).slice(0, 3) };
}
