// Chart reading from daily bars — every signal is a fixed, checkable rule (no AI, no guessing):
// trend, swing structure, RSI(14), MACD(12,26,9), volume, double bottom/top, divergence, breakout, last candle.
// It also checks how each signal actually worked on *this* stock over the last 2 years.
import { pivots } from './support';

const HORIZON = 20; // trading days (~1 month) used for the track record

const r2 = (v) => (v == null || !isFinite(v) ? null : v >= 100 ? Math.round(v * 10) / 10 : Math.round(v * 100) / 100);
const usd = (v) => `$${r2(v)}`;

export function emaSeries(vals, n) {
  const out = new Array(vals.length).fill(null);
  if (vals.length < n) return out;
  let e = vals.slice(0, n).reduce((s, v) => s + v, 0) / n;
  out[n - 1] = e;
  const k = 2 / (n + 1);
  for (let i = n; i < vals.length; i++) out[i] = e = vals[i] * k + e * (1 - k);
  return out;
}

export function smaSeries(vals, n) {
  const out = new Array(vals.length).fill(null);
  let s = 0;
  for (let i = 0; i < vals.length; i++) {
    s += vals[i];
    if (i >= n) s -= vals[i - n];
    if (i >= n - 1) out[i] = s / n;
  }
  return out;
}

// Wilder's RSI
export function rsiSeries(closes, n = 14) {
  const out = new Array(closes.length).fill(null);
  if (closes.length <= n) return out;
  let g = 0;
  let l = 0;
  for (let i = 1; i <= n; i++) {
    const d = closes[i] - closes[i - 1];
    if (d > 0) g += d;
    else l -= d;
  }
  g /= n;
  l /= n;
  const val = () => (l === 0 ? (g === 0 ? 50 : 100) : 100 - 100 / (1 + g / l));
  out[n] = val();
  for (let i = n + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    g = (g * (n - 1) + Math.max(d, 0)) / n;
    l = (l * (n - 1) + Math.max(-d, 0)) / n;
    out[i] = val();
  }
  return out;
}

export function macdSeries(closes) {
  const fast = emaSeries(closes, 12);
  const slow = emaSeries(closes, 26);
  const line = closes.map((_, i) => (slow[i] == null ? null : fast[i] - slow[i]));
  const start = line.findIndex((v) => v != null);
  const signal = new Array(closes.length).fill(null);
  if (start >= 0) emaSeries(line.slice(start), 9).forEach((v, i) => { signal[start + i] = v; });
  return { line, signal };
}

// What happened ~1 month after the same signal appeared before on this stock, versus any random day.
function trackRecord(closes, hits) {
  const fwd = (i) => (closes[i + HORIZON] / closes[i] - 1) * 100;
  const usable = hits.filter((i) => i + HORIZON < closes.length);
  // signals inside the same month overlap: count each episode once
  const eps = [];
  for (const i of usable) if (!eps.length || i - eps[eps.length - 1] >= HORIZON) eps.push(i);
  const all = [];
  for (let i = 0; i + HORIZON < closes.length; i++) all.push(fwd(i));
  if (!eps.length || !all.length) return null;
  const moves = eps.map(fwd);
  return {
    n: eps.length,
    up: moves.filter((m) => m > 0).length,
    avg: Math.round((moves.reduce((s, m) => s + m, 0) / moves.length) * 10) / 10,
    baseUpPct: Math.round((all.filter((m) => m > 0).length / all.length) * 100),
  };
}

// Two turning points at about the same price with a clear move between them.
function doublePattern(bars, piv, kind) {
  const isLow = kind === 'low';
  const pts = piv.filter((p) => p.kind === kind).slice(-4);
  const lastClose = bars[bars.length - 1].close;
  for (let b = pts.length - 1; b > 0; b--) {
    for (let a = b - 1; a >= 0; a--) {
      const p = pts[a];
      const q = pts[b];
      const gap = q.i - p.i;
      if (bars.length - 1 - q.i > 45 || gap < 10 || gap > 90) continue;
      if (Math.abs(q.price - p.price) / p.price > 0.03) continue;
      const mid = bars.slice(p.i + 1, q.i);
      const neck = isLow ? Math.max(...mid.map((x) => x.high)) : Math.min(...mid.map((x) => x.low));
      const edge = isLow ? Math.min(p.price, q.price) : Math.max(p.price, q.price);
      const depth = Math.abs(neck - edge) / edge;
      if (depth < 0.07) continue;
      // nothing in between or afterwards may have broken the pattern
      const rest = bars.slice(p.i);
      if (isLow ? rest.some((x) => x.close < edge * 0.985) : rest.some((x) => x.close > edge * 1.015)) continue;
      if (isLow ? lastClose < edge : lastClose > edge) continue; // sitting beyond the turning point: not holding
      const done = bars.slice(q.i).some((x) => (isLow ? x.close > neck : x.close < neck));
      const still = isLow ? lastClose > neck : lastClose < neck;
      if (done && !still) continue; // broke out and came back: no longer a clean signal
      return { edge, neck, confirmed: done, dates: [p.date, q.date] };
    }
  }
  return null;
}

// bars: ascending daily OHLCV, finished days only. levels: result of computeLevels (optional).
export function analyzeChart(bars, levels = null) {
  if (!bars || bars.length < 60) return null;
  const n = bars.length;
  const last = bars[n - 1];
  const closes = bars.map((b) => b.close);
  const rsi = rsiSeries(closes);
  const { line, signal } = macdSeries(closes);
  const ma50 = smaSeries(closes, 50);
  const ma200 = smaSeries(closes, 200);
  const at = (date) => bars.findIndex((b) => b.date === date);
  const piv = pivots(bars).map((p) => ({ ...p, i: at(p.date) }));
  const signals = [];
  const add = (key, tone, weight, label, detail, record = null) => signals.push({ key, tone, weight, label, detail, record });

  // 1. Trend
  const trend = levels ? levels.trend : 'unknown';
  if (trend === 'up') add('trend', 'up', 2, 'แนวโน้มหลักเป็นขาขึ้น', levels.trendWhy);
  else if (trend === 'down') add('trend', 'down', 2, 'แนวโน้มหลักเป็นขาลง', levels.trendWhy);
  else add('trend', 'flat', 0, 'แนวโน้มหลักยังไม่ชัด', levels ? levels.trendWhy : 'ข้อมูลไม่พอ');

  // 2. Swing structure: higher highs + higher lows, or the opposite
  const H = piv.filter((p) => p.kind === 'high').slice(-2);
  const L = piv.filter((p) => p.kind === 'low').slice(-2);
  if (H.length === 2 && L.length === 2) {
    const hh = H[1].price > H[0].price;
    const hl = L[1].price > L[0].price;
    const broke = last.close < L[1].price;
    if (broke) add('structure', 'down', 1, 'หลุดจุดต่ำล่าสุด', `ปิดต่ำกว่าจุดต่ำของรอบก่อน ${usd(L[1].price)}`);
    else if (hh && hl) add('structure', 'up', 1, 'จุดสูงและจุดต่ำยกขึ้น', `จุดต่ำยกจาก ${usd(L[0].price)} เป็น ${usd(L[1].price)}`);
    else if (!hh && !hl) add('structure', 'down', 1, 'จุดสูงและจุดต่ำลดลง', `จุดสูงลดจาก ${usd(H[0].price)} เหลือ ${usd(H[1].price)}`);
    else add('structure', 'flat', 0, 'ราคาแกว่งไม่มีทิศ', hl ? 'จุดต่ำยกขึ้น แต่ยังทำจุดสูงใหม่ไม่ได้' : 'ทำจุดสูงใหม่ได้ แต่จุดต่ำยังลดลง');
  }

  // 3. RSI
  const rsiNow = rsi[n - 1];
  const crossDown = [];
  const crossUp = [];
  for (let i = 1; i < n; i++) {
    if (rsi[i - 1] == null) continue;
    if (rsi[i] < 30 && rsi[i - 1] >= 30) crossDown.push(i);
    if (rsi[i] > 70 && rsi[i - 1] <= 70) crossUp.push(i);
  }
  if (rsiNow < 30) add('rsi', 'up', 0.5, `RSI ${Math.round(rsiNow)} · ขายมากเกินไป`, 'อาจเด้งสั้นๆ ได้ แต่ในขาลง RSI ต่ำค้างได้นาน', trackRecord(closes, crossDown));
  else if (rsiNow > 70) add('rsi', 'down', 0.5, `RSI ${Math.round(rsiNow)} · ซื้อมากเกินไป`, 'วิ่งมาเร็ว เสี่ยงพักตัว ไม่ควรไล่ราคา', trackRecord(closes, crossUp));
  else add('rsi', 'flat', 0, `RSI ${Math.round(rsiNow)} · ปกติ`, 'ไม่ได้ซื้อหรือขายมากเกินไป (ช่วงปกติ 30–70)');

  // 4. MACD
  const ups = [];
  const downs = [];
  for (let i = 1; i < n; i++) {
    if (signal[i - 1] == null) continue;
    const was = line[i - 1] - signal[i - 1];
    const is = line[i] - signal[i];
    if (was <= 0 && is > 0) ups.push(i);
    if (was >= 0 && is < 0) downs.push(i);
  }
  if (signal[n - 1] != null) {
    const above = line[n - 1] > signal[n - 1];
    const arr = above ? ups : downs;
    const ago = arr.length ? n - 1 - arr[arr.length - 1] : null;
    const fresh = ago !== null && ago <= 10;
    add('macd', above ? 'up' : 'down', fresh ? 1 : 0.5,
      above ? (fresh ? 'MACD เพิ่งตัดขึ้น' : 'MACD ยังเป็นบวก') : fresh ? 'MACD เพิ่งตัดลง' : 'MACD ยังเป็นลบ',
      `${above ? 'แรงซื้อเริ่มนำ' : 'แรงขายยังนำ'}${ago !== null ? ` · ตัดเมื่อ ${ago === 0 ? 'วันล่าสุด' : `${ago} วันทำการก่อน`}` : ''}`,
      fresh ? trackRecord(closes, arr) : null);
  }

  // 5. Volume: are up days or down days busier?
  const win = bars.slice(-20);
  let vUp = 0;
  let vDown = 0;
  win.forEach((b, k) => {
    const prev = bars[n - 20 + k - 1];
    if (!prev) return;
    if (b.close > prev.close) vUp += b.volume;
    else if (b.close < prev.close) vDown += b.volume;
  });
  if (vUp + vDown > 0) {
    const share = Math.round((vUp / (vUp + vDown)) * 100);
    const tone = share >= 58 ? 'up' : share <= 42 ? 'down' : 'flat';
    add('volume', tone, tone === 'flat' ? 0 : 1, tone === 'up' ? 'วอลุ่มหนุนฝั่งซื้อ' : tone === 'down' ? 'วอลุ่มหนักฝั่งขาย' : 'วอลุ่มสมดุล', `20 วันล่าสุด ${share}% ของวอลุ่มอยู่ในวันที่ราคาขึ้น`);
  }

  // 6. Patterns
  const dbl = doublePattern(bars, piv, 'low');
  const top = doublePattern(bars, piv, 'high');
  if (dbl) add('double-bottom', 'up', dbl.confirmed ? 1.5 : 0.5, dbl.confirmed ? 'Double Bottom ยืนยันแล้ว' : 'อาจกำลังทำ Double Bottom', dbl.confirmed ? `ปิดเหนือเส้นคอ ${usd(dbl.neck)} แล้ว` : `ก้นสองครั้งแถว ${usd(dbl.edge)} · ยืนยันเมื่อปิดเหนือ ${usd(dbl.neck)}`);
  if (top) add('double-top', 'down', top.confirmed ? 1.5 : 0.5, top.confirmed ? 'Double Top ยืนยันแล้ว' : 'อาจกำลังทำ Double Top', top.confirmed ? `ปิดต่ำกว่าเส้นคอ ${usd(top.neck)} แล้ว` : `ยอดสองครั้งแถว ${usd(top.edge)} · ยืนยันเมื่อปิดต่ำกว่า ${usd(top.neck)}`);

  // 7. Divergence: price makes a new extreme but momentum doesn't
  if (L.length === 2 && n - 1 - L[1].i <= 25 && L[1].i - L[0].i <= 60 && L[1].price < L[0].price && rsi[L[0].i] != null && rsi[L[1].i] - rsi[L[0].i] >= 3 && last.close >= L[1].price)
    add('div-up', 'up', 1.5, 'แรงขายเริ่มอ่อน (Bullish Divergence)', `ราคาทำจุดต่ำใหม่ ${usd(L[1].price)} แต่ RSI ยกจาก ${Math.round(rsi[L[0].i])} เป็น ${Math.round(rsi[L[1].i])}`);
  if (H.length === 2 && n - 1 - H[1].i <= 25 && H[1].i - H[0].i <= 60 && H[1].price > H[0].price && rsi[H[0].i] != null && rsi[H[0].i] - rsi[H[1].i] >= 3 && last.close <= H[1].price)
    add('div-down', 'down', 1.5, 'แรงซื้อเริ่มอ่อน (Bearish Divergence)', `ราคาทำจุดสูงใหม่ ${usd(H[1].price)} แต่ RSI ลดจาก ${Math.round(rsi[H[0].i])} เหลือ ${Math.round(rsi[H[1].i])}`);

  // 8. 50/200-day cross within ~2 months
  for (let i = n - 1; i > Math.max(0, n - 41); i--) {
    if (ma200[i - 1] == null) break;
    const was = ma50[i - 1] - ma200[i - 1];
    const is = ma50[i] - ma200[i];
    if (was <= 0 && is > 0) { add('golden', 'up', 1, 'Golden Cross', `เส้น 50 วันตัดขึ้นเหนือเส้น 200 วัน เมื่อ ${n - 1 - i} วันทำการก่อน`); break; }
    if (was >= 0 && is < 0) { add('death', 'down', 1, 'Death Cross', `เส้น 50 วันตัดลงใต้เส้น 200 วัน เมื่อ ${n - 1 - i} วันทำการก่อน`); break; }
  }

  // 9. Last candle, only where it matters (at the buy zone)
  const prev = bars[n - 2];
  const zone = levels && levels.zone;
  const body = Math.abs(last.close - last.open);
  const range = last.high - last.low;
  if (zone && !last.openGuess && range > 0 && last.low <= zone.high * 1.01 && last.close >= zone.low) {
    const lower = Math.min(last.open, last.close) - last.low;
    const upper = last.high - Math.max(last.open, last.close);
    if (prev.close < prev.open && last.close > last.open && last.close >= prev.open && last.open <= prev.close) add('engulf', 'up', 1, 'แท่งกลืนกินขาขึ้นที่แนวรับ', 'แรงซื้อวันล่าสุดชนะแรงขายวันก่อนทั้งแท่ง');
    else if (lower >= 2 * body && lower >= range * 0.55 && upper <= range * 0.2) add('hammer', 'up', 1, 'แท่งค้อนที่แนวรับ', 'ลงไปแล้วถูกซื้อกลับขึ้นมาก่อนปิดตลาด');
  }

  const up = signals.filter((s) => s.tone === 'up').reduce((s, x) => s + x.weight, 0);
  const down = signals.filter((s) => s.tone === 'down').reduce((s, x) => s + x.weight, 0);
  const score = Math.round((up - down) * 10) / 10;
  const turning = signals.some((s) => ['div-up', 'double-bottom', 'engulf', 'hammer'].includes(s.key));
  const tiring = signals.some((s) => ['div-down', 'double-top'].includes(s.key));
  let bias = 'mixed';
  let label = 'กราฟยังไม่เลือกทาง';
  if (score >= 2.5) { bias = 'up'; label = tiring ? 'ขาขึ้น แต่เริ่มอ่อนแรง' : 'กราฟเอียงขาขึ้น'; }
  else if (score <= -2.5) { bias = 'down'; label = turning ? 'ขาลง แต่เริ่มมีสัญญาณกลับตัว' : 'กราฟเอียงขาลง'; }
  else if (trend === 'down' && turning) { bias = 'turning'; label = 'ยังขาลง แต่เริ่มมีสัญญาณกลับตัว'; }

  // What to wait for, in prices she can check
  const better = [];
  const worse = [];
  const m50 = ma50[n - 1];
  const res = levels && levels.resistances && levels.resistances[0];
  if (dbl && !dbl.confirmed) better.push(`ปิดเหนือ ${usd(dbl.neck)} (ยืนยัน Double Bottom)`);
  if (m50 && last.close < m50) better.push(`กลับขึ้นไปปิดเหนือเส้น 50 วัน ${usd(m50)}`);
  if (res) better.push(`ผ่านแนวต้าน ${usd(res.level)} พร้อมวอลุ่มมากกว่าปกติ`);
  if (zone) worse.push(`ปิดต่ำกว่าโซนแนวรับ ${usd(zone.low)}`);
  else if (L.length && last.close > L[L.length - 1].price) worse.push(`ปิดต่ำกว่าจุดต่ำล่าสุด ${usd(L[L.length - 1].price)}`);
  if (top && !top.confirmed) worse.push(`ปิดต่ำกว่า ${usd(top.neck)} (ยืนยัน Double Top)`);

  return { asOf: last.date, close: r2(last.close), bias, label, score, up, down, rsi: Math.round(rsiNow), signals, better: better.slice(0, 3), worse: worse.slice(0, 2), horizon: HORIZON };
}
