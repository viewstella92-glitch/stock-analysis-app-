import { getQuote, getProfile, getMetrics, getNextEarnings, getEarningsHistory, getRecommendation } from './finnhub';
import { getSecFundamentals } from './sec';
import { getDailyBars } from './ohlc';
import { computeLevels } from './support';

const DAY = 86400000;

// Everything factual about a stock, each value tagged with where it came from.
export async function getStockFacts(ticker) {
  const [quote, profile, metrics, earnings, sec, ohlc, earningsHistory, recommendation] = await Promise.all([
    getQuote(ticker),
    getProfile(ticker),
    getMetrics(ticker),
    getNextEarnings(ticker),
    getSecFundamentals(ticker),
    getDailyBars(ticker),
    getEarningsHistory(ticker),
    getRecommendation(ticker),
  ]);

  // SEC data lags when a new quarter was reported but its filing isn't in the XBRL feed yet.
  if (sec && sec.period) sec.stale = Date.now() - new Date(sec.period).getTime() > 110 * DAY;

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

  // Chart + support/resistance come from the same daily bars (Yahoo Finance, free).
  const history = ohlc ? ohlc.bars.map((b) => ({ date: b.date, close: b.close })) : null;
  const levels = ohlc && quote ? computeLevels(ohlc.bars, quote.price, ohlc.source) : null;

  return { ticker, quote, profile, metrics, earnings, sec, pe, epsTTM, history, historySource: ohlc ? ohlc.source : null, levels, earningsHistory, recommendation, fetchedAt: new Date().toISOString() };
}
