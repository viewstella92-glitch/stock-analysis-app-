// One plain answer per stock: sell (at the resistance) | go (good business, price at support) | wait (good business, price not there) | care (business not good enough).
// It describes where the price is. It is not a promise that the price will rise.
import { FEARS } from './fears';
import { thDate } from './format';
import { stageOf } from './swing';

export const GROUPS = [
  { k: 'sell', name: 'ถึงเป้าแรกแล้ว', color: 'var(--sky)' },
  { k: 'go', name: 'อยู่แถวแนวรับใหญ่', sub: 'พื้นฐานดี', color: 'var(--lime)' },
  { k: 'wait', name: 'รอย่อก่อน', sub: 'พื้นฐานดี', color: 'var(--yellow)' },
  { k: 'care', name: 'พื้นฐานยังไม่ผ่าน', color: '#ffb3a7' },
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
  if (!h || !r) return { k: 'care', pass: false, why: 'ข้อมูลยังไม่พอให้ตัดสิน', rows: [], next: null, stage: 'none' };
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

  const cyc = auto.exit && auto.exit.type === 'cycle';
  if (k === 'care' && cyc) why = `หุ้นวัฏจักร ${bad.includes('ออกหุ้นเพิ่มบ่อย') ? 'ออกหุ้นเพิ่มบ่อย' : why}`; // one weak quarter says little here

  // The business decides first; only then does the chart say when.
  const pass = (h.k === 'good' || (h.k === 'warn' && !bad.length && !warn.length)) && !(f && f.verdict === 'real') && !late;
  const plan = auto.swing || null, stage = stageOf(plan, price);
  const exit = auto.exit || { k: 'none' };
  const cost1 = { good: 'ราคาไม่แพง', bad: 'ราคาแพง' }[r.price] || (r.pe >= 30 ? 'ราคาแพง' : 'ราคากลางๆ');
  const chartTxt = exit.tired ? 'แต่กราฟยังอ่อนแรง' : exit.below === 0 && !exit.tired ? 'กราฟแข็งแรง' : '';
  let title = null;
  if (stage === 'sell') { k = 'sell'; title = 'ถึงเป้าแรกแล้ว'; why = exit.k !== 'sell' && !exit.weak && pass ? 'งบยังดี ถือต่อได้ หรือเก็บกำไรบางส่วน' : 'งบมีข้อกังวล ดูว่าจะเก็บกำไรไหม'; }
  else if (!pass) { k = 'care'; if (late) title = 'รอดูงบใหม่'; }
  else {
    k = stage === 'buy' || stage === 'add' ? 'go' : 'wait';
    title = { buy: 'อยู่แถวแนวรับใหญ่', add: 'ถึงจุดถัว', between: 'หลุดแนวรับแรก', hold: 'เลยจุดซื้อมาแล้ว', wait: 'รอย่อก่อน', none: 'ยังไม่มีแนวรับ' }[stage];
    why = ['พื้นฐานดี', cost1, chartTxt].filter(Boolean).join(' ');
  }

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
    k, why, drop, title, pass, stage, plan, exit, guide: auto.guide || null, biz: [sales, left].filter(Boolean).join(' ') || 'งบยังไม่ครบพอ', dear: cost1 === 'ราคาแพง',
    late: late || (r.newer && f ? r.newer : null),
    rows: [
      { q: 'ธุรกิจดีไหม', a: biz[0], tone: biz[1], text: [sales, left].filter(Boolean).join(' ') || 'งบยังไม่ครบพอ' },
      { q: 'ราคาแพงไหม', a: cost[0], tone: cost[1], text: r.pe ? `จ่าย ${r.pe.toFixed(0)} เท่าของกำไรต่อปี` : 'ยังไม่มีกำไรพอให้เทียบ' },
      { q: 'ต้องระวังอะไร', a: care[0], tone: care[1], text: care[2] },
    ],
    next: f ? f.next : null,
  };
}
