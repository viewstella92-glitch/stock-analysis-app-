// Is the business itself getting better? Five plain checks on five years of filings.
// status: good | mid | bad | none (not enough data — said out loud, never guessed).
import { bigMoney, pct } from './format';

const cagr = (a, b, n) => (a > 0 && b > 0 && n > 0 ? ((b / a) ** (1 / n) - 1) * 100 : null);
const p1 = (v) => `${v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}%`;

// A company that sold or split off most of its business isn't the same company: compare only the years since.
export function sameBusiness(annual) {
  const y = annual || [];
  let from = 0;
  for (let i = 1; i < y.length; i++) if (y[i - 1].revenue > 0 && y[i].revenue < y[i - 1].revenue * 0.3) from = i;
  return { years: y.slice(from), cut: from ? y[from].year : null };
}

export function businessHealth(annual, industry = '') {
  const { years: y, cut } = sameBusiness(annual);
  const n = y.length;
  const out = [];
  const put = (key, title, status, text, series = null) => out.push({ key, title, status, text, series });
  const lender = /bank|insurance|financial/i.test(industry || '');
  const a = y[0];
  const z = y[n - 1];
  const few = 'งบรายปีที่ SEC มีไม่ถึง 2 ปี ยังดูแนวโน้มไม่ได้';
  const ser = (f, unit) => y.map((r) => ({ year: r.year, v: f(r) })).filter((s) => s.v !== null && isFinite(s.v)).map((s) => ({ ...s, unit }));

  // 1 sales
  if (n < 2) put('sales', 'ยอดขายโตไหม', 'none', few);
  else {
    const ups = y.slice(1).filter((r, i) => r.revenue > y[i].revenue).length;
    const g = cagr(a.revenue, z.revenue, n - 1);
    put('sales', 'ยอดขายโตไหม', ups === n - 1 && g >= 5 ? 'good' : z.revenue < y[n - 2].revenue || g < 0 ? 'bad' : 'mid', `โต ${ups} จาก ${n - 1} ปี${g !== null ? ` เฉลี่ยปีละ ${pct(g, 0)}` : ''} (${bigMoney(a.revenue)} → ${bigMoney(z.revenue)})`, ser((r) => r.revenue, 'money'));
  }

  // 2 margin
  const useOp = y.filter((r) => r.operating !== null).length >= 2;
  const margin = (r) => { const v = useOp ? r.operating : r.profit; return v === null || !(r.revenue > 0) ? null : (v / r.revenue) * 100; };
  const ms = ser(margin, 'pct');
  if (ms.length < 2) put('margin', 'ขายของแล้วเหลือกำไรมากขึ้นไหม', 'none', few);
  else {
    const m0 = ms[0].v;
    const m1 = ms[ms.length - 1].v;
    const d = m1 - m0;
    put('margin', 'ขายของแล้วเหลือกำไรมากขึ้นไหม', m1 < 0 ? 'bad' : d >= 1 || (m1 >= 15 && d > -3) ? 'good' : d <= -3 ? 'bad' : 'mid', `${useOp ? 'กำไรจากการดำเนินงาน' : 'กำไรสุทธิ'}ต่อยอดขาย ${p1(m0)} → ${p1(m1)}${m1 < 0 ? (d > 0 ? ' ยังขาดทุน แต่ดีขึ้น' : ' ยังขาดทุน') : ''}`, ms);
  }

  // 3 cash behind the profit (last 3 years together, single years are lumpy)
  const r3 = y.slice(-3).filter((r) => r.ocf !== null && r.profit !== null);
  if (lender) put('cash', 'กำไรเป็นเงินสดจริงไหม', 'none', 'ธนาคาร/ประกัน/สินเชื่อ เงินสดเข้าออกตามเงินลูกค้า ใช้วิธีนี้วัดไม่ได้');
  else if (r3.length < 2) put('cash', 'กำไรเป็นเงินสดจริงไหม', 'none', 'ไม่มีข้อมูลกระแสเงินสดพอ');
  else {
    const ocf = r3.reduce((s, r) => s + r.ocf, 0);
    const prof = r3.reduce((s, r) => s + r.profit, 0);
    const fcf = r3.reduce((s, r) => s + r.fcf, 0);
    const odd = prof > 0 && ocf > prof * 2.5; // customer deposits, or very heavy depreciation
    const st = odd && fcf > 0 ? 'mid' : fcf > 0 && (prof <= 0 || ocf >= prof * 0.8) ? 'good' : ocf < 0 || fcf < 0 ? 'bad' : 'mid';
    put('cash', 'กำไรเป็นเงินสดจริงไหม', st, `${r3.length} ปีล่าสุดรวมกัน ${prof < 0 ? 'ขาดทุน' : 'กำไร'} ${bigMoney(Math.abs(prof))} เงินสดจากธุรกิจ ${bigMoney(ocf)} หลังหักเงินลงทุนเหลือ ${bigMoney(fcf)}${odd ? ' · เงินสดเข้าสูงกว่ากำไรมาก อาจมีเงินของลูกค้าหรือค่าเสื่อมปนอยู่' : ''}`, ser((r) => r.fcf, 'money'));
  }

  // 4 debt
  if (lender) put('debt', 'หนี้หนักไหม', 'none', 'ธนาคาร/ประกัน/สินเชื่อ หนี้เป็นส่วนหนึ่งของธุรกิจ เทียบแบบบริษัททั่วไปไม่ได้');
  else if (!z || z.debt === null || z.cash === null) put('debt', 'หนี้หนักไหม', 'none', z && z.cash !== null ? `มีเงินสด ${bigMoney(z.cash)} แต่ไม่พบตัวเลขหนี้ระยะยาวในงบแบบที่แอพอ่านได้` : 'ไม่พบตัวเลขหนี้หรือเงินสด');
  else {
    const net = z.debt - z.cash;
    const spare = z.profit > 0 ? Math.min(z.fcf, z.profit * 1.5) : z.fcf; // don't count customers' money as ours
    const years = net > 0 && spare > 0 ? net / spare : null;
    put('debt', 'หนี้หนักไหม', net <= 0 ? 'good' : years === null || years > 5 ? 'bad' : years <= 3 ? 'good' : 'mid', net <= 0 ? `เงินสด ${bigMoney(z.cash)} มากกว่าหนี้ระยะยาว ${bigMoney(z.debt)}` : `หนี้ระยะยาว ${bigMoney(z.debt)} เงินสด ${bigMoney(z.cash)} ${years === null ? 'และปีล่าสุดไม่มีเงินสดเหลือพอจ่ายคืน' : `ใช้เงินสดที่เหลือต่อปีจ่ายราว ${years.toFixed(1)} ปี`}`, ser((r) => r.debt, 'money'));
  }

  // 5 dilution
  let sh = ser((r) => r.shares, 'count');
  let listed = null; // going public converts older shares: a one-off jump, not yearly dilution
  if (sh.length > 2 && sh[1].v > sh[0].v * 1.5) { listed = sh[1].year; sh = sh.slice(1); }
  if (sh.length < 2) put('shares', 'ส่วนของเราเล็กลงไหม', 'none', 'ไม่มีจำนวนหุ้นย้อนหลังพอ');
  else {
    const g = cagr(sh[0].v, sh[sh.length - 1].v, sh[sh.length - 1].year - sh[0].year || sh.length - 1);
    const total = (sh[sh.length - 1].v / sh[0].v - 1) * 100;
    put('shares', 'ส่วนของเราเล็กลงไหม', g <= 1 ? 'good' : g <= 3 ? 'mid' : 'bad', Math.abs(total) < 1 ? 'จำนวนหุ้นแทบไม่เปลี่ยน' : total < 0 ? `จำนวนหุ้นลดลง ${Math.abs(total).toFixed(0)}% ส่วนของผู้ถือหุ้นเดิมใหญ่ขึ้น` : `จำนวนหุ้นเพิ่ม ${total.toFixed(0)}% ใน ${sh.length - 1} ปี (ปีละ ${g.toFixed(1)}%) หุ้นที่ถือจึงได้ส่วนแบ่งกำไรน้อยลง${listed ? ` · นับตั้งแต่ปี ${listed} หลังหุ้นกระโดดครั้งใหญ่ตอนเข้าตลาดหรือควบรวม` : ''}`, sh);
  }
  const count = (s) => out.filter((c) => c.status === s).length;
  const known = 5 - count('none');
  return { checks: out, good: count('good'), bad: count('bad'), known, status: known < 3 ? 'none' : count('bad') >= 2 ? 'bad' : count('bad') === 0 && count('good') >= 3 ? 'good' : 'mid', years: n, last: z ? z.end : null, cut };
}

// What growth does today's price need? Solved backwards: a 10% yearly return over 5 years, ending at an ordinary P/E.
export const WANT = 0.1;
const YEARS = 5;
const need = (mult, exit) => ((mult * (1 + WANT) ** YEARS) / exit) ** (1 / YEARS) - 1;

export function impliedGrowth({ pe, ps, annual, peakEarnings, recent = null }) {
  const y = sameBusiness(annual).years;
  const a = y[0];
  const z = y[y.length - 1];
  const n = y.length - 1;
  const sane = (v) => (v !== null && v <= 150 ? v : null); // growing from almost nothing says little
  const sales = n >= 2 ? sane(cagr(a.revenue, z.revenue, n)) : null;
  // per share, because buybacks and new shares change what one share earns
  const per = n >= 2 && a.shares > 0 && z.shares > 0 && z.shares < a.shares * 1.5;
  const profit = n >= 2 ? sane(per ? cagr(a.profit / a.shares, z.profit / z.shares, n) : cagr(a.profit, z.profit, n)) : null;
  if (pe > 0 && pe < 400) {
    const cases = [15, 20, 25].map((exit) => ({ exit, g: need(pe, exit) * 100 }));
    const past = profit !== null && a.profit / a.revenue > 0.03 ? profit : sales; // growth from almost nothing is meaningless
    return { kind: 'profit', g: cases[1].g, cases, past, pastOf: past === null ? null : past === sales && past !== profit ? 'ยอดขาย' : per ? 'กำไรต่อหุ้น' : 'กำไร', years: n, peak: Boolean(peakEarnings), status: soften(judge(cases[1].g, past, peakEarnings), recent) };
  }
  if (ps > 0) {
    const margin = 0.15;
    const cases = [0.1, 0.15, 0.25].map((m) => ({ margin: m, g: need(ps, m * 20) * 100 }));
    return { kind: 'sales', g: cases[1].g, margin, cases, past: sales, pastOf: sales === null ? null : 'ยอดขาย', years: n, peak: false, status: judge(cases[1].g, sales, false, true) };
  }
  return null;
}
// Five good years don't help if the latest quarter is already shrinking.
const soften = (s, recent) => (s === 'good' && recent !== null && recent < 0 ? 'mid' : s);
function judge(g, past, peak, loss = false) {
  if (past === null) return g > 20 ? 'bad' : 'none';
  if (g > 25 || g > past * 1.2 + 3) return 'bad';
  if (peak || loss) return 'mid';
  return g <= 5 || g < past * 0.7 ? 'good' : 'mid';
}
