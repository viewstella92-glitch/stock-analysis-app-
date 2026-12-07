import { getQuote, getProfile, getMetrics, getNextEarnings } from './finnhub';
import { getSecFundamentals } from './sec';
import { getDailyCloses } from './history';

export async function getStockFacts(ticker, { withHistory = true } = {}) {
  const [quote, profile, metrics, earnings, sec, history] = await Promise.all([
    getQuote(ticker),
    getProfile(ticker),
    getMetrics(ticker),
    getNextEarnings(ticker),
    getSecFundamentals(ticker),
    withHistory ? getDailyCloses(ticker) : Promise.resolve(null),
  ]);

  let pe = null;
  if (quote && sec && sec.epsTTM && sec.epsTTM > 0) {
    const peSec = quote.price / sec.epsTTM;
    const peFh = metrics && metrics.peTTM;
    const diff = peFh ? Math.abs(peSec - peFh) / peFh : null;
    pe = {
      val: peSec,
      source: 'คำนวณ: ราคา ÷ EPS 4 ไตรมาส (SEC)',
      check: peFh ? { other: peFh, otherSource: 'Finnhub', ok: diff <= 0.07 } : null,
    };
  } else if (metrics && metrics.peTTM) {
    pe = { val: metrics.peTTM, source: 'Finnhub', check: null };
  }

  return { ticker, quote, profile, metrics, earnings, sec, pe, history, fetchedAt: new Date().toISOString() };
}
