// Which followed stocks deserve study now: the business passes AND the price does not need a miracle. Never "buy".
// Timing is not a condition: research/timing found no chart moment that reliably helped.
import { thDate } from './format';
import { FEARS } from './fears';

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

// Three steps of evidence. Not odds: a 10-point checklist was tested on 29,000 falls and did not sort winners from losers.
// state: ok | part | bad | wait
export function steps(t, r, next) {
  const f = FEARS[t];
  const after = Boolean(f && r.period && r.period > f.period);
  const one = r.newer && !(f && f.period > r.period) ? { s: 'part', text: `ตัวเลขผ่าน แต่ยังเป็นงบก่อนประกาศ ${thDate(r.newer, { year: false })}` } : { s: 'ok', text: 'ธุรกิจและราคาผ่านเกณฑ์' };
  const two = !f ? { s: 'wait', text: 'ยังไม่ได้ค้นว่าตลาดกลัวอะไร' } : { s: { real: 'bad', part: 'part', no: 'ok' }[f.verdict], text: `${f.head} ${{ real: 'และตัวเลขเริ่มเป็นจริง', part: 'ซึ่งจริงบางส่วน', no: 'แต่ตัวเลขยังไม่เป็น' }[f.verdict]}` };
  const three = after ? (r.moved >= 0 ? { s: 'ok', text: 'งบใหม่ออกแล้ว ตัวเลขยังดี ต้องอ่านเรื่องที่กลัวซ้ำ' } : { s: 'bad', text: 'งบใหม่ออกแล้ว แย่ลงมากกว่าดีขึ้น' }) : { s: 'wait', text: `รองบใหม่${next ? ` ${next}` : ''}` };
  return { list: [one, two, three], fear: f || null, test: f && !after ? f.test : null };
}

export function dropNow(top, price) {
  return top > 0 && price > 0 ? Math.max(0, (1 - price / top) * 100) : null;
}

const g0 = (v) => `${Math.abs(v).toFixed(0)}%`;
// items: home items carrying hold and ready
export function readyList(items) {
  const good = items.filter((i) => i.hold && i.hold.k === 'good' && i.ready);
  const real = (i) => FEARS[i.ticker] && FEARS[i.ticker].verdict === 'real' && !(i.ready.period > FEARS[i.ticker].period);
  const fine = good.filter((i) => i.ready.price === 'good');
  const pass = fine.filter((i) => !real(i)).map((i) => {
    const r = i.ready, drop = dropNow(r.top, i.price), w = drop === null ? null : whenOf(drop);
    const why = [];
    if (i.glance && i.glance.g !== null) why.push(`ยอดขายโต ${g0(i.glance.g)}`);
    if (r.pe) why.push(`P/E ${r.pe.toFixed(0)} เท่า${r.oneOff ? ' (ตัดกำไรพิเศษออกแล้ว)' : ''}`);
    const need = r.need ? (r.need.g <= 0 ? `กำไรลดปีละ ${g0(r.need.g)} ราคานี้ก็ยังคุ้ม` : `กำไรต้องโตปีละ ${g0(r.need.g)} ถึงจะคุ้ม`) + (r.need.past !== null ? ` ที่ผ่านมา${r.need.of}โตปีละ ${r.need.past < 0 ? '−' : ''}${g0(r.need.past)}` : '') : null;
    const risk = [];
    if (drop !== null && drop >= 20) risk.push(`ราคาลง ${g0(drop)} จากยอด หุ้นธุรกิจดีที่ลงขนาดนี้ ถือ 3 ปีแล้วขาดทุน ${w.lost}% ของครั้ง (ปกติ ${ANY.lost}%)`);
    if (r.worse.length) risk.push(`งบล่าสุดแย่ลงเรื่อง${r.worse.join(' และ')}`);
    if (r.warn.length) risk.push(r.warn.join(' · '));
    const st = steps(i.ticker, r, i.nextEarnings ? thDate(i.nextEarnings, { year: false }) : '');
    return { t: i.ticker, price: i.price, why: why.join(' · '), need, risk, steps: st.list, test: st.test, drop: drop ?? 0 };
  });
  pass.sort((a, b) => a.drop - b.drop || a.t.localeCompare(b.t)); // shallower falls first: they went wrong less often
  return { pass, feared: fine.filter(real).map((i) => ({ t: i.ticker, head: FEARS[i.ticker].head })), unsure: good.filter((i) => i.ready.price !== 'good').map((i) => i.ticker) };
}
