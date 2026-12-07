import { NextResponse } from 'next/server';
import { db, dbConfigured } from '@/lib/db';
import { analyzeStock } from '@/lib/analyze';
import { notify } from '@/lib/notify';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Daily: re-analyse every stock; push a notification when a verdict changes.
export async function GET(req) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  if (!dbConfigured()) return NextResponse.json({ error: 'db not configured' }, { status: 500 });

  const stocks = await db.select('sa_stocks', 'select=ticker,name,auto&order=auto_at.asc.nullsfirst');
  const started = Date.now();
  const results = [];
  for (const row of stocks) {
    if (Date.now() - started > 50000) break; // stay inside the function time limit; the rest go first next run
    try {
      const { auto, prev, verdictChanged } = await analyzeStock(row.ticker, { stockRow: row, withNarrative: true });
      if (verdictChanged) {
        const subject = `${row.ticker}: คำตัดสินเปลี่ยนเป็น “${auto.verdictLabel}”`;
        const text = `เดิม “${prev.verdictLabel}” · ${auto.summary}`;
        const sent = await notify(['app', 'push'], subject, text, `/stock/${row.ticker}`);
        await db.insert('sa_alert_events', [{ ticker: row.ticker, kind: 'verdict', price: auto.analyzedPrice, message: `${subject} · ${text}`, channels: sent }]);
      }
      results.push({ ticker: row.ticker, verdict: auto ? auto.verdict : null, changed: verdictChanged });
    } catch (e) {
      results.push({ ticker: row.ticker, error: e.message });
    }
    await sleep(1500); // Finnhub free plan: 60 calls/minute
  }
  return NextResponse.json({ ok: true, results });
}
