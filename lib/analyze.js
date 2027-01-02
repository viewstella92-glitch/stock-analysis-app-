// Ties facts → automatic analysis → (optional) AI write-up → saved in sa_stocks.auto.
import { db, dbConfigured } from './db';
import { getStockFacts } from './facts';
import { computeAuto, needsNewNarrative } from './auto';
import { writeNarrative, aiConfigured } from './ai';
import { getNews } from './finnhub';
import { getOutlook } from './outlook';
import { settleVerdict, tradingDay } from './stability';

const HOUR = 3600000;

// Save only when something meaningful changed, or every 6 hours, to keep writes low.
function shouldSave(prev, next) {
  if (!prev) return true;
  if (prev.v !== next.v) return true; // analysis method changed
  if (prev.verdict !== next.verdict) return true;
  const a = prev.zones && prev.zones.accumulate;
  const b = next.zones && next.zones.accumulate;
  if (!a !== !b || (a && b && (a.low !== b.low || a.high !== b.high)) || a?.source !== b?.source) return true;
  if (JSON.stringify([prev.swing, prev.guide]) !== JSON.stringify([next.swing, next.guide])) return true;
  return Date.now() - new Date(prev.computedAt).getTime() > 6 * HOUR;
}

// facts: pass them in when the caller already fetched them (stock page).
export async function analyzeStock(ticker, { stockRow, facts, withNarrative = false, forceSave = false, nightly = false } = {}) {
  const t0 = Date.now();
  const f = facts || (await getStockFacts(ticker));
  console.log('[analyze]', ticker, 'facts in', Date.now() - t0, 'ms');
  const auto = computeAuto(f, stockRow && stockRow.auto);
  if (!auto) return { facts: f, auto: null, changed: false };
  const prev = stockRow && stockRow.auto;
  const ol = await getOutlook(ticker);
  const g = ol && ol.data && ol.data.guide;
  auto.guide = g ? { dir: g.dir, text: g.text, filed: ol.data.filed } : null;
  if (auto.guide && auto.exit) {
    if (g.dir === 'down' && auto.exit.k === 'keep') auto.exit.k = 'watch'; // the company itself expects less: look closer, not a reason to sell alone
  }
  const { changed: verdictChanged, from } = settleVerdict(auto, prev, { nightly, day: tradingDay(f.quote && f.quote.time) });
  if (prev && prev.narrative) auto.narrative = prev.narrative;

  if (withNarrative && aiConfigured() && needsNewNarrative(auto, prev && prev.narrative)) {
    const news = await getNews(ticker);
    console.log('[analyze]', ticker, 'news in', Date.now() - t0, 'ms');
    const n = await writeNarrative({ ticker, name: (stockRow && stockRow.name) || (f.profile && f.profile.name), auto, facts: f, news });
    if (n && !n.error) auto.narrative = n;
    else if (n && n.error) auto.narrativeError = n.error;
    console.log('[analyze]', ticker, 'narrative', n && n.error ? 'error: ' + n.error : 'ok', 'at', Date.now() - t0, 'ms');
  }

  if (dbConfigured() && (withNarrative || forceSave || shouldSave(prev, auto))) {
    await db.update('sa_stocks', `ticker=eq.${encodeURIComponent(ticker)}`, { auto, auto_at: auto.computedAt }).catch(() => {});
  }
  return { facts: f, auto, prev, verdictChanged, verdictFrom: from };
}
