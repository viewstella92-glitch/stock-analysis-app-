// Support & resistance from real price history — the way chartists draw them, no valuation guesswork:
//  1. Swing lows / swing highs: a bar whose low (high) is the lowest (highest) of the 5 bars on each side.
//  2. Levels within ~0.6 ATR of each other are one zone (prices rarely bounce at the exact same cent).
//  3. A zone is stronger the more times price turned there, if old resistance became support (polarity flip),
//     if it was tested recently, and if the 50/200-day moving average sits on it.
//  4. Buy zone = the nearest support below the price that was tested at least twice.
//     If price has broken below every support of the last 2 years, there is no buy zone (no floor to lean on).

import { planFrom } from './swing';

const PIVOT_K = 5;
const DAY = 86400000;

function sma(values, n) {
  if (values.length < n) return null;
  let s = 0;
  for (let i = values.length - n; i < values.length; i++) s += values[i];
  return s / n;
}

function atr(bars, n = 14) {
  if (bars.length < n + 1) return null;
  let sum = 0;
  for (let i = bars.length - n; i < bars.length; i++) {
    const b = bars[i];
    const pc = bars[i - 1].close;
    sum += Math.max(b.high - b.low, Math.abs(b.high - pc), Math.abs(b.low - pc));
  }
  return sum / n;
}

export function pivots(bars, k = PIVOT_K) {
  const out = [];
  for (let i = k; i < bars.length - k; i++) {
    let isLow = true;
    let isHigh = true;
    for (let j = i - k; j <= i + k; j++) {
      if (j === i) continue;
      if (bars[j].low < bars[i].low) isLow = false;
      if (bars[j].high > bars[i].high) isHigh = false;
      if (!isLow && !isHigh) break;
    }
    if (isLow) out.push({ price: bars[i].low, date: bars[i].date, kind: 'low', volume: bars[i].volume });
    if (isHigh) out.push({ price: bars[i].high, date: bars[i].date, kind: 'high', volume: bars[i].volume });
  }
  return out;
}

// tolPct: how close (as a fraction of price) two turning points must be to count as the same level.
function cluster(points, tolPct) {
  const sorted = [...points].sort((a, b) => a.price - b.price);
  const groups = [];
  for (const p of sorted) {
    const g = groups[groups.length - 1];
    if (g && Math.abs(p.price - g.mean) <= tolPct * g.mean) {
      g.members.push(p);
      g.mean = g.members.reduce((s, m) => s + m.price, 0) / g.members.length;
    } else groups.push({ mean: p.price, members: [p] });
  }
  return groups;
}

function r2(v) {
  if (v === null || v === undefined || !isFinite(v)) return null;
  if (v >= 100) return Math.round(v * 10) / 10;
  return Math.round(v * 100) / 100;
}

const TH_M = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const thMonthYear = (iso) => `${TH_M[Number(iso.slice(5, 7)) - 1]} ${String(Number(iso.slice(0, 4)) + 543).slice(2)}`;

function strengthLabel(score) {
  if (score >= 5) return 'แข็งแรงมาก';
  if (score >= 3.5) return 'แข็งแรง';
  if (score >= 2) return 'ปานกลาง';
  return 'อ่อน';
}

// bars: ascending daily OHLCV. price: latest price (live quote).
export function computeLevels(bars, price, source = null) {
  if (!bars || bars.length < 60 || !price) return null;
  const closes = bars.map((b) => b.close);
  const a = atr(bars) || price * 0.02;
  const ma50 = sma(closes, 50);
  const ma200 = sma(closes, 200);
  const ma200Before = closes.length >= 220 ? sma(closes.slice(0, -20), 200) : null;

  // Trend (classic rule of thumb): price and MA50 above a rising MA200 = uptrend; below a falling one = downtrend.
  // Supports inside a downtrend break far more often, so the app says so instead of celebrating.
  let trend = 'unknown';
  let trendWhy = 'ข้อมูลไม่ถึง 200 วัน';
  if (ma50 && ma200) {
    const rising = ma200Before ? ma200 > ma200Before : null;
    if (price > ma200 && ma50 > ma200 && rising !== false) {
      trend = 'up';
      trendWhy = 'ราคาและเส้น 50 วันอยู่เหนือเส้น 200 วันที่กำลังชี้ขึ้น';
    } else if (price < ma200 && ma50 < ma200 && rising !== true) {
      trend = 'down';
      trendWhy = 'ราคาและเส้น 50 วันอยู่ใต้เส้น 200 วันที่กำลังชี้ลง';
    } else {
      trend = 'sideways';
      trendWhy = price >= ma200 ? 'ราคาอยู่เหนือเส้น 200 วัน แต่สัญญาณยังไม่ชัด' : 'ราคาอยู่ใต้เส้น 200 วัน แต่สัญญาณยังไม่ชัด';
    }
  }
  // Typical daily range in % over the whole 2 years (a crash-week ATR would merge unrelated levels).
  let trSum = 0;
  for (let i = 1; i < bars.length; i++) {
    const b = bars[i];
    const pc = bars[i - 1].close;
    trSum += Math.max(b.high - b.low, Math.abs(b.high - pc), Math.abs(b.low - pc)) / pc;
  }
  const avgTrPct = trSum / (bars.length - 1);
  const tolPct = Math.min(0.04, Math.max(0.012, 0.5 * avgTrPct));
  const tol = tolPct * price;
  const lastDate = bars[bars.length - 1].date;
  const lastMs = new Date(lastDate).getTime();

  const groups = cluster(pivots(bars), tolPct).map((g) => {
    const prices = g.members.map((m) => m.price);
    const lows = g.members.filter((m) => m.kind === 'low');
    const highs = g.members.filter((m) => m.kind === 'high');
    const dates = g.members.map((m) => m.date).sort();
    const last = dates[dates.length - 1];
    const level = g.mean;
    const flip = lows.length > 0 && highs.length > 0;
    const recent = lastMs - new Date(last).getTime() <= 120 * DAY;
    const near = (v) => v && Math.abs(v - level) <= tolPct * level;
    const nearMA = [near(ma50) ? 'เส้นเฉลี่ย 50 วัน' : null, near(ma200) ? 'เส้นเฉลี่ย 200 วัน' : null].filter(Boolean);
    const score = g.members.length + (flip ? 1 : 0) + (recent ? 0.5 : 0) + nearMA.length;
    return {
      level: r2(level),
      low: r2(Math.min(...prices)),
      high: r2(Math.max(...prices)),
      touches: g.members.length,
      bounces: lows.length,
      rejections: highs.length,
      flip,
      dates,
      lastTouch: last,
      confluence: nearMA,
      score: Math.round(score * 10) / 10,
      strength: strengthLabel(score),
    };
  });

  // A level counts as support while price is above it (or sitting on it).
  const supports = groups.filter((g) => g.level <= price + tol * 0.5).sort((x, y) => y.level - x.level);
  const resistances = groups.filter((g) => g.level > price + tol * 0.5).sort((x, y) => x.level - y.level);
  const low2y = Math.min(...bars.map((b) => b.low));
  const freefall = supports.length === 0 || price < low2y * 1.0001;

  // Prefer a proven floor (score ≥ 3: e.g. 3 touches, or 2 touches + old resistance) within 35% below;
  // otherwise the nearest level that was tested at least twice.
  const inReach = supports.filter((s) => s.level >= price * 0.65);
  const pick = inReach.find((s) => s.score >= 3) || inReach.find((s) => s.touches >= 2) || null;
  let zone = null;
  let next = null;
  const padFor = (lvl) => Math.min(0.3 * a, lvl * tolPct * 0.5);
  if (pick && !freefall) {
    // Zone = where buyers stepped in before: the cluster's own range, padded a little, never wider than ~6%.
    const pad = padFor(pick.level);
    let low = Math.min(pick.low, pick.level - pad);
    let high = Math.max(pick.high, pick.level + pad);
    if ((high - low) / pick.level > 0.06) {
      low = pick.level * 0.97;
      high = pick.level * 1.03;
    }
    zone = { low: r2(low), high: r2(high), level: pick.level };
    // the next floor below: prefer one tested at least twice
    const below = supports.filter((s) => s.high < low);
    next = below.find((s) => s.touches >= 2) || below[0] || null;
  }

  const describe = (s) => {
    const parts = [`แตะ ${s.touches} ครั้ง (${[...new Set(s.dates.map(thMonthYear))].slice(-4).join(', ')})`];
    if (s.flip) parts.push('เคยเป็นแนวต้านมาก่อน');
    if (s.confluence.length) parts.push(`ตรงกับ${s.confluence.join(' และ ')}`);
    return parts.join(' · ');
  };

  const stop = zone ? r2(next ? next.low - padFor(next.level) - 0.25 * a : zone.low - 1.5 * a) : null;
  const target = resistances[0] ? resistances[0].level : r2(Math.max(...bars.map((b) => b.high)));

  return {
    asOf: lastDate,
    source,
    atr: r2(a),
    ma50: r2(ma50),
    ma200: r2(ma200),
    low2y: r2(low2y),
    high2y: r2(Math.max(...bars.map((b) => b.high))),
    freefall,
    trend,
    trendWhy,
    zone: zone ? { ...zone, strength: pick.strength, touches: pick.touches, note: `แนวรับ $${pick.level} · ${describe(pick)}` } : null,
    next: next ? { low: r2(Math.min(next.low, next.level - padFor(next.level))), high: r2(Math.min(zone.low, Math.max(next.high, next.level + padFor(next.level)))), level: next.level, strength: next.strength, note: `แนวรับถัดไป $${next.level} · ${describe(next)}` } : null,
    stop,
    target,
    swing: planFrom({ price, zone, supports, resistances, high2y: r2(Math.max(...bars.map((b) => b.high))) }),
    supports: supports.slice(0, 5).map((s) => ({ ...s, why: describe(s) })),
    resistances: resistances.slice(0, 3).map((s) => ({ ...s, why: describe(s) })),
  };
}
