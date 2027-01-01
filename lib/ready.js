// Which followed stocks deserve study now: the business passes AND the price does not need a miracle. Never "buy".
// Timing is not a condition: research/timing found no chart moment that reliably helped.
import { thDate } from './format';

// 349 good US businesses, every month 2013-2023, held three years. med = middle result, lost = share that lost money.
export const WHEN = [
  { max: 5, name: 'ใกล้จุดสูงสุด', med: 36, lost: 21 },
  { max: 20, name: 'ร่วง 5–20%', med: 35, lost: 22 },
  { max: 40, name: 'ร่วง 20–40%', med: 25, lost: 29 },
  { max: 101, name: 'ร่วงเกิน 40%', med: 18, lost: 39 },
];
export const ANY = { med: 33, lost: 24 };
export const REBOUND = { med: 14, lost: 40 };
export const whenOf = (drop) => WHEN.find((w) => drop < w.max) || WHEN[3];

// Saved with each analysis.
export function readyFacts({ priceStatus, implied, pe, history, signs, review }) {
  const closes = (history || []).map((b) => b.close);
  return {
    price: priceStatus,
    need: implied && implied.kind === 'profit' ? { g: implied.g, past: implied.past, of: implied.pastOf } : null,
    pe: pe > 0 ? pe : null,
    top: closes.length >= 200 ? Math.max(...closes) : null,
    warn: signs.signs.filter((s) => s.state === 'warn' || s.state === 'bad').map((s) => s.title),
    worse: review ? review.rows.filter((r) => r.st === 'down' && r.key !== 'expect').map((r) => r.title) : [],
  };
}

export function dropNow(top, price) {
  return top > 0 && price > 0 ? Math.max(0, (1 - price / top) * 100) : null;
}

const g0 = (v) => `${Math.abs(v).toFixed(0)}%`;
// items: home items carrying hold and ready
export function readyList(items) {
  const good = items.filter((i) => i.hold && i.hold.k === 'good' && i.ready);
  const pass = good.filter((i) => i.ready.price === 'good').map((i) => {
    const r = i.ready, drop = dropNow(r.top, i.price), w = drop === null ? null : whenOf(drop);
    const why = [];
    if (i.glance && i.glance.g !== null) why.push(`ยอดขายโต ${g0(i.glance.g)}`);
    if (r.pe) why.push(`P/E ${r.pe.toFixed(0)} เท่า`);
    const need = r.need ? (r.need.g <= 0 ? `กำไรลดปีละ ${g0(r.need.g)} ราคานี้ก็ยังคุ้ม` : `กำไรต้องโตปีละ ${g0(r.need.g)} ถึงจะคุ้ม`) + (r.need.past !== null ? ` ที่ผ่านมา${r.need.of}โตปีละ ${r.need.past < 0 ? '−' : ''}${g0(r.need.past)}` : '') : null;
    const risk = [];
    if (drop !== null && drop >= 20) risk.push(`ราคาลง ${g0(drop)} จากยอด หุ้นธุรกิจดีที่ลงขนาดนี้ ถือ 3 ปีแล้วขาดทุน ${w.lost}% ของครั้ง (ปกติ ${ANY.lost}%)`);
    if (r.worse.length) risk.push(`งบล่าสุดแย่ลงเรื่อง${r.worse.join(' และ')}`);
    if (r.warn.length) risk.push(r.warn.join(' · '));
    const next = i.nextEarnings ? `งบ ${thDate(i.nextEarnings, { year: false })}` : 'งบรอบหน้า';
    return { t: i.ticker, price: i.price, why: why.join(' · '), need, risk, ask: drop !== null && drop >= 20 ? 'ตลาดกลัวอะไรอยู่ และเราคิดว่ากลัวเกินไปไหม' : 'อะไรจะทำให้บริษัทนี้โตต่อได้อีก 5 ปี', wait: `${next} ว่า${r.worse.length ? `${r.worse[0]}ดีขึ้นไหม` : 'ธุรกิจยังเข้าเกณฑ์อยู่ไหม'}`, drop: drop ?? 0 };
  });
  pass.sort((a, b) => a.drop - b.drop || a.t.localeCompare(b.t)); // shallower falls first: they went wrong less often
  return { pass, unsure: good.filter((i) => i.ready.price !== 'good').map((i) => i.ticker) };
}
