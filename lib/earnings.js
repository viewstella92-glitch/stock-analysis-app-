// Earnings: next report (date, before/after market), past reports (EPS vs estimate),
// how the price reacted the day after, and the "ทายผลงบ" guessing game.
import { getDailyBars } from './ohlc';
import { db, dbConfigured } from './db';

const DAY = 86400000;
const HOUR_TH = { bmo: 'ก่อนตลาดเปิด', amc: 'หลังตลาดปิด', dmh: 'ระหว่างวัน' };

async function finnhubCalendar(symbol, from, to) {
  const key = process.env.FINNHUB_API_KEY;
  if (!key) return [];
  const qs = new URLSearchParams({ symbol, from, to, token: key.trim() });
  try {
    const res = await fetch(`https://finnhub.io/api/v1/calendar/earnings?${qs}`, { next: { revalidate: 10800 }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return [];
    const d = await res.json();
    return ((d && d.earningsCalendar) || []).filter((e) => e.symbol === symbol && e.date);
  } catch {
    return [];
  }
}

async function finnhubEarnings(symbol) {
  const key = process.env.FINNHUB_API_KEY;
  if (!key) return [];
  try {
    const res = await fetch(`https://finnhub.io/api/v1/stock/earnings?symbol=${encodeURIComponent(symbol)}&token=${key.trim()}`, { next: { revalidate: 21600 }, signal: AbortSignal.timeout(8000) });
    const d = res.ok ? await res.json() : [];
    return Array.isArray(d) ? d : [];
  } catch {
    return [];
  }
}

// New York wall-clock time → UTC ISO (handles daylight saving).
export function nyToUtc(dateStr, hh, mm = 0) {
  const guess = new Date(`${dateStr}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00Z`);
  const off = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', timeZoneName: 'shortOffset' })
    .formatToParts(guess)
    .find((p) => p.type === 'timeZoneName').value; // e.g. "GMT-5"
  const h = Number((off.match(/GMT([+-]\d+)/) || [])[1] || -5);
  return new Date(guess.getTime() - h * 3600000).toISOString();
}

function reportTime(date, hour) {
  if (hour === 'bmo') return nyToUtc(date, 8, 0);
  if (hour === 'amc') return nyToUtc(date, 16, 5);
  return nyToUtc(date, 12, 0);
}

// Price move caused by a report: before-open → that day vs the previous close; after-close → next day vs that day.
function reaction(bars, date, hour) {
  if (!bars || !bars.length) return null;
  const i = bars.findIndex((b) => b.date >= date);
  if (i < 0) return null;
  if (hour === 'bmo' || hour === 'dmh') {
    if (bars[i].date !== date || i === 0) return null;
    return ((bars[i].close - bars[i - 1].close) / bars[i - 1].close) * 100;
  }
  const j = bars[i].date === date ? i : i - 1;
  if (j < 0 || j + 1 >= bars.length) return null;
  return ((bars[j + 1].close - bars[j].close) / bars[j].close) * 100;
}

const quarterLabel = (e) => (e.quarter && e.year ? `Q${e.quarter}/${String(e.year).slice(2)}` : e.date.slice(0, 7));

export async function getEarningsInfo(symbol, { withGuess = true } = {}) {
  const today = new Date().toISOString().slice(0, 10);
  const from = new Date(Date.now() - 760 * DAY).toISOString().slice(0, 10);
  const to = new Date(Date.now() + 200 * DAY).toISOString().slice(0, 10);
  const [cal, hist, ohlc] = await Promise.all([finnhubCalendar(symbol, from, to), finnhubEarnings(symbol), getDailyBars(symbol)]);
  const bars = ohlc ? ohlc.bars : null;

  const upcoming = cal.filter((e) => e.date >= today && (e.epsActual === null || e.epsActual === undefined)).sort((a, b) => a.date.localeCompare(b.date))[0] || null;

  // Past reports: EPS vs estimate from /stock/earnings (last ~4 quarters), report dates from the calendar
  // (free plan: only the last month or so). For older quarters the report day is estimated as the
  // clear volume spike (≥ 2x normal) 10–60 days after the quarter ended (earnings days trade far more shares).
  const calPast = cal.filter((e) => e.epsActual !== null && e.epsActual !== undefined && e.date <= today);
  const byQ = (y, q) => calPast.find((c) => Number(c.year) === Number(y) && Number(c.quarter) === Number(q));
  let past = hist
    .filter((e) => e.actual !== null && e.actual !== undefined)
    .sort((a, b) => b.period.localeCompare(a.period))
    .map((e) => {
      const c = byQ(e.year, e.quarter);
      return {
        date: c ? c.date : null,
        hour: c ? c.hour || null : null,
        period: e.period,
        label: `Q${e.quarter}/${String(e.year).slice(2)}`,
        epsActual: e.actual,
        epsEstimate: e.estimate ?? (c ? c.epsEstimate : null),
        revenueActual: c ? c.revenueActual || null : null,
        revenueEstimate: c ? c.revenueEstimate || null : null,
        estimatedDate: false,
      };
    });
  // calendar reports not (yet) in /stock/earnings
  for (const c of calPast) {
    if (!past.some((p) => p.date === c.date)) {
      past.push({ date: c.date, hour: c.hour || null, period: null, label: quarterLabel(c), epsActual: c.epsActual, epsEstimate: c.epsEstimate, revenueActual: c.revenueActual || null, revenueEstimate: c.revenueEstimate || null, estimatedDate: false });
    }
  }
  past.sort((a, b) => (b.date || b.period || '').localeCompare(a.date || a.period || ''));
  if (bars) {
    for (const e of past) {
      if (e.date || !e.period) continue;
      const lo = new Date(new Date(e.period).getTime() + 10 * DAY).toISOString().slice(0, 10);
      const hi = new Date(new Date(e.period).getTime() + 60 * DAY).toISOString().slice(0, 10);
      let best = -1;
      const vols = [];
      for (let i = 1; i < bars.length; i++) {
        if (bars[i].date < lo || bars[i].date > hi) continue;
        vols.push(bars[i].volume);
        if (best < 0 || bars[i].volume > bars[best].volume) best = i;
      }
      vols.sort((x, y) => x - y);
      const median = vols.length ? vols[Math.floor(vols.length / 2)] : 0;
      // Only trust a clear spike (earnings days usually trade 2–5x normal volume); otherwise show no date.
      if (best > 0 && median > 0 && bars[best].volume >= 2 * median) {
        e.date = bars[best].date;
        e.hour = 'bmo'; // the spike day is the reaction day: compare with the close before it
        e.estimatedDate = true;
      }
    }
  }
  const datesKnown = past.some((e) => e.date && !e.estimatedDate);
  past = past.slice(0, 8).map((e) => {
    const hasEst = e.epsEstimate !== null && e.epsEstimate !== undefined;
    const beat = hasEst ? e.epsActual >= e.epsEstimate : null;
    const surprisePct = hasEst && e.epsEstimate !== 0 ? ((e.epsActual - e.epsEstimate) / Math.abs(e.epsEstimate)) * 100 : null;
    const move = e.date ? reaction(bars, e.date, e.hour) : null;
    return { ...e, beat, surprisePct, move };
  });

  let streak = 0;
  const streakKind = past[0] ? past[0].beat : null;
  for (const e of past) {
    if (e.beat === null || e.beat !== streakKind) break;
    streak += 1;
  }
  const rated = past.filter((e) => e.beat !== null);
  const moves = past.map((e) => e.move).filter((m) => m !== null && isFinite(m));
  const stats = {
    beats: rated.filter((e) => e.beat).length,
    total: rated.length,
    streak,
    streakKind,
    avgMove: moves.length ? moves.reduce((s, m) => s + Math.abs(m), 0) / moves.length : null,
    upAfter: moves.filter((m) => m > 0).length,
    moveCount: moves.length,
    biggest: moves.length ? moves.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a)) : null,
  };

  const next = upcoming
    ? {
        date: upcoming.date,
        hour: upcoming.hour || null,
        hourTh: HOUR_TH[upcoming.hour] || 'ยังไม่ระบุเวลา',
        at: reportTime(upcoming.date, upcoming.hour),
        epsEstimate: upcoming.epsEstimate ?? null,
        revenueEstimate: upcoming.revenueEstimate ?? null,
        label: quarterLabel(upcoming),
      }
    : null;

  let guess = null;
  if (withGuess && dbConfigured()) {
    guess = await resolveAndGetGuess(symbol, next, past, datesKnown).catch(() => null);
  }
  return { symbol, next, past, stats, datesKnown, guess, source: 'Finnhub' };
}

// The open guess for the next report, or the latest resolved one (so the reveal can be shown).
async function resolveAndGetGuess(symbol, next, past, datesKnown) {
  const rows = await db.select('sa_earnings_guesses', `select=*&ticker=eq.${encodeURIComponent(symbol)}&order=report_date.desc&limit=4`);
  for (const g of rows) {
    if (g.result) continue;
    const rep = past.find((e) => e.date === g.report_date && !e.estimatedDate);
    if (rep && rep.beat !== null) {
      const patch = { result: rep.beat ? 'beat' : 'miss', eps_actual: rep.epsActual, eps_estimate: rep.epsEstimate, surprise_pct: rep.surprisePct, resolved_at: new Date().toISOString() };
      await db.update('sa_earnings_guesses', `ticker=eq.${encodeURIComponent(symbol)}&report_date=eq.${g.report_date}`, patch);
      Object.assign(g, patch);
    }
  }
  const open = next ? rows.find((g) => g.report_date === next.date) : null;
  if (open) return open;
  const today = new Date().toISOString().slice(0, 10);
  const pending = rows.find((g) => !g.result && g.report_date <= today);
  if (pending) return { ...pending, pending: true };
  const recent = rows.find((g) => g.result && Date.now() - new Date(g.resolved_at).getTime() < 10 * DAY);
  return recent || null;
}

export async function guessScore() {
  if (!dbConfigured()) return null;
  const rows = await db.select('sa_earnings_guesses', 'select=ticker,report_date,guess,result&result=not.is.null&order=report_date.desc&limit=200').catch(() => []);
  if (!rows.length) return { right: 0, total: 0, streak: 0 };
  const right = rows.filter((r) => r.guess === r.result).length;
  let streak = 0;
  for (const r of rows) {
    if (r.guess !== r.result) break;
    streak += 1;
  }
  return { right, total: rows.length, streak };
}

export async function openGuesses() {
  if (!dbConfigured()) return {};
  const today = new Date().toISOString().slice(0, 10);
  const rows = await db.select('sa_earnings_guesses', `select=ticker,report_date,guess&report_date=gte.${today}`).catch(() => []);
  return Object.fromEntries(rows.map((r) => [r.ticker, r]));
}
