// Shared data for the home page, short news and weekly recap.
import { verdictFromLabel } from './score';
import { listStocks } from './stocks';
import { getQuote } from './finnhub';
import { zoneStatus } from './format';
import { db, dbConfigured } from './db';
import { analyzeStock } from './analyze';
import { AUTO_VERSION } from './auto';
import { allNotes, needsReview } from './notes';

const DAY = 86400000;

// How far the price is above the top of the buy zone, in % (0 when inside or below).
export function zoneDistance(price, zone) {
  if (!price || !zone || !zone.high) return null;
  if (price <= zone.high) return 0;
  return ((price - zone.high) / zone.high) * 100;
}

export function daysUntil(isoDate) {
  if (!isoDate) return null;
  const today = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/New_York' }));
  const t0 = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const d = new Date(isoDate + 'T00:00:00Z').getTime();
  return Math.round((d - t0) / DAY);
}

// Verdict changes recorded by the daily analysis (sa_alert_events kind = 'verdict'), last `days` days.
export async function recentVerdictChanges(days = 3) {
  if (!dbConfigured()) return {};
  const since = new Date(Date.now() - days * DAY).toISOString();
  const rows = await db
    .select('sa_alert_events', `select=ticker,message,created_at&kind=eq.verdict&created_at=gte.${since}&order=created_at.desc`)
    .catch(() => []);
  const out = {};
  for (const r of rows) {
    if (out[r.ticker]) continue;
    const to = (r.message.match(/เปลี่ยนเป็น “([^”]+)”/) || [])[1] || null;
    const from = (r.message.match(/เดิม “([^”]+)”/) || [])[1] || null;
    out[r.ticker] = { from, to, at: r.created_at };
  }
  return out;
}

// Analyses saved before the buy zone switched to real support levels have no `levels`:
// re-analyse a few of them per page load (the daily cron also refreshes everything).
async function upgradeOld(stocks, max) {
  const old = stocks.filter((s) => !s.fallback && (!s.auto || s.auto.v !== AUTO_VERSION)).slice(0, max);
  if (!old.length) return stocks;
  const done = await Promise.all(
    old.map((s) =>
      analyzeStock(s.ticker, { stockRow: s })
        .then((r) => [s.ticker, r.auto])
        .catch(() => [s.ticker, null])
    )
  );
  const map = Object.fromEntries(done.filter(([, a]) => a));
  return stocks.map((s) => (map[s.ticker] ? { ...s, auto: map[s.ticker] } : s));
}

export async function getHomeItems({ upgrade = 0 } = {}) {
  let stocks = [];
  let error = null;
  try {
    stocks = await listStocks();
    if (upgrade) stocks = await upgradeOld(stocks, upgrade);
  } catch (e) {
    error = e.message;
  }
  const [quotes, changes, notes] = await Promise.all([Promise.all(stocks.map((s) => getQuote(s.ticker))), recentVerdictChanges(), allNotes()]);
  const items = stocks.map((s, i) => {
    const q = quotes[i];
    const a = s.auto || s.analysis || null; // automatic analysis first
    const zone = a && a.zones && a.zones.accumulate ? a.zones.accumulate : null;
    const nextEarnings = (s.auto && s.auto.basis && s.auto.basis.nextEarnings) || null;
    const days = daysUntil(nextEarnings);
    return {
      ticker: s.ticker,
      name: s.name,
      price: q ? q.price : null,
      changePct: q ? q.changePct : null,
      quoteTime: q ? q.time : null,
      verdict: a ? a.verdict : null,
      verdictLabel: a ? a.verdictLabel : null,
      zone,
      status: q && a ? zoneStatus(q.price, a.zones) : null,
      // below the support zone = support broken (not "cheaper"): no distance, flagged instead
      zoneDist: q && zone && q.price >= zone.low ? zoneDistance(q.price, zone) : null,
      broken: Boolean(q && zone && q.price < zone.low),
      freefall: Boolean(s.auto && s.auto.levels && s.auto.levels.freefall),
      trend: (s.auto && s.auto.levels && s.auto.levels.trend) || null,
      chart: (s.auto && s.auto.chart) || null,
      review: needsReview(notes[s.ticker], s.auto),
      reversal: (s.auto && s.auto.reversal) || null,
      pending: (s.auto && s.auto.pending && s.auto.pending.label) || null,
      zoneNote: (s.auto && s.auto.zoneNote) || null,
      nextEarnings: days !== null && days >= 0 ? nextEarnings : null,
      daysToEarnings: days !== null && days >= 0 ? days : null,
      // hide a change that has since been undone
      verdictChange: changes[s.ticker] && a && verdictFromLabel(changes[s.ticker].to) === a.verdict ? changes[s.ticker] : null,
      auto: Boolean(s.auto),
    };
  });
  return { stocks, items, error };
}

// One price per stock per trading day — the weekly recap compares against these.
export async function saveSnapshots(items) {
  if (!dbConfigured()) return;
  const rows = items
    .filter((i) => i.price && i.quoteTime)
    .map((i) => ({ ticker: i.ticker, day: i.quoteTime.slice(0, 10), price: i.price, verdict: i.verdict }));
  if (!rows.length) return;
  await db.upsert('sa_price_snapshots', rows).catch((e) => console.log('[snapshots]', e.message));
}

export function greetingTime() {
  const hour = Number(new Date().toLocaleString('en-US', { timeZone: 'Asia/Bangkok', hour: 'numeric', hour12: false })) % 24;
  return hour < 5 ? 'ดึกแล้วนะ' : hour < 12 ? 'อรุณสวัสดิ์!' : hour < 17 ? 'สวัสดีตอนบ่าย!' : 'สวัสดีตอนเย็น!';
}
