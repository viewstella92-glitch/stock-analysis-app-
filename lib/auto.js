// Automatic analysis — pure formulas on real data, no AI, recomputed whenever the data changes.
// Every number it produces can be traced to an input (shown in the app as "วิธีคิด").

const DAY = 86400000;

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

export function computeAuto(facts) {
  const price = facts.quote && facts.quote.price;
  if (!price) return null;
  const m = facts.metrics || {};
  const s = facts.sec && !facts.sec.stale ? facts.sec : null;
  const eps = facts.epsTTM && facts.epsTTM.val;
  const peRecent = (m.peSeries || []).slice(0, 8).map((p) => p.v).sort((a, b) => a - b); // last ~2 years
  const growthRaw = facts.sec && !facts.sec.stale && facts.sec.netIncome && facts.sec.netIncome.yoy != null ? facts.sec.netIncome.yoy : m.epsGrowthTTM;

  // ---- 1. Fair value and zones ----
  let method;
  let methodNote;
  let fair;
  const zones = {};
  if (eps > 0 && (peRecent.length >= 4 || growthRaw != null)) {
    // Fair P/E = middle of three anchors, so no single one (e.g. a bubbly history) can dominate:
    //  a) what the market pays right now, b) this stock's own P/E over ~2 years, c) a P/E justified by growth (capped).
    const peNow = price / eps;
    const peHist = peRecent.length >= 4 ? percentile(peRecent, 0.5) : null;
    const g = Math.max(0, Math.min(growthRaw == null ? 10 : growthRaw, 25));
    const peGrowth = 10 + g * 0.75; // 0% growth → 10x, 25%+ growth → ~29x
    const anchors = [peNow, peHist, peGrowth].filter((v) => v != null && isFinite(v)).sort((a, b) => a - b);
    let fairPE = anchors.length === 3 ? anchors[1] : (anchors[0] + anchors[anchors.length - 1]) / 2;
    fairPE = Math.max(8, Math.min(fairPE, 45));
    fair = eps * fairPE;
    zones.base = { low: r(fair * 0.95), high: r(fair * 1.05), note: `P/E ~${fairPE.toFixed(0)}x · กลับสู่มูลค่าเหมาะสม` };
    zones.bull = { low: r(fair * 1.25), high: r(fair * 1.4), note: `P/E ${(fairPE * 1.25).toFixed(0)}–${(fairPE * 1.4).toFixed(0)}x · ถ้าตลาดกลับมาชอบ` };
    method = 'pe';
    methodNote = `มูลค่าเหมาะสม = EPS 12 เดือน ${usd(eps)} (${facts.epsTTM.source}) × P/E เหมาะสม ${fairPE.toFixed(1)}x · P/E เหมาะสมคือค่ากลางของ 3 ตัว: P/E ตอนนี้ ${peNow.toFixed(1)}x${peHist ? `, P/E เฉลี่ย 2 ปีของหุ้นนี้ ${peHist.toFixed(1)}x` : ''}, P/E ตามการเติบโตของกำไร ${peGrowth.toFixed(1)}x (คิดการเติบโตไม่เกิน 25%) · จำกัดไม่เกิน 45x`;
  } else if (m.low52 && m.high52) {
    const lo = m.low52, hi = m.high52, range = hi - lo;
    fair = lo + range * 0.5;
    zones.base = { low: r(lo + range * 0.45), high: r(lo + range * 0.6), note: 'กลางช่วง 52 สัปดาห์' };
    zones.bull = { low: r(hi * 0.95), high: r(hi), note: 'ใกล้จุดสูงสุด 52 สัปดาห์' };
    method = 'range';
    methodNote = `${eps > 0 ? 'ประวัติ P/E ของหุ้นนี้ไม่พอ' : 'บริษัทยังไม่มีกำไร'} จึงใช้ช่วงราคา 52 สัปดาห์ ${usd(lo)}–${usd(hi)} (ความแม่นต่ำกว่า)`;
  } else {
    return null;
  }
  const discount = (fair - price) / fair; // + = cheaper than fair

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
  const valuationOff = fair / price < 0.35 || fair / price > 3;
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

  if (declining && discount > 0) {
    verdict = 'trap'; verdictLabel = 'ระวังกับดัก'; verdictSub = 'ราคาถูกเพราะธุรกิจกำลังแย่ลง (รายได้และกำไรลดทั้งคู่)';
  } else if (chart === 'broken') {
    verdict = 'wait'; verdictLabel = 'รอก่อน · หลุดแนวรับ'; verdictSub = 'ราคาหลุดแนวรับแล้ว ถึงจะดูถูกก็ยังไม่มีพื้นให้ยืน รอให้สร้างฐานใหม่ก่อน';
  } else if (cheap && weak) {
    verdict = 'trap'; verdictLabel = 'อาจเป็นกับดัก'; verdictSub = 'ราคาถูก แต่พื้นฐานอ่อน';
  } else if (cheap && strong && atSupport && trend !== 'down') {
    verdict = 'opportunity'; verdictLabel = 'โอกาสจริง'; verdictSub = 'ถูกกว่ามูลค่า ธุรกิจแข็งแรง และราคาอยู่ที่แนวรับ';
  } else if (cheap && strong && trend === 'down') {
    verdict = 'watch'; verdictLabel = 'น่าสนใจ แต่ยังขาลง'; verdictSub = 'ถูกและพื้นฐานดี แต่กราฟยังเป็นขาลง รอให้ยืนแนวรับได้หรือกลับขึ้นเหนือเส้น 200 วันก่อน';
  } else if (cheap && strong) {
    verdict = 'watch'; verdictLabel = 'น่าสนใจ รอเข้าโซน'; verdictSub = chart === 'nozone' ? 'ถูกและพื้นฐานดี แต่ยังไม่มีแนวรับที่ยืนยันใต้ราคา' : 'ถูกและพื้นฐานดี แต่ราคายังห่างแนวรับ รอให้ย่อมาก่อน';
  } else if (valuationOff) {
    verdict = 'unrated'; verdictLabel = 'ประเมินมูลค่าไม่ได้';
    verdictSub = `ตลาดให้ราคาต่างจากกำไรปัจจุบันมาก สูตรมูลค่าใช้ไม่ได้ · ดูกราฟแทน: ${atSupport ? 'ราคาอยู่ที่แนวรับ' : chart === 'above' ? 'ราคายังห่างแนวรับ' : 'ยังไม่มีแนวรับที่ยืนยัน'}${trend === 'down' ? ' แต่ยังเป็นขาลง' : ''}`;
  } else if (discount <= -0.2) {
    verdict = 'expensive'; verdictLabel = 'แพงกว่าปกติ'; verdictSub = 'ราคาสูงกว่ามูลค่าเหมาะสม รอย่อ';
  } else {
    verdict = 'neutral'; verdictLabel = 'ราคาเหมาะสม'; verdictSub = atSupport ? 'ไม่ได้ถูกเป็นพิเศษ แต่ราคาอยู่ที่แนวรับ' : 'ยังไม่ถูกพอ รอเข้าโซนแนวรับ';
  }
  // Very fast profit growth often means peak-of-cycle earnings: the market won't pay a normal P/E on them.
  const hotGrowth = earnG != null && earnG > 80;
  const levels = ['ต่ำ', 'ปานกลาง', 'ปานกลาง–สูง'];
  let lvl = method === 'range' ? 0 : known >= 4 ? 2 : known >= 3 ? 1 : 0;
  if (hotGrowth && lvl > 0) lvl -= 1;
  const confidence = levels[lvl];
  const summary = valuationOff
    ? `ราคา ${usd(price)} · มูลค่าจากกำไร (${usd(fair)}) ห่างจากราคาตลาดมากเกินจะใช้ได้ · พื้นฐานผ่าน ${passed}/${known} ข้อ`
    : `ราคา ${usd(price)} ${discount >= 0 ? 'ต่ำกว่า' : 'สูงกว่า'}มูลค่าเหมาะสม (${usd(fair)}) ${Math.abs(discount * 100).toFixed(0)}% · พื้นฐานผ่าน ${passed}/${known} ข้อ`;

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
  if (discount > 0.05 && !valuationOff) {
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
      why: next
        ? `ราคามักกลับหามูลค่าเหมาะสมเมื่องบยืนยันพื้นฐาน · งบครั้งถัดไป ${next.date} และอีก 1–2 รอบหลังจากนั้น`
        : 'ราคามักกลับหามูลค่าเหมาะสมเมื่องบ 1–2 รอบถัดไปยืนยันพื้นฐาน',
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

  return {
    source: 'auto',
    v: 4, // 4 = verdict reads value + business + chart; 3 = buy zone from support levels + valuation guard
    computedAt: new Date().toISOString(),
    analyzedAt: new Date().toISOString().slice(0, 10),
    analyzedPrice: price,
    method,
    methodNote,
    fair: r(fair),
    discountPct: Math.round(discount * 1000) / 10,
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
    recovery,
    reasons,
    basis: {
      secPeriod: facts.sec ? facts.sec.period : null,
      lastEarnings: last ? last.period : null,
      nextEarnings: next ? next.date : null,
    },
  };
}

// Has anything changed enough that the AI write-up should be refreshed?
export function needsNewNarrative(auto, prevNarrative) {
  if (!prevNarrative) return true;
  const b = prevNarrative.basis || {};
  if (b.verdict !== auto.verdict) return true;
  if (b.secPeriod !== auto.basis.secPeriod) return true;
  if (b.lastEarnings !== auto.basis.lastEarnings) return true;
  if (b.price && Math.abs(auto.analyzedPrice - b.price) / b.price > 0.1) return true;
  if (Date.now() - new Date(prevNarrative.generatedAt).getTime() > 7 * DAY) return true;
  return false;
}
