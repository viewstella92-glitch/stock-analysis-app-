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
  const peVals = (m.peSeries || []).map((p) => p.v).sort((a, b) => a - b);

  // ---- 1. Fair value and zones ----
  let method;
  let methodNote;
  let fair;
  const zones = {};
  if (eps > 0 && peVals.length >= 6) {
    const P = (p) => percentile(peVals, p);
    const p10 = P(0.1), p25 = P(0.25), p40 = P(0.4), p50 = P(0.5), p60 = P(0.6), p75 = P(0.75), p90 = P(0.9);
    fair = eps * p50;
    zones.bear = { low: r(eps * p10), high: r(eps * p25), note: `P/E ต่ำสุดช่วงปกติ ${p10.toFixed(0)}–${p25.toFixed(0)}x` };
    zones.base = { low: r(eps * p40), high: r(eps * p60), note: `P/E กลาง ${p40.toFixed(0)}–${p60.toFixed(0)}x` };
    zones.bull = { low: r(eps * p75), high: r(eps * p90), note: `P/E สูงช่วงปกติ ${p75.toFixed(0)}–${p90.toFixed(0)}x` };
    let accHigh = fair * 0.85;
    let accLow = Math.max(eps * p25, fair * 0.7);
    if (accLow >= accHigh) accLow = accHigh * 0.92;
    zones.accumulate = { low: r(accLow), high: r(accHigh), note: 'ต่ำกว่ามูลค่าเหมาะสม 15–30%' };
    method = 'pe';
    methodNote = `EPS 12 เดือน ${usd(eps)} (${facts.epsTTM.source}) × P/E ปกติของหุ้นนี้ย้อนหลัง ${Math.round(peVals.length / 4)} ปี (กลาง ${p50.toFixed(1)}x) = มูลค่าเหมาะสม ${usd(fair)}`;
  } else if (m.low52 && m.high52) {
    const lo = m.low52, hi = m.high52, range = hi - lo;
    fair = lo + range * 0.5;
    zones.bear = { low: r(lo * 0.85), high: r(lo), note: 'ต่ำกว่าจุดต่ำสุด 52 สัปดาห์' };
    zones.accumulate = { low: r(lo), high: r(lo + range * 0.25), note: 'ช่วงล่าง 25% ของ 52 สัปดาห์' };
    zones.base = { low: r(lo + range * 0.45), high: r(lo + range * 0.6), note: 'กลางช่วง 52 สัปดาห์' };
    zones.bull = { low: r(hi * 0.95), high: r(hi), note: 'ใกล้จุดสูงสุด 52 สัปดาห์' };
    method = 'range';
    methodNote = `${eps > 0 ? 'ประวัติ P/E ของหุ้นนี้ไม่พอ' : 'บริษัทยังไม่มีกำไร'} จึงใช้ช่วงราคา 52 สัปดาห์ ${usd(lo)}–${usd(hi)} (ความแม่นต่ำกว่า)`;
  } else {
    return null;
  }
  const discount = (fair - price) / fair; // + = cheaper than fair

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
  if (revG != null && earnG != null && revG < 0 && earnG < 0 && discount > 0) {
    verdict = 'trap'; verdictLabel = 'ระวังกับดัก'; verdictSub = 'ราคาถูกเพราะธุรกิจกำลังแย่ลง';
  } else if (discount >= 0.15 && passed >= 3) {
    verdict = 'opportunity'; verdictLabel = 'โอกาสจริง'; verdictSub = 'ราคาต่ำกว่ามูลค่าเหมาะสม ธุรกิจยังแข็งแรง';
  } else if (discount >= 0.15 && passed <= 1 && known >= 3) {
    verdict = 'trap'; verdictLabel = 'อาจเป็นกับดัก'; verdictSub = 'ราคาถูก แต่พื้นฐานอ่อน';
  } else if (discount <= -0.2) {
    verdict = 'expensive'; verdictLabel = 'แพงกว่าปกติ'; verdictSub = 'ราคาสูงกว่ามูลค่าเหมาะสม รอย่อ';
  } else {
    verdict = 'neutral'; verdictLabel = 'ราคาเหมาะสม'; verdictSub = 'ยังไม่ถูกพอ รอเข้าโซนสะสม';
  }
  const confidence = method === 'range' ? 'ต่ำ' : known >= 4 ? 'ปานกลาง–สูง' : known >= 3 ? 'ปานกลาง' : 'ต่ำ';
  const summary = `ราคา ${usd(price)} ${discount >= 0 ? 'ต่ำกว่า' : 'สูงกว่า'}มูลค่าเหมาะสม (${usd(fair)}) ${Math.abs(discount * 100).toFixed(0)}% · พื้นฐานผ่าน ${passed}/${known} ข้อ`;

  // ---- 4. Plan (risk/reward) ----
  const entry = price <= zones.accumulate.high ? price : zones.accumulate.high;
  const plan = { entry: r(entry), stop: zones.bear.low, target: r((zones.base.low + zones.base.high) / 2) };

  // ---- 5. Recovery window (only when the price is below fair value) ----
  let recovery = null;
  const next = facts.earnings;
  const last = (facts.earningsHistory || [])[0];
  if (discount > 0.05) {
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
  if (revG != null && revG > 0) reasons.push({ type: 'up', text: `รายได้โต ${pctTxt(revG)} YoY` });
  if (earnG != null && earnG > 0) reasons.push({ type: 'up', text: `กำไรโต ${pctTxt(earnG)} YoY` });
  if (fcf != null && fcf > 0) reasons.push({ type: 'up', text: `กระแสเงินสดอิสระเป็นบวก ${bigUsd(fcf)}` });
  if (hist.length && beats >= Math.ceil(hist.length * 0.75)) reasons.push({ type: 'up', text: `งบชนะคาด ${beats}/${hist.length} ไตรมาสล่าสุด` });
  if (rec && rec.buyPct >= 60) reasons.push({ type: 'up', text: `นักวิเคราะห์ ${rec.buyPct.toFixed(0)}% แนะนำซื้อ (${rec.total} คน)` });
  if (discount >= 0.15) reasons.push({ type: 'up', text: `ราคาต่ำกว่ามูลค่าเหมาะสม ${(discount * 100).toFixed(0)}%` });

  return {
    source: 'auto',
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
