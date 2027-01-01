// "If I hold five years": not a forecast. It asks what happened to companies like this one, and what today's price would then return.
import { sameBusiness } from './business';

// research/finder/grow.py: US companies with sales of $1B+ and real profits, 2012-2025. Yearly profit growth over the next five years:
// the worst quarter, the middle, the best quarter — by how fast sales had grown in the three years before.
export const NEXT5 = [
  { max: 0, name: 'ยอดขายหดตัว', g: [-14, 2, 12] },
  { max: 5, name: 'ยอดขายโตปีละ 0–5%', g: [-8, 4, 11] },
  { max: 10, name: 'ยอดขายโตปีละ 5–10%', g: [-6, 5, 13] },
  { max: 20, name: 'ยอดขายโตปีละ 10–20%', g: [-7, 7, 16] },
  { max: Infinity, name: 'ยอดขายโตเกินปีละ 20%', g: [-19, 5, 19] },
];
// Same study: the middle P/E five years later, by today's P/E. High ones tend to come down.
const LATER = [[12, 15], [18, 18], [25, 22], [40, 27], [Infinity, 34]];

export function future({ pe, annual, peak = false }) {
  const y = sameBusiness(annual).years;
  const z = y[y.length - 1];
  const a = y.length >= 4 ? y[y.length - 4] : null;
  if (!(pe > 0) || pe > 200) return { none: 'ยังไม่มี P/E ให้ใช้ เพราะบริษัทขาดทุน กำไรน้อยมากเทียบกับราคา หรือดึงข้อมูลไม่ได้' };
  if (!a || !(a.revenue > 0) || !(z.profit > z.revenue * 0.03)) return { none: 'งบย้อนหลังไม่ถึง 4 ปี หรือกำไรยังบางเกินไป ตัวเลขที่ได้จะเชื่อไม่ได้' };
  const past = ((z.revenue / a.revenue) ** (1 / 3) - 1) * 100;
  const group = NEXT5.find((b) => past <= b.max);
  const exit = Math.min(pe, LATER.find(([m]) => pe <= m)[1]); // never count on a richer price
  const cases = group.g.map((g, i) => {
    const x = (1 + g / 100) ** 5 * (exit / pe);
    return { key: ['slow', 'mid', 'fast'][i], name: ['แย่', 'กลางๆ', 'ดี'][i], g, to: Math.round(100 * x), yearly: (x ** 0.2 - 1) * 100 };
  });
  return { pe, exit, past, group: group.name, cases, peak };
}
