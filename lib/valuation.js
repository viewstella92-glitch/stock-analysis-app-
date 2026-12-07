// Fair value, picked by what kind of business this is. One P/E rule doesn't fit every company:
//  • most companies      → P/E (earnings)
//  • cyclical businesses → P/E on *average* earnings over several years (a peak year makes P/E look cheap)
//  • banks & insurers    → P/B (book value), because their "product" is their balance sheet
//  • REITs               → EV/EBITDA (EPS is distorted by property depreciation)
//  • not yet profitable  → P/S (sales), compared with the stock's own history
// Every method writes down its inputs, so the app can show "วิธีคิด".

const CYCLICAL = /semiconductor|oil|gas|energy|metal|mining|steel|chemical|automobile|auto parts|airline|marine|shipping|paper|forest|construction material|building material|aluminum|copper|gold|coal/i;

function median(arr) {
  const a = arr.filter((v) => v != null && isFinite(v)).sort((x, y) => x - y);
  if (!a.length) return null;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}
const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
const usd = (v) => {
  const a = Math.abs(v);
  return `${v < 0 ? '−' : ''}$${a >= 100 ? Math.round(a) : a >= 10 ? Math.round(a * 10) / 10 : Math.round(a * 100) / 100}`;
};
const x1 = (v) => `${v.toFixed(1)}x`;

export function businessKind(industry, m) {
  const ind = industry || '';
  if (/bank|insurance/i.test(ind)) return { kind: 'financial', label: 'ธนาคาร/ประกัน' };
  if (/real estate|reit/i.test(ind) && (m.dividendYield || 0) >= 3) return { kind: 'reit', label: 'REIT (อสังหาฯ ปันผล)' };
  if (CYCLICAL.test(ind)) return { kind: 'cyclical', label: 'ธุรกิจวัฏจักร' };
  return { kind: 'general', label: 'ทั่วไป' };
}

// Base/Bull targets around a fair multiple.
function targets(fair, fairMult, name) {
  return {
    base: { low: fair * 0.95, high: fair * 1.05, note: `${name} ~${fairMult.toFixed(fairMult < 5 ? 1 : 0)}x · กลับสู่มูลค่าเหมาะสม` },
    bull: { low: fair * 1.25, high: fair * 1.4, note: `${name} ${(fairMult * 1.25).toFixed(fairMult < 5 ? 1 : 0)}–${(fairMult * 1.4).toFixed(fairMult < 5 ? 1 : 0)}x · ถ้าตลาดกลับมาชอบ` },
  };
}

function peMethod({ price, eps, epsSource, m, growthRaw }) {
  const peRecent = (m.peSeries || []).slice(0, 8).map((p) => p.v);
  if (!(eps > 0) || (peRecent.length < 4 && growthRaw == null)) return null;
  // Fair P/E = middle of three anchors, so no single one (e.g. a bubbly history) can dominate.
  const peNow = price / eps;
  const peHist = peRecent.length >= 4 ? median(peRecent) : null;
  const g = clamp(growthRaw == null ? 10 : growthRaw, 0, 25);
  const peGrowth = 10 + g * 0.75; // 0% growth → 10x, 25%+ growth → ~29x
  const anchors = [peNow, peHist, peGrowth].filter((v) => v != null && isFinite(v)).sort((a, b) => a - b);
  const fairPE = clamp(anchors.length === 3 ? anchors[1] : (anchors[0] + anchors[anchors.length - 1]) / 2, 8, 45);
  const fair = eps * fairPE;
  return {
    method: 'pe',
    multiple: { key: 'pe', name: 'P/E', now: peNow, fair: fairPE },
    fair,
    ...targets(fair, fairPE, 'P/E'),
    methodNote: `มูลค่าเหมาะสม = EPS 12 เดือน ${usd(eps)} (${epsSource}) × P/E เหมาะสม ${x1(fairPE)} · P/E เหมาะสมคือค่ากลางของ 3 ตัว: P/E ตอนนี้ ${x1(peNow)}${peHist ? `, P/E เฉลี่ย 2 ปีของหุ้นนี้ ${x1(peHist)}` : ''}, P/E ตามการเติบโตของกำไร ${x1(peGrowth)} (คิดการเติบโตไม่เกิน 25%) · จำกัดไม่เกิน 45x`,
  };
}

// Cyclical: average EPS over up to 5 fiscal years instead of the last 12 months.
function normalizedPeMethod({ price, eps, m }) {
  const years = (m.epsAnnual || []).slice(0, 5);
  if (years.length < 3) return null;
  const normEps = years.reduce((s, y) => s + y.v, 0) / years.length;
  if (!(normEps > 0)) return null;
  const peHist = median((m.peAnnual || []).slice(0, 5).map((p) => p.v));
  const fairPE = clamp(peHist || 15, 8, 25);
  const fair = normEps * fairPE;
  const vs = eps > 0 ? (eps > normEps * 1.3 ? ` · กำไร 12 เดือนล่าสุด ${usd(eps)} สูงกว่าค่าเฉลี่ยมาก (ช่วงพีคของรอบ)` : eps < normEps * 0.7 ? ` · กำไร 12 เดือนล่าสุด ${usd(eps)} ต่ำกว่าค่าเฉลี่ย (ช่วงขาลงของรอบ)` : '') : ' · ตอนนี้ขาดทุน แต่เฉลี่ยทั้งรอบยังมีกำไร';
  return {
    method: 'pe-normalized',
    multiple: { key: 'pe', name: 'P/E (กำไรเฉลี่ย)', now: price / normEps, fair: fairPE },
    fair,
    ...targets(fair, fairPE, 'P/E กำไรเฉลี่ย'),
    methodNote: `ธุรกิจวัฏจักร กำไรขึ้นลงตามรอบ จึงใช้ EPS เฉลี่ย ${years.length} ปีงบ ${usd(normEps)} (Finnhub: ${years.map((y) => `${y.period.slice(0, 4)} ${usd(y.v)}`).join(', ')}) × P/E เหมาะสม ${x1(fairPE)} (${peHist ? 'ค่ากลาง P/E รายปีของหุ้นนี้' : 'ค่ากลางตลาด 15x'}, จำกัด 8–25x)${vs}`,
  };
}

// Banks & insurers: book value × fair P/B. Fair P/B = middle of: today's P/B, its own 2-year P/B, and ROE ÷ 10% (cost of equity).
function pbMethod({ price, m }) {
  if (!(m.bvps > 0)) return null;
  const pbNow = price / m.bvps;
  const hist = (m.pbSeries || []).slice(0, 8).map((p) => p.v);
  const pbHist = hist.length >= 4 ? median(hist) : null;
  const pbRoe = m.roe != null ? clamp(m.roe / 10, 0.5, 4) : null;
  const anchors = [pbNow, pbHist, pbRoe].filter((v) => v != null).sort((a, b) => a - b);
  if (anchors.length < 2) return null;
  const fairPB = clamp(anchors.length === 3 ? anchors[1] : (anchors[0] + anchors[1]) / 2, 0.5, 4);
  const fair = m.bvps * fairPB;
  return {
    method: 'pb',
    multiple: { key: 'pb', name: 'P/B', now: pbNow, fair: fairPB },
    fair,
    ...targets(fair, fairPB, 'P/B'),
    methodNote: `ธนาคาร/ประกัน วัดจากมูลค่าทางบัญชี: มูลค่าทางบัญชีต่อหุ้น ${usd(m.bvps)} (Finnhub) × P/B เหมาะสม ${fairPB.toFixed(2)}x · ค่ากลางของ P/B ตอนนี้ ${pbNow.toFixed(2)}x${pbHist ? `, P/B เฉลี่ย 2 ปี ${pbHist.toFixed(2)}x` : ''}${pbRoe ? `, P/B ตาม ROE ${m.roe.toFixed(1)}% ÷ 10% = ${pbRoe.toFixed(2)}x` : ''}`,
  };
}

// REITs: value the whole business on EBITDA, then subtract debt.
function evEbitdaMethod({ price, m }) {
  const hist = (m.evEbitdaSeries || []).slice(0, 8).map((p) => p.v);
  if (hist.length < 4 || !m.evLatest || !m.marketCap) return null;
  const multNow = hist[0];
  const fairMult = median(hist);
  const ebitda = m.evLatest / multNow; // millions
  const netDebt = m.evLatest - m.marketCap;
  const fairEquity = ebitda * fairMult - netDebt;
  if (!(fairEquity > 0)) return null;
  const fair = price * (fairEquity / m.marketCap);
  return {
    method: 'ev-ebitda',
    multiple: { key: 'evEbitda', name: 'EV/EBITDA', now: multNow, fair: fairMult },
    fair,
    ...targets(fair, fairMult, 'EV/EBITDA'),
    methodNote: `REIT ใช้ EPS ไม่ได้ (ค่าเสื่อมอาคารทำให้กำไรต่ำกว่าเงินสดจริง) จึงใช้ EV/EBITDA: ค่ากลาง 2 ปีของหุ้นนี้ ${x1(fairMult)} เทียบกับตอนนี้ ${x1(multNow)} แล้วหักหนี้สุทธิราว $${(netDebt / 1000).toFixed(1)}B (Finnhub) · เป็นค่าประมาณ ตัวที่นักลงทุน REIT ใช้จริงคือ P/FFO ซึ่งแหล่งฟรียังไม่มี`,
  };
}

// Not profitable yet: price ÷ sales, compared with its own last 2 years.
function psMethod({ price, m }) {
  const hist = (m.psSeries || []).slice(0, 8).map((p) => p.v);
  if (hist.length < 4 || !(m.salesPerShare > 0)) return null;
  const psNow = price / m.salesPerShare;
  const fairPS = median(hist);
  const fair = m.salesPerShare * fairPS;
  return {
    method: 'ps',
    multiple: { key: 'ps', name: 'P/S', now: psNow, fair: fairPS },
    fair,
    ...targets(fair, fairPS, 'P/S'),
    methodNote: `บริษัทยังไม่มีกำไร จึงวัดจากยอดขาย: ยอดขายต่อหุ้น 12 เดือน ${usd(m.salesPerShare)} × P/S เฉลี่ย 2 ปีของหุ้นนี้ ${x1(fairPS)} (ตอนนี้ ${x1(psNow)}) · บอกได้แค่ว่าถูกหรือแพงกว่าที่ตลาดเคยให้ ไม่ได้บอกว่าบริษัทจะทำกำไรได้`,
  };
}

// Returns the valuation, or null (caller then falls back to the 52-week range).
export function valueStock({ price, eps, epsSource, m, growthRaw, industry }) {
  const kind = businessKind(industry, m);
  const args = { price, eps, epsSource, m, growthRaw };
  const order =
    kind.kind === 'financial' ? [pbMethod, peMethod]
      : kind.kind === 'reit' ? [evEbitdaMethod, pbMethod]
        : kind.kind === 'cyclical' ? [normalizedPeMethod, peMethod, psMethod]
          : eps > 0 ? [peMethod, psMethod]
            : [psMethod];
  for (const fn of order) {
    const v = fn(args);
    if (v && isFinite(v.fair) && v.fair > 0) return { ...v, kind };
  }
  return { kind, method: null };
}
