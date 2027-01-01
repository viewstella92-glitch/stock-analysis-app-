// Is a falling stock really turning up? Checked in the order chartists do, each step a fixed rule:
//  1 stopped making new lows → 2 built a base (double bottom / inverse head & shoulders / higher low)
//  → 3 closed above the neckline → 4 on above-normal volume → 5 stayed above it.
// Patterns use only bars up to day t, and a turning point counts only 5 days later, when it's actually visible.
import { pivots } from './support';

export const LAG = 5; // bars needed on the right before a swing point is known
const r2 = (v) => (v == null || !isFinite(v) ? null : v >= 100 ? Math.round(v * 10) / 10 : Math.round(v * 100) / 100);

export function swings(bars) {
  const at = new Map(bars.map((b, i) => [b.date, i]));
  return pivots(bars).map((p) => ({ kind: p.kind, price: p.price, date: p.date, i: at.get(p.date) }));
}

export function volumeRatio(bars, i) {
  const w = bars.slice(Math.max(0, i - 20), i);
  const avg = w.reduce((s, b) => s + b.volume, 0) / (w.length || 1);
  return avg > 0 ? bars[i].volume / avg : null;
}

// Follows a base from its last low: waiting, broken out, target reached, or failed.
function follow(bars, t, { first, lastLow, edge, guard, neck }) {
  const depth = (neck - edge) / edge;
  if (depth < 0.07) return null;
  let before = 0;
  for (let j = Math.max(0, first.i - 40); j < first.i; j++) before = Math.max(before, bars[j].high);
  if (before < edge * 1.12) return null; // there must have been a fall to reverse
  const target = neck + (neck - edge);
  let b = null;
  let hit = null;
  for (let j = first.i; j <= t; j++) {
    const c = bars[j].close;
    if (b === null) {
      if (c < guard * 0.985) return null;
      if (j > lastLow.i && c > neck) b = j;
    } else if (hit === null) {
      if (c < edge) return t - j > 15 ? null : { state: 'failed', breakout: b, target }; // old failures no longer matter
      if (bars[j].high >= target) hit = j;
    }
  }
  if (b === null) return t - lastLow.i > 45 || bars[t].close < guard ? null : { state: 'forming', breakout: null, target };
  if (t - b > 40) return null;
  if (hit !== null) return { state: 'done', breakout: b, target };
  return { state: bars[t].close < neck * 0.98 ? 'failed' : 'confirmed', breakout: b, target };
}

// All bullish bases visible on day t.
export function findBases(bars, piv, t = bars.length - 1) {
  const lows = piv.filter((p) => p.kind === 'low' && p.i + LAG <= t && t - p.i <= 200);
  const peak = (a, b) => { let m = 0; for (let j = a + 1; j < b; j++) m = Math.max(m, bars[j].high); return m; };
  const out = [];
  const add = (type, pts, edge, guard, neck) => {
    const f = follow(bars, t, { first: pts[0], lastLow: pts[pts.length - 1], edge, guard, neck });
    if (f) out.push({ type, points: pts.map(({ i, price, date }) => ({ i, price, date })), edge, neck, ...f });
  };
  const recent = lows.slice(-7);
  for (let y = recent.length - 1; y > 0; y--) {
    const q = recent[y];
    if (t - q.i > 85) break;
    for (let x = y - 1; x >= 0; x--) {
      const p = recent[x];
      const gap = q.i - p.i;
      if (gap >= 10 && gap <= 90 && Math.abs(q.price - p.price) / p.price <= 0.03) {
        const edge = Math.min(p.price, q.price);
        add('double', [p, q], edge, edge, peak(p.i, q.i));
      }
      for (let w = x - 1; w >= 0; w--) {
        const s = recent[w]; // left shoulder s, head p, right shoulder q
        if (p.i - s.i < 7 || gap < 7 || p.i - s.i > 60 || gap > 60) continue;
        if (p.price > s.price * 0.97 || p.price > q.price * 0.97 || Math.abs(s.price - q.price) / s.price > 0.06) continue;
        add('ihs', [s, p, q], p.price, p.price, Math.max(peak(s.i, p.i), peak(p.i, q.i)));
      }
    }
  }
  return out;
}

const RANK = { confirmed: 4, forming: 3, failed: 2, done: 1 };
export function bestBase(list) {
  return [...list].sort((a, b) => RANK[b.state] - RANK[a.state] || b.points[b.points.length - 1].i - a.points[a.points.length - 1].i || (b.type === 'ihs') - (a.type === 'ihs'))[0] || null;
}

// The same search upside down (1/price) finds double tops and head & shoulders tops.
export function findTops(bars) {
  const inv = bars.map((b) => ({ date: b.date, open: 1 / b.open, high: 1 / b.low, low: 1 / b.high, close: 1 / b.close, volume: b.volume }));
  return findBases(inv, swings(inv)).map((p) => ({ ...p, points: p.points.map((x) => ({ ...x, price: 1 / x.price })), edge: 1 / p.edge, neck: 1 / p.neck, target: 1 / p.target }));
}

export const PATTERN_NAME = { double: 'Double Bottom', ihs: 'Inverse Head & Shoulders' };

// The five-step answer shown in the app.
export function readReversal(bars, { trend = 'unknown', ma50 = null } = {}) {
  if (!bars || bars.length < 80) return null;
  const t = bars.length - 1;
  const last = bars[t];
  const piv = swings(bars);
  const base = bestBase(findBases(bars, piv));
  const live = base && (base.state === 'forming' || base.state === 'confirmed') ? base : null;

  let lowAt = Math.max(0, t - 60);
  for (let j = lowAt; j <= t; j++) if (bars[j].low <= bars[lowAt].low) lowAt = j;
  const since = t - lowAt;
  const L = piv.filter((p) => p.kind === 'low').slice(-2);
  const H = piv.filter((p) => p.kind === 'high').slice(-1)[0];
  const higherLow = L.length === 2 && L[1].price > L[0].price && last.close > L[1].price;

  // Without a named pattern the hurdle is the last swing high.
  const level = live ? live.neck : H ? H.price : null;
  let b = live ? live.breakout : null;
  if (!live && H) for (let j = H.i + 1; j <= t; j++) if (bars[j].close > level) { b = j; break; }
  const over = b !== null && last.close >= level * 0.98;
  const vol = b !== null ? volumeRatio(bars, b) : null;
  const daysOver = over ? t - b : 0;
  const held = over && daysOver >= 3 && bars.slice(b, t + 1).every((x) => x.close >= level * 0.98);

  const $ = (v) => `$${r2(v)}`;
  const steps = [
    { ok: since >= 10, label: 'หยุดทำจุดต่ำใหม่', note: since >= 10 ? `ไม่ทำจุดต่ำใหม่มา ${since} วันทำการ` : since === 0 ? 'เพิ่งทำจุดต่ำใหม่วันล่าสุด' : `เพิ่งทำจุดต่ำใหม่เมื่อ ${since} วันทำการก่อน` },
    { ok: Boolean(live || higherLow), label: 'ตั้งฐานได้', note: live ? `${PATTERN_NAME[live.type]} ก้นแถว ${$(live.edge)}` : higherLow ? `จุดต่ำยกจาก ${$(L[0].price)} เป็น ${$(L[1].price)}` : 'ยังไม่เห็นก้นคู่หรือจุดต่ำที่ยกขึ้น' },
    { ok: over, label: live ? 'ปิดเหนือเส้นคอ' : 'ปิดเหนือยอดล่าสุด', note: level == null ? 'ยังไม่มีระดับให้เทียบ' : over ? `ผ่าน ${$(level)} แล้วเมื่อ ${daysOver === 0 ? 'วันล่าสุด' : `${daysOver} วันทำการก่อน`}` : `ต้องปิดเหนือ ${$(level)} (อีก ${(Math.max(0, level / last.close - 1) * 100).toFixed(1)}%)` },
    { ok: over && vol != null && vol >= 1.3, label: 'วอลุ่มหนุนวันทะลุ', note: over && vol != null ? `${vol.toFixed(1)} เท่าของปกติ (ควร 1.3 เท่าขึ้นไป)` : 'รอดูวันที่ทะลุ' },
    { ok: held && last.close >= level && ma50 != null && last.close > ma50, label: 'ยืนได้ ไม่หลุดกลับ', note: over && last.close < level ? `ตอนนี้ ${$(last.close)} ย่อกลับมาใต้ ${$(level)} เล็กน้อย ต้องกลับไปยืนเหนือให้ได้` : !over ? 'รอหลังทะลุ 3 วันทำการ' : !held ? `ผ่านมา ${daysOver} จาก 3 วันทำการ` : ma50 != null && last.close > ma50 ? 'ยืนเกิน 3 วัน และอยู่เหนือเส้น 50 วัน' : `ยืนได้ แต่ยังใต้เส้น 50 วัน ${ma50 ? $(ma50) : ''}` },
  ];
  const passed = steps.filter((s) => s.ok).length;

  let key;
  let label;
  if (base && base.state === 'failed') { key = 'failed'; label = 'ทะลุหลอก ยังไม่กลับตัว'; }
  else if (trend === 'up' && !live) { key = 'up'; label = 'เป็นขาขึ้นอยู่แล้ว ไม่ต้องรอกลับตัว'; }
  else if (steps[2].ok && steps[1].ok && steps[4].ok && steps[3].ok) { key = 'confirmed'; label = 'กลับตัวครบ 5 ขั้น'; }
  else if (steps[2].ok && steps[1].ok) { key = 'breakout'; label = last.close < level ? 'เคยทะลุแล้ว แต่ย่อกลับมาใต้เส้น' : steps[3].ok ? 'ทะลุแล้ว รอดูว่ายืนได้ไหม' : 'ทะลุแล้ว แต่ยังไม่ครบทุกขั้น'; }
  else if (steps[0].ok && steps[1].ok) { key = 'base'; label = 'กำลังตั้งฐาน ยังไม่ยืนยัน'; }
  else if (steps[0].ok) { key = 'pause'; label = 'หยุดลงแล้ว แต่ยังไม่ตั้งฐาน'; }
  else { key = 'falling'; label = 'ยังไม่กลับตัว'; }

  const pattern = base ? {
    id: `${base.type}:${base.points.map((p) => p.date).join(':')}`,
    type: base.type, name: PATTERN_NAME[base.type], state: base.state,
    points: base.points.map((p) => ({ date: p.date, price: r2(p.price) })),
    neck: r2(base.neck), stop: r2(base.edge), target: r2(base.target),
    breakout: base.breakout !== null ? bars[base.breakout].date : null,
    age: base.breakout !== null ? t - base.breakout : null,
    volume: base.breakout !== null ? Math.round(volumeRatio(bars, base.breakout) * 10) / 10 : null,
    away: base.state === 'forming' ? Math.round((base.neck / last.close - 1) * 1000) / 10 : null,
  } : null;
  return { key, label, passed, steps, pattern, asOf: last.date };
}
