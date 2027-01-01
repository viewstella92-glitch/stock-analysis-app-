// Fiscal years (five for the checks, ten for the long view) of the numbers that show whether a business is getting better or worse (SEC XBRL facts, no fetching).
const DAY = 86400000;
const span = (a, b) => (new Date(b) - new Date(a)) / DAY;
const FORM = /^(10-K|20-F|40-F)/;

// end date → value for full fiscal years; for a year reported twice the newest filing wins.
function full(book, tags, unit = 'USD', max = false) {
  const out = new Map();
  for (const t of tags) {
    const found = new Map();
    for (const e of (book[t] && book[t].units && book[t].units[unit]) || []) {
      if (!e.start || !FORM.test(e.form || '')) continue;
      const d = span(e.start, e.end);
      if (d < 340 || d > 380) continue;
      const p = found.get(e.end);
      if (!p || e.filed > p.filed) found.set(e.end, e);
    }
    for (const [end, e] of found) if (!out.has(end) || (max && e.val > out.get(end))) out.set(end, e.val);
  }
  return out;
}

function instant(book, tags, unit = 'USD') {
  const out = new Map();
  for (const t of tags) {
    const found = new Map();
    for (const e of (book[t] && book[t].units && book[t].units[unit]) || []) {
      if (e.start || !FORM.test(e.form || '')) continue;
      const p = found.get(e.end);
      if (!p || e.filed > p.filed) found.set(e.end, e);
    }
    for (const [end, e] of found) if (!out.has(end)) out.set(end, e.val);
  }
  return out;
}

// Share counts jump at a stock split, and old years are never restated. Each filing repeats 2-3 years, so the
// repeated year tells the split ratio, which is then applied to the older ones.
export function splitAdjusted(entries) {
  const filings = new Map();
  for (const e of entries || []) {
    if (!e.start || !FORM.test(e.form || '')) continue;
    const d = span(e.start, e.end);
    if (d < 340 || d > 380) continue;
    if (!filings.has(e.filed)) filings.set(e.filed, new Map());
    filings.get(e.filed).set(e.end, e.val);
  }
  const out = new Map();
  for (const filed of [...filings.keys()].sort().reverse()) {
    const f = filings.get(filed);
    let k = 1;
    for (const [end, v] of f) if (out.has(end) && v > 0) { const r = out.get(end) / v; if (r > 1.4 || r < 0.72) k = r; break; }
    for (const [end, v] of f) if (!out.has(end)) out.set(end, v * k);
  }
  return out;
}

const BOOKS = {
  'us-gaap': {
    revenue: ['RevenueFromContractWithCustomerExcludingAssessedTax', 'Revenues', 'RevenueFromContractWithCustomerIncludingAssessedTax', 'SalesRevenueNet'],
    profit: ['NetIncomeLoss', 'ProfitLoss'],
    operating: ['OperatingIncomeLoss'],
    ocf: ['NetCashProvidedByUsedInOperatingActivities', 'NetCashProvidedByUsedInOperatingActivitiesContinuingOperations'],
    capex: ['PaymentsToAcquirePropertyPlantAndEquipment', 'PaymentsToAcquireProductiveAssets'],
    cash: ['CashAndCashEquivalentsAtCarryingValue', 'CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents'],
    near: ['MarketableSecuritiesCurrent', 'ShortTermInvestments', 'AvailableForSaleSecuritiesDebtSecuritiesCurrent'],
    debt: ['LongTermDebt', 'LongTermDebtNoncurrent', 'ConvertibleNotesPayableNoncurrent', 'ConvertibleLongTermNotesPayable', 'LongTermNotesPayable'],
    shares: 'WeightedAverageNumberOfDilutedSharesOutstanding',
  },
  'ifrs-full': {
    revenue: ['Revenue', 'RevenueFromContractsWithCustomers'],
    profit: ['ProfitLossAttributableToOwnersOfParent', 'ProfitLoss'],
    operating: ['ProfitLossFromOperatingActivities'],
    ocf: ['CashFlowsFromUsedInOperatingActivities'],
    capex: ['PurchaseOfPropertyPlantAndEquipmentClassifiedAsInvestingActivities'],
    cash: ['CashAndCashEquivalents'],
    near: [],
    debt: ['Borrowings', 'LongtermBorrowings', 'NoncurrentPortionOfNoncurrentBorrowings'],
    shares: 'AdjustedWeightedAverageShares',
  },
};

export function annualHistory(facts, years = 5) {
  let best = [];
  for (const [name, T] of Object.entries(BOOKS)) {
    const book = facts[name];
    if (!book) continue;
    const m = {};
    for (const k of ['revenue', 'profit', 'operating', 'ocf', 'capex']) m[k] = full(book, T[k], 'USD', k === 'revenue'); // revenue: the largest total, not just sales under contracts
    for (const k of ['cash', 'near', 'debt']) m[k] = instant(book, T[k]);
    m.shares = splitAdjusted(book[T.shares] && book[T.shares].units && book[T.shares].units.shares);
    const get = (k, end) => (m[k].has(end) ? m[k].get(end) : null);
    const list = [...m.revenue.keys()].sort().slice(-years).map((end) => {
      const row = { end, year: Number(end.slice(0, 4)) };
      for (const k of ['revenue', 'profit', 'operating', 'ocf', 'capex', 'debt', 'shares']) row[k] = get(k, end);
      const cash = get('cash', end);
      row.cash = cash === null ? null : cash + (get('near', end) || 0);
      row.fcf = row.ocf === null ? null : row.ocf - (row.capex || 0);
      return row;
    });
    if (list.length && (!best.length || list[list.length - 1].end > best[best.length - 1].end)) best = list;
  }
  return best;
}
