// One plain answer per stock: go (worth a look) | wait | care (not yet), with one short reason.
// "go" means a good business at a price that asks for nothing unusual. It is not a promise that the price will rise.
import { FEARS } from './fears';
import { thDate } from './format';

export const GROUPS = [
  { k: 'go', name: 'น่าสนใจ', color: 'var(--lime)' },
  { k: 'wait', name: 'รอก่อน', color: 'var(--yellow)' },
  { k: 'care', name: 'ยังไม่น่าซื้อ', color: '#ffb3a7' },
];

const g0 = (v) => `${Math.abs(v).toFixed(0)}%`;
const plain = (title, margin, bad) => ({
  ยอดขายหดตัว: 'ยอดขายลดลง',
  กำไรบางลงหรือยังขาดทุน: margin !== null && margin < 0 ? 'ยังขาดทุน' : 'กำไรบางลง',
  เงินสดแห้งลง: bad ? 'เงินสดติดลบ' : 'เงินสดเหลือน้อยลง',
  หนี้หนักเกินไป: 'หนี้เยอะ',
  ออกหุ้นเพิ่มเร็ว: 'ออกหุ้นเพิ่มบ่อย',
}[title] || title);

// auto: the saved or fresh automatic analysis. price: live price.
export function answer(ticker, auto, price) {
  const h = auto && auto.hold, r = auto && auto.ready;
  if (!h || !r) return { k: 'wait', why: 'ข้อมูลยังไม่พอให้ตัดสิน', rows: [], next: null };
  const f0 = FEARS[ticker];
  const f = f0 && !(r.period > f0.period) ? f0 : null; // a newer report makes the hand-made check out of date
  const late = r.newer && !(f && f.period > r.period) ? r.newer : null;
  const gl = auto.glance || {}, g = gl.g ?? null, m = gl.margin ?? null;
  const bad = ((auto.business && auto.business.bad) || []).map((t) => plain(t, m, true));
  const warn = (r.warn || []).filter((t) => !((auto.business && auto.business.bad) || []).includes(t)).map((t) => plain(t, m));
  const dear = r.need && r.need.past !== null && r.need.g > r.need.past;

  let k = 'wait', why;
  if (h.k === 'bad') { k = 'care'; why = bad.slice(0, 2).join(' ') || 'งบหลายปีที่ผ่านมายังอ่อน'; }
  else if (f && f.verdict === 'real') why = f.short;
  else if (h.k === 'none') why = 'งบยังน้อยเกินไป ตัดสินไม่ได้';
  else if (late) why = `รองบใหม่เข้าแอพ (ประกาศ ${thDate(late, { year: false })})`;
  else if (h.k === 'warn') { const x = bad[0] || warn[0]; why = x ? (g !== null && g >= 15 ? `โตเร็ว แต่${x}` : bad.concat(warn.filter((w) => !bad.includes(w))).slice(0, 2).join(' ')) : 'ธุรกิจดี แต่ราคาแพง'; }
  else if (r.price === 'good') { k = 'go'; why = (f && f.short) || 'ธุรกิจดี ราคาไม่แพง'; }
  else why = dear ? (r.pe >= 30 ? 'ธุรกิจดี แต่ราคาแพง' : 'ธุรกิจดี แต่ราคายังไม่ถูก') : auto.fairRange ? 'ธุรกิจดี แต่กำไรสูงผิดปกติ' : 'ธุรกิจดี แต่ยังไม่ชัดว่าราคาคุ้มไหม';

  const drop = r.top > 0 && price > 0 ? Math.max(0, (1 - price / r.top) * 100) : null;
  const biz = { good: ['ดี', 'go'], warn: ['พอใช้', 'wait'], bad: ['ไม่ดี', 'care'], none: ['ยังไม่รู้', 'calm'] }[h.k === 'warn' && !bad.length && !warn.length ? 'good' : h.k];
  const cost = { good: ['ไม่แพง', 'go'], mid: ['กลางๆ', 'wait'], bad: ['แพง', 'care'] }[r.price] || ['ยังไม่รู้', 'calm'];
  const sales = g === null ? null : g < 0 ? `ยอดขายลด ${g0(g)}` : `ยอดขายโต ${g0(g)}`;
  const left = m === null ? null : m < 0 ? 'ยังขาดทุน' : `ขาย $100 เหลือกำไร $${m.toFixed(0)}`;
  const care = f ? [f.word, 'wait', f.line]
    : bad.length || warn.length ? [(bad[0] || warn[0]), bad.length ? 'care' : 'wait', [...new Set([...bad, ...warn])].slice(1, 3).join(' และ') || 'ดูว่างบรอบหน้าดีขึ้นไหม']
      : auto.fairRange ? ['กำไรอาจลดลง', 'wait', 'กำไรตอนนี้สูงกว่าปกติมาก']
      : drop !== null && drop >= 40 ? ['ราคาลงแรง', 'wait', `ลง ${g0(drop)} จากยอด ควรรู้ก่อนว่าเพราะอะไร`]
        : dear ? ['ราคาคาดหวังสูง', 'wait', 'ต้องโตเร็วกว่าที่ผ่านมา ราคานี้ถึงจะคุ้ม']
          : h.k === 'none' ? ['ยังไม่รู้', 'calm', 'บริษัทมีงบให้ดูไม่กี่ไตรมาส'] : ['ไม่เจอเรื่องใหญ่', 'go', 'จากตัวเลขในงบ'];
  return {
    k, why, drop,
    late: late || (r.newer && f ? r.newer : null),
    rows: [
      { q: 'ธุรกิจดีไหม', a: biz[0], tone: biz[1], text: [sales, left].filter(Boolean).join(' ') || 'งบยังไม่ครบพอ' },
      { q: 'ราคาแพงไหม', a: cost[0], tone: cost[1], text: r.pe ? `จ่าย ${r.pe.toFixed(0)} เท่าของกำไรต่อปี` : 'ยังไม่มีกำไรพอให้เทียบ' },
      { q: 'ต้องระวังอะไร', a: care[0], tone: care[1], text: care[2] },
    ],
    next: f ? f.next : null,
  };
}
