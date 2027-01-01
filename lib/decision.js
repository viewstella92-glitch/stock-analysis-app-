// The one-page view: business, price, risk, timing — each with one sentence and, just as important, what is NOT known.
import { worstDrop } from './plain';
import { thDate } from './format';

const g0 = (v) => `${v < 0 ? '−' : ''}${Math.abs(v).toFixed(0)}%`;

export function decide({ facts, auto, health, implied, company }) {
  const rows = [];
  const s = facts.sec;
  const names = (st) => health.checks.filter((c) => c.status === st).map((c) => ({ sales: 'ยอดขาย', margin: 'กำไรต่อยอดขาย', cash: 'เงินสด', debt: 'หนี้', shares: 'จำนวนหุ้น' }[c.key]));
  const good = names('good');
  const bad = names('bad');
  rows.push({ key: 'business', title: 'ธุรกิจ', to: 'health', status: health.status, text: health.status === 'none' ? 'งบย้อนหลังไม่พอให้ตัดสิน' : [good.length ? `ดี: ${good.join(', ')}` : null, bad.length ? `น่ากังวล: ${bad.join(', ')}` : null].filter(Boolean).join(' · ') || 'กลางๆ ไม่เด่นและไม่แย่ชัดเจน' });

  const d = auto ? auto.discountPct : null;
  const unclear = !auto || auto.verdict === 'unrated' || d === null;
  const need = implied ? `ต้องโตปีละราว ${g0(implied.g)} ถึงจะคุ้ม${implied.past !== null ? ` ที่ผ่านมา${implied.pastOf}โตปีละ ${g0(implied.past)}` : ''}` : null;
  let price = unclear ? 'none' : d >= 15 ? 'good' : d <= -20 ? 'bad' : 'mid';
  if (implied && implied.status === 'bad' && price !== 'bad') price = price === 'good' ? 'mid' : 'bad';
  rows.push({ key: 'price', title: 'ราคา', to: 'implied', status: price, text: [unclear ? 'ประเมินมูลค่าได้ไม่ชัด' : d >= 0 ? `ต่ำกว่ามูลค่าประเมิน ${g0(d)}` : `สูงกว่ามูลค่าประเมิน ${g0(-d)}`, need].filter(Boolean).join(' · ') });

  const flags = [];
  if (s && s.netIncome && s.netIncome.val < 0) flags.push('ไตรมาสล่าสุดยังขาดทุน');
  if (s && s.revenue && s.netIncome && s.revenue.yoy < 0 && s.netIncome.yoy < 0) flags.push('รายได้และกำไรลดทั้งคู่');
  const bad5 = new Set(health.checks.filter((c) => c.status === 'bad').map((c) => c.key));
  if (bad5.has('debt')) flags.push('หนี้สูงเทียบกับเงินสดที่หาได้');
  if (bad5.has('shares')) flags.push('ออกหุ้นเพิ่มเร็ว');
  const w = worstDrop(facts.history);
  if (w && w.drop <= -50) flags.push(`ราคาเคยร่วง ${g0(-w.drop)} จากยอด`);
  const days = facts.earnings && !facts.earnings.unconfirmed ? Math.round((new Date(facts.earnings.date) - Date.now()) / 86400000) : null;
  if (days !== null && days >= 0 && days <= 14) flags.push(`อีก ${days} วันประกาศงบ`);
  rows.push({ key: 'risk', title: 'ความเสี่ยง', to: 'company', status: flags.length >= 2 ? 'bad' : flags.length ? 'mid' : 'good', text: flags.length ? flags.join(' · ') : 'ไม่เจอสัญญาณอันตรายในตัวเลข แต่ยังต้องอ่านความเสี่ยงของธุรกิจ' });

  const rev = facts.chart && facts.chart.reversal;
  const trend = facts.levels && facts.levels.trend;
  rows.push({ key: 'timing', title: 'จังหวะ', to: 'reversal', minor: true, status: !rev ? 'none' : trend === 'up' || rev.key === 'confirmed' ? 'good' : trend === 'down' && ['falling', 'pause', 'failed'].includes(rev.key) ? 'bad' : 'mid', text: rev ? `${trend === 'up' ? 'ขาขึ้น' : trend === 'down' ? 'ขาลง' : 'ทิศทางไม่ชัด'}${rev.key !== 'up' ? ` · ${rev.label}` : ''}` : 'ประวัติราคาไม่พอ' });

  const missing = health.checks.filter((c) => c.status === 'none').map((c) => `${c.title} ${c.text}`);
  if (!s) missing.push('ไม่มีงบที่ SEC ให้ตรวจ');
  else if (s.stale) missing.push(`งบไตรมาสล่าสุดยังไม่เข้าระบบ SEC ที่มีคือถึง ${thDate(s.period)}`);
  if (auto && auto.fairRange) missing.push('มูลค่าเป็นช่วงกว้าง เพราะไม่รู้ว่ากำไรระดับนี้จะอยู่ต่อไหม');
  else if (unclear) missing.push('สูตรมูลค่าใช้กับหุ้นนี้ไม่ได้');
  if (implied && implied.past === null) missing.push('ไม่มีอัตราโตในอดีตให้เทียบ');
  if (facts.earnings && facts.earnings.unconfirmed) missing.push('วันงบรอบหน้ายังไม่ยืนยัน');
  if (facts.history && facts.history.length < 250) missing.push(`ประวัติราคามีแค่ ${facts.history.length} วันทำการ`);
  const c = company && company.data;
  if (!c) missing.push('ยังไม่มีคำอธิบายธุรกิจจากเอกสารบริษัท');
  else if (Date.now() - new Date(c.filing.filed) > 270 * 86400000) missing.push(`คำอธิบายธุรกิจมาจากเอกสารเมื่อ ${thDate(c.filing.filed)} อาจไม่ทันเรื่องใหม่`);
  return { rows, missing };
}
