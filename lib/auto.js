// Automatic analysis — pure formulas on real data, no AI, recomputed whenever the data changes.
// Every number it produces can be traced to an input (shown in the app as "วิธีคิด").
import { businessSigns, holdAnswer } from './hold';
import { reviewQuarter } from './review';
import { readyFacts } from './ready';
import { businessHealth, impliedGrowth } from './business';
import { keepPlan, goingOn } from './swing';
import { decide } from './decision';
import { valueStock } from './valuation';

const DAY = 86400000;
// 7 = reversal steps + patterns; 6 = value range for fast growers + unconfirmed earnings dates + chart reading + 2-day verdict rule
export const AUTO_VERSION = 17;

function percentile(sorted, p) {
  if (!sorted.length) return null;
  const i = (sorted.length - 1) * p;
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
}

function r(v) {
  if (v === null || v === undefined || !isFinite(v)) return null;
  if (v >= 100) return Math.round(v);
  if (v >= 10) return Math.round(v * 10) / 10;
  return Math.round(v * 100) / 100;
}

const pctTxt = (v, d = 0) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(d)}%`;
const usd = (v) => `$${r(v)}`;
const bigUsd = (v) => {
  const a = Math.abs(v);
  const s = v < 0 ? '−' : '';
  if (a >= 1e9) return `${s}$${(a / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `${s}$${(a / 1e6).toFixed(1)}M`;
  return `${s}$${Math.round(a)}`;
};

function addMonths(ym, n) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

export function computeAuto(facts, prev = null) {
  const price = facts.quote && facts.quote.price;
  if (!price) return null;
  const m = facts.metrics || {};
  const s = facts.sec && !facts.sec.stale ? facts.sec : null;
  const eps = facts.epsTTM && facts.epsTTM.val;
  const peRecent = (m.peSeries || []).slice(0, 8).map((p) => p.v).sort((a, b) => a - b); // last ~2 years
  const growthRaw = facts.sec && !facts.sec.stale && facts.sec.netIncome && facts.sec.netIncome.yoy != null ? facts.sec.netIncome.yoy : m.epsGrowthTTM;

  // ---- 1. Fair value and zones (method depends on the kind of business — see lib/valuation.js) ----
  let method;
  let methodNote;
  let fair;
  const zones = {};
  const val = valueStock({ price, eps, epsSource: facts.epsTTM ? facts.epsTTM.source : '', m, growthRaw, industry: facts.profile && facts.profile.industry });
  const kind = val.kind;
  let multiple = null;
  const range = val.range || null;
  if (val.method) {
    fair = val.fair;
    zones.base = { low: r(val.base.low), high: r(val.base.high), note: val.base.note };
    zones.bull = val.bull ? { low: r(val.bull.low), high: r(val.bull.high), note: val.bull.note } : null;
    method = val.method;
    methodNote = val.methodNote;
    multiple = { ...val.multiple, now: r(val.multiple.now), fair: r(val.multiple.fair) };
  } else if (m.low52 && m.high52) {
    const lo = m.low52, hi = m.high52, range = hi - lo;
    fair = lo + range * 0.5;
    zones.base = { low: r(lo + range * 0.45), high: r(lo + range * 0.6), note: 'กลางช่วง 52 สัปดาห์' };
    zones.bull = { low: r(hi * 0.95), high: r(hi), note: 'ใกล้จุดสูงสุด 52 สัปดาห์' };
    method = 'range';
    methodNote = `${eps > 0 ? 'ประวัติราคาเทียบกำไร/ยอดขายของหุ้นนี้ไม่พอ' : 'บริษัทยังไม่มีกำไร และไม่มีประวัติ P/S ให้เทียบ'} จึงใช้ช่วงราคา 52 สัปดาห์ ${usd(lo)}–${usd(hi)} (ความแม่นต่ำกว่า)`;
  } else {
    return null;
  }

  // ---- 1c. Versus peers in the same industry (same multiple as the method above) ----
  let peers = null;
  const pc = facts.peers;
  if (pc && pc.list && pc.list.length) {
    const key = multiple ? multiple.key : 'pe';
    const vals = pc.list.map((p) => ({ symbol: p.symbol, v: p[key] })).filter((p) => p.v != null && p.v > 0 && p.v < 300);
    if (vals.length >= 3) {
      const sorted = vals.map((p) => p.v).sort((a, b) => a - b);
      const med = sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
      const self = multiple ? multiple.now : facts.pe ? facts.pe.val : null;
      const name = multiple ? multiple.name.replace(' (กำไรเฉลี่ย)', '') : 'P/E';
      // for the normalized cyclical method, compare plain P/E like the peers'
      const selfCmp = key === 'pe' && method === 'pe-normalized' && facts.pe ? facts.pe.val : self;
      if (selfCmp != null && selfCmp > 0) {
        const ratio = selfCmp / med;
        peers = {
          name,
          self: r(selfCmp),
          median: r(med),
          n: vals.length,
          list: vals.map((p) => ({ symbol: p.symbol, v: r(p.v) })),
          ratio: Math.round(ratio * 100) / 100,
          label: ratio <= 0.8 ? 'ถูกกว่ากลุ่ม' : ratio >= 1.25 ? 'แพงกว่ากลุ่ม' : 'ใกล้เคียงกลุ่ม',
          source: 'Finnhub (กลุ่มอุตสาหกรรมเดียวกัน)',
          note: kind && kind.kind === 'cyclical' ? 'หุ้นวัฏจักร: ช่วงกำไรพีค P/E จะดูต่ำกว่าความจริง อย่าเพิ่งตีความว่าถูก' : null,
        };
      }
    }
  }
  // + = cheaper than fair. With a range: 0 anywhere inside it, otherwise measured from the nearest end.
  const discount = range ? (price < range.low ? (range.low - price) / range.low : price > range.high ? (range.high - price) / range.high : 0) : (fair - price) / fair;
  const inRange = Boolean(range && discount === 0);
  const fairTxt = range ? `${usd(range.low)}–${usd(range.high)}` : usd(fair);

  // ---- 1b. Buy zone = real support from price history (not the valuation formula) ----
  // The valuation above only decides cheap/expensive and the Base/Bull targets.
  const lv = facts.levels || null;
  if (lv && lv.zone) {
    zones.accumulate = { low: lv.zone.low, high: lv.zone.high, note: lv.zone.note, source: 'support', strength: lv.zone.strength };
  } else {
    zones.accumulate = null;
  }
  zones.bear = lv && lv.next ? { low: lv.next.low, high: lv.next.high, note: lv.next.note, source: 'support' } : null;
  const zoneNote = !lv
    ? 'ยังดึงราคาย้อนหลังไม่ได้ จึงยังไม่มีโซนซื้อ (ไม่เดาจากสูตร)'
    : lv.freefall
      ? `ราคาหลุดแนวรับทุกระดับในรอบ 2 ปี (ต่ำสุด 2 ปี $${lv.low2y}) — ยังไม่มีพื้นให้อ้างอิง รอให้ราคาสร้างฐานใหม่ก่อน`
      : !lv.zone
        ? lv.supports.length
          ? `แนวรับใกล้สุด $${lv.supports[0].level} ถูกทดสอบแค่ ${lv.supports[0].touches} ครั้ง ยังไม่ยืนยัน · รอให้ราคาเด้งจากจุดเดิมอีกครั้ง`
          : 'ยังไม่มีแนวรับที่ถูกทดสอบซ้ำ 2 ครั้งขึ้นไปในระยะ 35% ใต้ราคา'
        : null;

  // ---- 2. Fundamentals checklist ----
  const revG = s && s.revenue && s.revenue.yoy !== null ? s.revenue.yoy : m.revenueGrowthTTM;
  const earnG = s && s.netIncome && s.netIncome.yoy !== null ? s.netIncome.yoy : m.epsGrowthTTM;
  // FCF sign rarely flips quarter to quarter, so an older SEC quarter is still a fair check
  const fcf = facts.sec && facts.sec.fcf ? facts.sec.fcf.val : null;
  const hist = (facts.earningsHistory || []).slice(0, 4).filter((e) => e.estimate !== null && e.estimate !== undefined);
  const beats = hist.filter((e) => e.actual >= e.estimate).length;
  const rec = facts.recommendation;

  const checks = [
    { key: 'rev', label: 'รายได้โต', ok: revG == null ? null : revG > 0, value: revG == null ? 'ไม่มีข้อมูล' : `${pctTxt(revG)} YoY` },
    { key: 'earn', label: 'กำไรโต', ok: earnG == null ? null : earnG > 0, value: earnG == null ? 'ไม่มีข้อมูล' : `${pctTxt(earnG)} YoY` },
    { key: 'fcf', label: 'กระแสเงินสดอิสระเป็นบวก', ok: fcf == null ? null : fcf > 0, value: fcf == null ? 'ไม่มีข้อมูล' : bigUsd(fcf) },
    { key: 'beat', label: 'งบชนะคาดการณ์', ok: hist.length ? beats >= Math.ceil(hist.length * 0.75) : null, value: hist.length ? `${beats}/${hist.length} ไตรมาสล่าสุด` : 'ไม่มีข้อมูล' },
    { key: 'analyst', label: 'นักวิเคราะห์ส่วนใหญ่แนะนำซื้อ', ok: rec ? (rec.buyPct >= 60 ? true : rec.buyPct < 40 ? false : null) : null, value: rec ? `ซื้อ ${rec.buyPct.toFixed(0)}% (${rec.total} คน)` : 'ไม่มีข้อมูล' },
  ];
  const known = checks.filter((c) => c.ok !== null).length;
  const passed = checks.filter((c) => c.ok === true).length;

  // ---- 3. Verdict ----
  let verdict, verdictLabel, verdictSub;
  // If the earnings-based value is wildly off the market price (e.g. a stock the market prices on future
  // growth, P/E far above 45x), the formula isn't meaningful for it — say so instead of a fake verdict.
  const valuationOff = !range && (fair / price < 0.35 || fair / price > 3);
  if (valuationOff) {
    zones.base = null;
    zones.bull = null;
  }
  // The verdict reads three things together: value (cheap or not), business (checklist), chart (support + trend).
  const acc = zones.accumulate;
  const trend = lv ? lv.trend : 'unknown';
  const chart = !lv ? 'nodata' : lv.freefall || (acc && price < acc.low) ? 'broken' : !acc ? 'nozone' : price <= acc.high ? 'in' : price <= acc.high * 1.05 ? 'near' : 'above';
  const cheap = !valuationOff && discount >= 0.15;
  const strong = passed >= 3;
  const weak = passed <= 1 && known >= 3;
  const declining = revG != null && earnG != null && revG < 0 && earnG < 0;
  const atSupport = chart === 'in' || chart === 'near';
  const spot = chart === 'in' ? 'อยู่ที่แนวรับ' : 'อยู่ใกล้แนวรับ';

  if (declining && discount > 0) {
    verdict = 'trap'; verdictLabel = 'ระวังกับดัก'; verdictSub = 'ราคาถูกเพราะธุรกิจกำลังแย่ลง (รายได้และกำไรลดทั้งคู่)';
  } else if (chart === 'broken') {
    verdict = 'wait'; verdictLabel = 'ราคาหลุดแนวรับ'; verdictSub = 'ราคาลงต่ำกว่าระดับที่เคยมีคนรับซื้อ หาสาเหตุก่อนว่าธุรกิจเปลี่ยนหรือเปล่า';
  } else if (cheap && weak) {
    verdict = 'trap'; verdictLabel = 'อาจเป็นกับดัก'; verdictSub = 'ราคาถูก แต่พื้นฐานอ่อน';
  } else if (cheap && strong && atSupport && trend !== 'down') {
    verdict = 'opportunity'; verdictLabel = 'ผ่านเงื่อนไข น่าศึกษาต่อ'; verdictSub = `ราคาต่ำกว่าสูตร งบดี และราคา${spot} ยังไม่ได้แปลว่าควรซื้อ ดูภาพรวมก่อนซื้อต่อ`;
  } else if (cheap && strong && trend === 'down') {
    verdict = 'watch'; verdictLabel = 'ตัวเลขผ่าน แต่ยังขาลง'; verdictSub = 'ราคาต่ำกว่าสูตรและงบดี แต่กราฟยังเป็นขาลง ตลาดกำลังกลัวอะไรบางอย่าง ควรหาให้เจอก่อน';
  } else if (cheap && strong) {
    verdict = 'watch'; verdictLabel = 'ตัวเลขผ่าน อยู่ห่างแนวรับ'; verdictSub = chart === 'nozone' ? 'ราคาต่ำกว่าสูตรและงบดี แต่ยังไม่มีแนวรับที่ยืนยันใต้ราคา' : 'ราคาต่ำกว่าสูตรและงบดี ราคาอยู่เหนือแนวรับพอสมควร';
  } else if (inRange) {
    verdict = 'unrated'; verdictLabel = 'มูลค่ายังไม่ชัด';
    verdictSub = `ราคาอยู่ในช่วงมูลค่า ${fairTxt} ซึ่งกว้างมาก ขึ้นกับว่ากำไรระดับนี้จะอยู่ต่อได้ไหม`;
  } else if (valuationOff) {
    verdict = 'unrated'; verdictLabel = 'ประเมินมูลค่าไม่ได้';
    verdictSub = method === 'pe-normalized' && fair < price
      ? `ราคาสูงกว่ามูลค่าจากกำไรเฉลี่ยทั้งรอบหลายเท่า ตลาดกำลังเชื่อว่ากำไรช่วงพีคจะอยู่นาน ถ้ารอบธุรกิจกลับขาลง ราคามีความเสี่ยงลงแรง · กราฟ: ${atSupport ? `ราคา${spot}` : chart === 'above' ? 'ราคายังห่างแนวรับ' : 'ยังไม่มีแนวรับที่ยืนยัน'}${trend === 'down' ? ' และยังเป็นขาลง' : ''}`
      : `ตลาดให้ราคาต่างจากกำไรปัจจุบันมาก สูตรมูลค่าใช้ไม่ได้ · ดูกราฟแทน: ${atSupport ? `ราคา${spot}` : chart === 'above' ? 'ราคายังห่างแนวรับ' : 'ยังไม่มีแนวรับที่ยืนยัน'}${trend === 'down' ? ' แต่ยังเป็นขาลง' : ''}`;
  } else if (discount <= -0.2) {
    verdict = 'expensive'; verdictLabel = 'แพงตามสูตร'; verdictSub = 'ราคาสูงกว่ามูลค่าตามสูตรเกิน 20%';
  } else {
    verdict = 'neutral'; verdictLabel = 'ราคากลางๆ'; verdictSub = atSupport ? `ไม่ได้ถูกเป็นพิเศษ แต่ราคา${spot}` : 'ไม่ถูกและไม่แพงตามสูตร';
  }
  // Very fast profit growth often means peak-of-cycle earnings: the market won't pay a normal P/E on them.
  const hotGrowth = earnG != null && earnG > 80;
  const levels = ['ต่ำ', 'ปานกลาง', 'ปานกลาง–สูง'];
  let lvl = range || method === 'range' || method === 'ps' ? 0 : known >= 4 ? 2 : known >= 3 ? 1 : 0;
  if (method === 'ev-ebitda' && lvl > 1) lvl = 1; // approximation of P/FFO
  if (hotGrowth && lvl > 0) lvl -= 1;
  const confidence = levels[lvl];
  const summary = inRange
    ? `ราคา ${usd(price)} อยู่ในช่วงมูลค่า ${fairTxt} · พื้นฐานผ่าน ${passed}/${known} ข้อ`
    : valuationOff
    ? `ราคา ${usd(price)} · มูลค่าจากกำไร (${usd(fair)}) ห่างจากราคาตลาดมากเกินจะใช้ได้ · พื้นฐานผ่าน ${passed}/${known} ข้อ`
    : `ราคา ${usd(price)} ${discount >= 0 ? 'ต่ำกว่า' : 'สูงกว่า'}มูลค่าเหมาะสม (${fairTxt}) ${Math.abs(discount * 100).toFixed(0)}% · พื้นฐานผ่าน ${passed}/${known} ข้อ`;

  // ---- 4. Plan (risk/reward) ----
  // Entry at the support zone, stop just under the next support, target = the nearest resistance above.
  let plan = null;
  if (zones.accumulate && lv) {
    const entry = Math.min(price, zones.accumulate.high);
    const stop = lv.stop && lv.stop < entry * 0.99 ? lv.stop : zones.accumulate.low - 1.5 * lv.atr;
    const target = lv.target && lv.target > entry ? lv.target : zones.base ? (zones.base.low + zones.base.high) / 2 : lv.high2y;
    plan = { entry: r(entry), stop: r(stop), target: r(target), stopWhy: lv.next ? 'ใต้แนวรับถัดไป' : 'ใต้โซน 1.5 ATR', targetWhy: lv.resistances.length ? 'แนวต้านแรก' : 'มูลค่าเหมาะสม' };
  }

  // ---- 5. Recovery window (only when the price is below fair value) ----
  let recovery = null;
  const next = facts.earnings;
  const last = (facts.earningsHistory || [])[0];
  const dateUnsure = Boolean(next && next.unconfirmed);
  if (discount > 0.05 && !valuationOff && !range && !dateUnsure) {
    const from = next ? next.date.slice(0, 7) : addMonths(new Date().toISOString().slice(0, 7), 1);
    const conditions = [];
    if (last && last.estimate != null) {
      conditions.push({ text: `งบล่าสุด: EPS ${r(last.actual)} เทียบคาด ${r(last.estimate)}`, status: last.actual >= last.estimate ? 'pass' : 'fail' });
    }
    if (next) {
      conditions.push({ text: `งบ ${next.date}: EPS ชนะคาด${next.epsEstimate != null ? ` (${r(next.epsEstimate)})` : ''}`, status: 'wait' });
    }
    if (revG != null) conditions.push({ text: 'รายได้ยังโตต่อเนื่อง', status: revG > 0 ? 'pass' : 'fail' });
    conditions.push({ text: `ราคากลับขึ้นถึงมูลค่าเหมาะสม ${usd(fair)}`, status: price >= fair ? 'pass' : 'wait' });
    recovery = {
      from,
      to: addMonths(from, 6),
      why: `นี่คือช่วงที่จะรู้ว่าพื้นฐานยืนยันหรือไม่ ไม่ใช่การทำนายว่าราคาจะขึ้นเดือนไหน · กำหนดจาก${next ? `วันประกาศงบครั้งถัดไป ${next.date}` : 'งบครั้งถัดไป'} ถึงอีก 6 เดือน (ครอบคลุมงบ 2 รอบ) · ถ้างบผ่านเงื่อนไขด้านล่าง ราคามักค่อยๆ กลับหามูลค่าเหมาะสม ถ้าไม่ผ่าน ช่วงนี้ใช้ไม่ได้และต้องวิเคราะห์ใหม่`,
      conditions,
    };
  }

  // ---- 6. Reasons, written from the numbers ----
  const reasons = [];
  if (m.ytdReturn != null && m.ytdReturn <= -20) reasons.push({ type: 'down', text: `ราคาลง ${pctTxt(m.ytdReturn)} ตั้งแต่ต้นปี` });
  if (m.low52 && price <= m.low52 * 1.1) reasons.push({ type: 'down', text: `ราคาใกล้จุดต่ำสุด 52 สัปดาห์ (${usd(m.low52)})` });
  if (revG != null && revG < 0) reasons.push({ type: 'down', text: `รายได้หด ${pctTxt(revG)} YoY` });
  if (earnG != null && earnG < 0) reasons.push({ type: 'down', text: `กำไรลด ${pctTxt(earnG)} YoY` });
  if (fcf != null && fcf < 0) reasons.push({ type: 'down', text: `กระแสเงินสดอิสระติดลบ ${bigUsd(fcf)}` });
  if (hist.length && beats < hist.length / 2) reasons.push({ type: 'down', text: `งบพลาดคาด ${hist.length - beats}/${hist.length} ไตรมาส` });
  if (discount <= -0.2) reasons.push({ type: 'down', text: `ราคาสูงกว่ามูลค่าเหมาะสม ${Math.abs(discount * 100).toFixed(0)}%` });
  if (hotGrowth) reasons.push({ type: 'down', text: `กำไรโตแรงมาก (${pctTxt(earnG)}) อาจใกล้จุดสูงสุดของรอบ ตลาดจึงไม่ยอมจ่าย P/E ปกติ` });
  if (revG != null && revG > 0) reasons.push({ type: 'up', text: `รายได้โต ${pctTxt(revG)} YoY` });
  if (earnG != null && earnG > 0) reasons.push({ type: 'up', text: `กำไรโต ${pctTxt(earnG)} YoY` });
  if (fcf != null && fcf > 0) reasons.push({ type: 'up', text: `กระแสเงินสดอิสระเป็นบวก ${bigUsd(fcf)}` });
  if (hist.length && beats >= Math.ceil(hist.length * 0.75)) reasons.push({ type: 'up', text: `งบชนะคาด ${beats}/${hist.length} ไตรมาสล่าสุด` });
  if (rec && rec.buyPct >= 60) reasons.push({ type: 'up', text: `นักวิเคราะห์ ${rec.buyPct.toFixed(0)}% แนะนำซื้อ (${rec.total} คน)` });
  if (discount >= 0.15) reasons.push({ type: 'up', text: `ราคาต่ำกว่ามูลค่าเหมาะสม ${(discount * 100).toFixed(0)}%` });
  if (peers && peers.ratio <= 0.8) reasons.push({ type: 'up', text: `${peers.name} ${peers.self}x ต่ำกว่าค่ากลางของบริษัทกลุ่มเดียวกัน ${peers.median}x (${peers.n} บริษัท)` });
  if (peers && peers.ratio >= 1.25) reasons.push({ type: 'down', text: `${peers.name} ${peers.self}x สูงกว่าค่ากลางของบริษัทกลุ่มเดียวกัน ${peers.median}x (${peers.n} บริษัท)` });

  const industry = facts.profile && facts.profile.industry;
  const health = businessHealth(facts.sec && facts.sec.annual, industry);
  const signs = businessSigns(facts.sec, health, industry);

  const review = reviewQuarter(facts.sec, signs, hist);

  const out = {
    source: 'auto',
    v: AUTO_VERSION,
    computedAt: new Date().toISOString(),
    analyzedAt: new Date().toISOString().slice(0, 10),
    analyzedPrice: price,
    method,
    methodNote,
    kind,
    multiple,
    peers,
    fair: range ? null : r(fair),
    fairRange: range ? { low: r(range.low), high: r(range.high) } : null,
    discountPct: inRange ? null : Math.round(discount * 1000) / 10,
    verdict,
    verdictLabel,
    verdictSub,
    confidence,
    summary,
    checks,
    zones,
    plan,
    zoneNote,
    levels: lv,
    swing: lv ? keepPlan(lv.swing, prev && prev.swing, price, facts.history) : (prev && prev.swing) || null,
    chart: facts.chart ? { bias: facts.chart.bias, label: facts.chart.label, score: facts.chart.score, rsi: facts.chart.rsi, asOf: facts.chart.asOf } : null,
    reversal: facts.chart && facts.chart.reversal ? { key: facts.chart.reversal.key, label: facts.chart.reversal.label, passed: facts.chart.reversal.passed, pattern: facts.chart.reversal.pattern } : null,
    recovery,
    reasons,
    business: { status: signs.status, bad: signs.bad, period: signs.period },
    review: review ? { period: review.period, up: review.up, down: review.down, verdict: review.verdict } : null,
    industry: industry || null,
    glance: { ...signs.glance, sales: ((facts.sec && facts.sec.annual) || []).map((y) => [y.year, y.revenue]) },
    basis: {
      secPeriod: facts.sec ? facts.sec.period : null,
      lastEarnings: last ? last.period : null,
      nextEarnings: next && !dateUnsure ? next.date : null,
      unconfirmedEarnings: dateUnsure ? next.date : null,
    },
  };
  // The headline for someone who buys to hold: the business first, then what the price expects.
  const implied = impliedFor(facts, out);
  const priceStatus = decide({ facts, auto: out, health, implied, company: null }).rows.find((x) => x.key === 'price').status;
  out.hold = holdAnswer(health, signs, priceStatus);
  out.ready = readyFacts({ priceStatus, implied, pe: facts.pe && facts.pe.val, history: facts.history, signs, review });
  out.ready.newer = (facts.sec && facts.sec.newer) || null;
  out.ready.oneOff = Boolean(facts.sec && facts.sec.oneOff);
  out.ready.period = signs.period;
  out.exit = goingOn({ bars: facts.history, signs, sales: out.glance.sales, kind: kind && kind.kind, peak: method === 'pe-range' });
  out.ready.moved = review ? review.up - review.down : null;
  return out;
}

export function impliedFor(facts, auto) {
  const s = facts.sec, m = facts.metrics, price = facts.quote && facts.quote.price;
  return impliedGrowth({
    pe: facts.pe && facts.pe.val,
    ps: m && (m.salesPerShare > 0 && price ? price / m.salesPerShare : m.psTTM),
    annual: s && s.annual,
    peakEarnings: auto && auto.method === 'pe-range',
    recent: s && s.netIncome ? s.netIncome.yoy : null,
  });
}

// Has anything changed enough that the AI write-up should be refreshed?
export function needsNewNarrative(auto, prevNarrative) {
  if (!prevNarrative) return true;
  if (!prevNarrative.v || prevNarrative.v < 2) return true; // older write-ups had no per-point sources
  const b = prevNarrative.basis || {};
  if (b.autoV !== auto.v) return true; // written from an older method's numbers
  if (b.verdict !== auto.verdict) return true;
  if (b.secPeriod !== auto.basis.secPeriod) return true;
  if (b.lastEarnings !== auto.basis.lastEarnings) return true;
  if (b.price && Math.abs(auto.analyzedPrice - b.price) / b.price > 0.1) return true;
  if (Date.now() - new Date(prevNarrative.generatedAt).getTime() > 7 * DAY) return true;
  return false;
}
