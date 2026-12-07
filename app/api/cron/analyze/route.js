import { NextResponse } from 'next/server';
import { db, dbConfigured } from '@/lib/db';
import { analyzeStock } from '@/lib/analyze';
import { needsNewNarrative } from '@/lib/auto';
import { notify } from '@/lib/notify';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const BUDGET = 50000; // stay inside the 60 s function limit

// Runs several times each evening (Supabase pg_cron). Each run:
//  1) re-analyses the numbers of the stocks updated longest ago first (fast, no AI), so every stock gets its turn;
//  2) with the time left, has the AI rewrite the explanation only where something changed.
// Stocks it can't reach in one run simply go first in the next run.
export async function GET(req) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  if (!dbConfigured()) return NextResponse.json({ error: 'db not configured' }, { status: 500 });

  const started = Date.now();
  const left = () => BUDGET - (Date.now() - started);
  const freshCutoff = Date.now() - 6 * 3600000; // done in an earlier run tonight → skip
  const stocks = await db.select('sa_stocks', 'select=ticker,name,auto,auto_at&order=auto_at.asc.nullsfirst');
  const due = stocks.filter((s) => !s.auto_at || new Date(s.auto_at).getTime() < freshCutoff);

  const results = [];
  // AI write-ups still owed from an earlier run go first
  const needAi = stocks.filter((s) => !due.includes(s) && s.auto && s.auto.verdict && needsNewNarrative(s.auto, s.auto.narrative));
  for (const row of due) {
    if (left() < 6000) break;
    try {
      const { auto, prev, verdictChanged } = await analyzeStock(row.ticker, { stockRow: row, withNarrative: false, forceSave: true });
      if (verdictChanged) {
        const subject = `${row.ticker}: คำตัดสินเปลี่ยนเป็น “${auto.verdictLabel}”`;
        const text = `เดิม “${prev.verdictLabel}” · ${auto.summary}`;
        const sent = await notify(['app', 'push'], subject, text, `/stock/${row.ticker}`);
        await db.insert('sa_alert_events', [{ ticker: row.ticker, kind: 'verdict', price: auto.analyzedPrice, message: `${subject} · ${text}`, channels: sent }]);
      }
      if (auto && needsNewNarrative(auto, auto.narrative)) needAi.push(row);
      results.push({ ticker: row.ticker, verdict: auto ? auto.verdict : null, changed: verdictChanged });
    } catch (e) {
      results.push({ ticker: row.ticker, error: e.message });
    }
    await sleep(1000); // Finnhub free plan: 60 calls/minute (most calls are cached)
  }

  const written = [];
  for (const row of needAi) {
    if (left() < 25000) break; // an AI call can take up to ~20 s
    try {
      const fresh = await db.select('sa_stocks', `select=ticker,name,auto&ticker=eq.${encodeURIComponent(row.ticker)}`);
      await analyzeStock(row.ticker, { stockRow: fresh[0] || row, withNarrative: true });
      written.push(row.ticker);
    } catch {}
  }

  return NextResponse.json({
    ok: true,
    analysed: results.length,
    remaining: due.length - results.length,
    aiWritten: written,
    aiPending: needAi.filter((r) => !written.includes(r.ticker)).map((r) => r.ticker),
    results,
  });
}
