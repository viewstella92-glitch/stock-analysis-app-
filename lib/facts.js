import { getQuote, getProfile, getMetrics, getNextEarnings, getEarningsHistory, getRecommendation, getPeers, getPeerMetric } from './finnhub';
import { getSecFundamentals } from './sec';
import { getDailyBars, getYearsOfBars } from './ohlc';
import { weekly } from './hold';
import { computeLevels } from './support';
import { analyzeChart } from './chart';

const DAY = 86400000;

const round = (v) => Math.round(v * 100) / 100;

// US companies report every ~91 days and at most ~75-90 days after a quarter ends. A "next" date more than
// 175 days after the last reported quarter means the calendar skipped one (e.g. LULU: June listed, March missing).
export function looksSkipped(nextDate, sec, history) {
  const secEnd = sec && sec.period ? new Date(sec.period).getTime() : null;
  const fhEnd = history && history[0] && history[0].period ? new Date(history[0].period).getTime() : null;
  // Finnhub labels quarters by calendar quarter-end, so trust it over SEC only when it's clearly a newer quarter.
  const last = secEnd && !(fhEnd && fhEnd - secEnd >= 80 * DAY) ? secEnd : fhEnd;
  if (!last || !nextDate) return false;
  return new Date(nextDate).getTime() - last > 175 * DAY;
}

// Everything factual about a stock, each value tagged with where it came from.
export async function getStockFacts(ticker) {
  let [quote, profile, metrics, earnings, sec, ohlc, earningsHistory, recommendation, peers, five] = await Promise.all([
    getQuote(ticker),
    getProfile(ticker),
    getMetrics(ticker),
    getNextEarnings(ticker),
    getSecFundamentals(ticker),
    getDailyBars(ticker),
    getEarningsHistory(ticker),
    getRecommendation(ticker),
    getPeerGroup(ticker),
    getYearsOfBars(ticker, 5).catch(() => null),
  ]);

  // Backup when Finnhub's metrics are missing: the 52-week range from the daily price bars.
  if (!metrics && ohlc && ohlc.bars.length) {
    const cutoff = new Date(Date.now() - 365 * DAY).toISOString().slice(0, 10);
    const year = ohlc.bars.filter((b) => b.date >= cutoff);
    if (year.length) {
      metrics = { high52: Math.max(...year.map((b) => b.high)), low52: Math.min(...year.map((b) => b.low)), peSeries: [], source: ohlc.source };
    }
  }

  // SEC data lags when a new quarter was reported but its filing isn't in the XBRL feed yet.
  if (sec && sec.period) sec.stale = Date.now() - new Date(sec.period).getTime() > 110 * DAY;

  if (earnings) earnings.unconfirmed = looksSkipped(earnings.date, sec, earningsHistory);

  let pe = null;
  let epsTTM = null;
  if (quote && sec && !sec.stale && sec.epsTTM && sec.epsTTM > 0) {
    const peSec = quote.price / sec.epsTTM;
    const peFh = metrics && metrics.peTTM;
    const diff = peFh ? Math.abs(peSec - peFh) / peFh : null;
    epsTTM = { val: sec.epsTTM, source: 'SEC (EPS 4 ไตรมาส)' };
    pe = {
      val: peSec,
      source: 'คำนวณ: ราคา ÷ EPS 4 ไตรมาส (SEC)',
      check: peFh ? { other: peFh, otherSource: 'Finnhub', ok: diff <= 0.07 } : null,
    };
  } else if (metrics && metrics.peTTM) {
    pe = {
      val: metrics.peTTM,
      source: sec && sec.stale ? 'Finnhub (ใหม่กว่างบใน SEC)' : 'Finnhub',
      check: null,
    };
    if (metrics.epsTTM) epsTTM = { val: metrics.epsTTM, source: 'Finnhub' };
    else if (quote) epsTTM = { val: quote.price / metrics.peTTM, source: 'Finnhub' };
  }

  // Leave out gains that will not come again, otherwise the price looks cheaper than it is.
  const one = sec && !sec.stale && sec.oneOff;
  if (one && pe && epsTTM) {
    pe = { val: pe.val / one.share, source: 'ราคา ÷ กำไร 4 ไตรมาส ตัดกำไรพิเศษครั้งเดียวออกโดยประมาณ', check: null, raw: pe.val };
    epsTTM = { val: epsTTM.val * one.share, source: 'SEC ตัดกำไรพิเศษออกโดยประมาณ' };
  }

  // Chart + support/resistance come from the same daily bars (Yahoo Finance, free).
  const history = ohlc ? ohlc.bars.map((b) => ({ date: b.date, open: round(b.open), high: round(b.high), low: round(b.low), close: round(b.close), volume: b.volume })) : null;
  const levels = ohlc && quote ? computeLevels(ohlc.bars, quote.price, ohlc.source) : null;
  // The buy, add and target prices use the big levels: weekly bars of the last 5 years (a young stock uses what it has).
  const weeks = five ? weekly(five.bars) : null;
  const big = weeks && quote ? computeLevels(weeks, quote.price, five.source) : null;
  if (levels && big) levels.swing = big.swing;
  const chart = ohlc ? analyzeChart(ohlc.lastOpen ? ohlc.bars.slice(0, -1) : ohlc.bars, levels) : null;

  return { ticker, quote, profile, metrics, earnings, sec, pe, epsTTM, history, historySource: ohlc ? ohlc.source : null, weeks: weeks ? weeks.slice(-157).map((w) => round(w.close)) : null, levels, chart, earningsHistory, recommendation, peers, fetchedAt: new Date().toISOString() };
}

// Up to 5 companies from the same industry with their valuation multiples (cached for a day).
async function getPeerGroup(ticker) {
  try {
    const symbols = (await getPeers(ticker)).slice(0, 5);
    if (!symbols.length) return null;
    const list = (await Promise.all(symbols.map((s) => getPeerMetric(s).catch(() => null)))).filter(Boolean);
    return list.length ? { list, source: 'Finnhub' } : null;
  } catch {
    return null;
  }
}
