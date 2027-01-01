// Turns the numbers into things you can picture. Pure arithmetic on data already shown in the app.
import { bigMoney, pct, thDate } from './format';

const d2 = (v) => `$${Math.abs(v) >= 100 ? Math.round(v).toLocaleString('en-US') : v.toFixed(Math.abs(v) < 10 ? 2 : 1)}`;

export function worstDrop(history) {
  let peak = null;
  let worst = null;
  for (const b of history || []) {
    if (!peak || b.close > peak.close) peak = b;
    const drop = (b.close / peak.close - 1) * 100;
    if (!worst || drop < worst.drop) worst = { drop, from: peak.date, to: b.date };
  }
  return worst && worst.drop < 0 ? worst : null;
}

export function typicalMove(history) {
  const h = (history || []).slice(-252);
  const moves = h.slice(1).map((b, i) => Math.abs(b.close / h[i].close - 1) * 100).sort((a, b) => a - b);
  return moves.length > 40 ? moves[Math.floor(moves.length / 2)] : null;
}

export function plainNumbers(facts) {
  const s = facts.sec;
  const out = [];
  const pe = facts.pe && facts.pe.val;
  if (pe > 0) out.push({ icon: '💵', big: d2(100 / pe), title: 'กำไรต่อปี ต่อเงินลงทุน $100', text: `ซื้อหุ้น $100 วันนี้ เท่ากับซื้อกำไรของบริษัทปีละราว ${d2(100 / pe)} (ถ้ากำไรเท่าเดิม) กำไรส่วนนี้ไม่ได้จ่ายให้เราทั้งหมด บริษัทอาจเก็บไว้ขยายกิจการ` });
  else if (s && s.netIncome && s.netIncome.val < 0) out.push({ icon: '💵', big: 'ยังขาดทุน', title: 'ซื้อความหวัง ไม่ใช่กำไร', text: `ไตรมาสล่าสุดขาดทุน ${bigMoney(Math.abs(s.netIncome.val))} ราคาหุ้นจึงขึ้นกับว่าอนาคตจะทำกำไรได้ไหม` });
  if (s && s.revenue && s.netIncome && s.revenue.val > 0 && s.revenue.end === s.netIncome.end) {
    const m = (s.netIncome.val / s.revenue.val) * 100;
    out.push(m >= 0
      ? { icon: '🧾', big: d2(m), title: 'ขายได้ $100 เหลือกำไร', text: `ไตรมาสล่าสุดขายได้ ${bigMoney(s.revenue.val)} หักทุกอย่างแล้วเหลือ ${bigMoney(s.netIncome.val)}` }
      : { icon: '🧾', big: `−${d2(-m)}`, title: 'ขายได้ $100 ขาดทุน', text: `ไตรมาสล่าสุดขายได้ ${bigMoney(s.revenue.val)} แต่ขาดทุน ${bigMoney(Math.abs(s.netIncome.val))}` });
  }
  if (s && s.cash && s.debt && !s.debt.notReported) {
    const rich = s.cash.val >= s.debt.val;
    out.push({ icon: '🏦', big: rich ? 'เงินสดมากกว่าหนี้' : 'หนี้มากกว่าเงินสด', title: 'ถ้าเจอปีแย่ๆ', text: `มีเงินสด ${bigMoney(s.cash.val)} เทียบหนี้ระยะยาว ${bigMoney(s.debt.val)}${rich ? '' : ' ต้องดูว่าเงินสดที่หาได้พอจ่ายดอกเบี้ยไหม'}` });
  }
  const w = worstDrop(facts.history);
  if (w) out.push({ icon: '🎢', big: d2(100 + w.drop), title: 'เงิน $100 เคยเหลือต่ำสุด', text: `ถ้าซื้อวันแพงสุด ${thDate(w.from)} จะเหลือเท่านี้ในวันที่ ${thDate(w.to)} (${pct(w.drop, 0)}) ในช่วงราคาย้อนหลังที่มี ไม่เกิน 2 ปี` });
  const t = typicalMove(facts.history);
  if (t) out.push({ icon: '〰️', big: `±${t.toFixed(1)}%`, title: 'วันธรรมดาราคาขยับ', text: 'ครึ่งหนึ่งของวันขยับน้อยกว่านี้ อีกครึ่งมากกว่านี้ ถ้าเห็นลงแค่นี้ถือว่าปกติ ยังไม่ต้องตกใจ' });
  return out;
}

// Reasons for, reasons against, and what would prove the idea wrong — all from the analysis already on the page.
export function beforeBuying(facts, auto) {
  if (!auto) return null;
  const pick = (type) => (auto.reasons || []).filter((r) => r.type === type).map((r) => r.text).slice(0, 4);
  const wrong = [];
  const s = facts.sec;
  if (s && s.revenue && s.revenue.yoy != null) wrong.push(s.revenue.yoy > 0 ? 'งบรอบหน้ารายได้กลับมาหดตัว' : 'งบรอบหน้ารายได้ยังหดต่อ');
  if (s && s.netIncome) wrong.push(s.netIncome.val > 0 ? 'กำไรต่อยอดขายบางลงหลายไตรมาสติด' : 'ยังขาดทุนโดยไม่เห็นว่าดีขึ้น');
  wrong.push('บริษัทต้องกู้หนักหรือออกหุ้นเพิ่มเพื่ออยู่ต่อ');
  const next = auto.basis && auto.basis.nextEarnings;
  return { good: pick('up'), bad: pick('down'), wrong: wrong.slice(0, 3), next };
}
