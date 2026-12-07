export function money(v, digits = 2) {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  return '$' + Number(v).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function bigMoney(v) {
  if (v === null || v === undefined) return '—';
  const a = Math.abs(v);
  const sign = v < 0 ? '−' : '';
  if (a >= 1e9) return `${sign}$${(a / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `${sign}$${(a / 1e6).toFixed(1)}M`;
  return `${sign}$${a.toLocaleString('en-US')}`;
}

export function pct(v, digits = 1) {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  const s = v > 0 ? '+' : v < 0 ? '−' : '';
  return `${s}${Math.abs(v).toFixed(digits)}%`;
}

const TH_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

export function thMonth(i) {
  return TH_MONTHS[((i % 12) + 12) % 12];
}

export function thDate(iso, { year = true } = {}) {
  if (!iso) return '—';
  const d = new Date(iso.length <= 10 ? iso + 'T00:00:00Z' : iso);
  const s = `${d.getUTCDate()} ${TH_MONTHS[d.getUTCMonth()]}`;
  return year ? `${s} ${d.getUTCFullYear()}` : s;
}

export function thTime(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' });
}

export function zoneStatus(price, zones) {
  if (!price || !zones) return null;
  const acc = zones.accumulate;
  if (acc && price >= acc.low && price <= acc.high) return 'in';
  if (acc && price > acc.high) return 'above';
  if (acc && price < acc.low) return 'below';
  return null;
}

// "วันนี้" only when the quote is from today's US session; otherwise the session date, e.g. "ศ. 4 ธ.ค.".
const TH_DAY = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
export function quoteDay(iso) {
  if (!iso) return 'วันนี้';
  const ny = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  const q = ny(iso);
  if (q === ny(Date.now())) return 'วันนี้';
  const d = new Date(q + 'T12:00:00Z');
  return `${TH_DAY[d.getUTCDay()]} ${d.getUTCDate()} ${TH_MONTHS[d.getUTCMonth()]}`;
}
