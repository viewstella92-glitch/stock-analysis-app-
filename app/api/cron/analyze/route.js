import { ensurePicks } from '@/lib/picks';
import { getMomentum } from '@/lib/momentum';
import { NextResponse } from 'next/server';
import { db, dbConfigured } from '@/lib/db';
import { analyzeStock } from '@/lib/analyze';
import { needsNewNarrative } from '@/lib/auto';
import { TYPES } from '@/lib/swing';
import { refreshOutlook, outlookIsOld } from '@/lib/outlook';
import { logSignals } from '@/lib/signals';
import { notify } from '@/lib/notify';
import { tradingDay } from '@/lib/stability';
import { refreshCompany, companyIsOld } from '@/lib/company';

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
      const { auto, prev, facts, verdictChanged, verdictFrom } = await analyzeStock(row.ticker, { stockRow: row, withNarrative: false, forceSave: true, nightly: true });
      // Nightly record for the accuracy page (/score), whether or not the app was opened today.
      if (auto && facts.quote && facts.quote.time) {
        await db.upsert('sa_price_snapshots', [{ ticker: row.ticker, day: tradingDay(facts.quote.time), price: auto.analyzedPrice, verdict: auto.verdict }]).catch((e) => console.log('[snapshots]', e.message));
      }
      if (auto && facts.quote && facts.quote.time) await logSignals(row.ticker, auto, tradingDay(facts.quote.time)).catch((e) => console.log('[signals]', e.message));
      // A reversal pattern just completed — or one we already announced turned out to be a false breakout.
      const p = auto && auto.reversal && auto.reversal.pattern;
      const was = prev && prev.reversal && prev.reversal.pattern;
      const same = Boolean(p && was && was.id === p.id);
      const done = p && p.state === 'confirmed' && p.age <= 3 && !(same && was.state === 'confirmed');
      const broke = p && p.state === 'failed' && same && was.state === 'confirmed';
      if (done || broke) {
        const subject = done ? `${row.ticker}: ${p.name} ยืนยันแล้ว` : `${row.ticker}: ${p.name} ทะลุหลอก`;
        const text = done
          ? `ปิดเหนือเส้นคอ $${p.neck} · วอลุ่ม ${p.volume} เท่าของปกติ${p.volume < 1.3 ? ' (ยังไม่หนุน)' : ''}`
          : `ราคาหลุดกลับลงมาใต้เส้นคอ $${p.neck} สัญญาณกลับตัวใช้ไม่ได้แล้ว`;
        const sent = await notify(['app'], subject, text, `/stock/${row.ticker}#chart`); // chart news: in the app, no push
        await db.insert('sa_alert_events', [{ ticker: row.ticker, kind: 'pattern', price: auto.analyzedPrice, message: `${subject} · ${text}`, channels: sent }]);
      }
      // It can no longer go further: a weak business and a tired chart together. At most once a month per stock.
      if (auto && auto.exit && auto.exit.k === 'sell' && prev && prev.exit && prev.exit.k !== 'sell' && prev.v === auto.v) {
        const since = new Date(Date.now() - 30 * 86400000).toISOString();
        const told = await db.select('sa_alert_events', `select=id&kind=eq.exit&ticker=eq.${encodeURIComponent(row.ticker)}&created_at=gte.${since}&limit=1`).catch(() => []);
        if (!told.length) {
          const subject = `${row.ticker}: เริ่มไปต่อไม่ได้`;
          const text = `${(TYPES[auto.exit.type] || TYPES.steady).when} · เข้าเงื่อนไขขาย ลองเปิดดูก่อนตัดสินใจ`;
          const sent = await notify(['app', 'push'], subject, text, `/stock/${row.ticker}`);
          await db.insert('sa_alert_events', [{ ticker: row.ticker, kind: 'exit', price: auto.analyzedPrice, message: `${subject} · ${text}`, channels: sent }]);
        }
      }
      // The reason to own it changed: the one alert a long-term holder needs on the phone.
      const now = auto && auto.business, old = prev && prev.business;
      const RANK = { good: 0, warn: 1, bad: 2 };
      if (now && old && prev.v === auto.v /* a new formula is not news */ && now.status in RANK && old.status in RANK && now.status !== old.status) {
        const worse = RANK[now.status] > RANK[old.status];
        const subject = worse ? `${row.ticker}: ธุรกิจเริ่มมีสัญญาณเตือน` : `${row.ticker}: ธุรกิจดูดีขึ้นกว่าเดิม`;
        const text = `${now.bad.length ? now.bad.join(' · ') : worse ? 'มีข้อที่แย่ลงในงบล่าสุด' : 'ไม่มีข้อที่แย่ชัดเจนแล้ว'} · ลองทบทวนเหตุผลที่ถือ`;
        const sent = await notify(['app', 'push'], subject, text, `/stock/${row.ticker}#hold`);
        await db.insert('sa_alert_events', [{ ticker: row.ticker, kind: 'business', price: auto.analyzedPrice, message: `${subject} · ${text}`, channels: sent }]);
      }
      // A new report arrived: say what changed. When the business status moved too, the alert above already did.
      const rv = auto && auto.review;
      if (rv && old && old.period && rv.period > old.period && prev.v === auto.v && now.status === old.status) {
        const subject = `${row.ticker}: งบใหม่ออกแล้ว ดีขึ้น ${rv.up} แย่ลง ${rv.down}`;
        const sent = await notify(['app', 'push'], subject, rv.verdict, `/stock/${row.ticker}#review`);
        await db.insert('sa_alert_events', [{ ticker: row.ticker, kind: 'review', price: auto.analyzedPrice, message: `${subject} · ${rv.verdict}`, channels: sent }]);
      }
      if (verdictChanged) {
        const subject = `${row.ticker}: คำตัดสินเปลี่ยนเป็น “${auto.verdictLabel}”`;
        const text = `เดิม “${verdictFrom}” · ${auto.summary}`;
        const sent = await notify(['app'], subject, text, `/stock/${row.ticker}`) /* price verdicts: in the app, no push */;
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

  // 2b) what the market fears and the company's own targets: every stock, newest additions first, whenever a new release is out
  const outlooks = [];
  if (left() > 28000) {
    const rows = await db.select('sa_outlook', 'select=ticker,data,checked_at').catch(() => []);
    for (const s of [...stocks].reverse()) {
      if (left() < 28000) break;
      if (!outlookIsOld(rows.find((r) => r.ticker === s.ticker))) continue;
      const r = await refreshOutlook(s.ticker).catch((e) => ({ error: e.message }));
      outlooks.push(`${s.ticker}${r.ok ? '' : ` ${r.error}`}`);
    }
  }

  // 3) spare time: one missing or month-old company explanation per run
  if (!due.length && !needAi.length) {
    const have = await db.select('sa_company', 'select=ticker,checked_at').catch(() => null);
    const next = have && stocks.find((s) => companyIsOld(have.find((h) => h.ticker === s.ticker)));
    if (next) await refreshCompany(next.ticker);
  }

  if (left() > 40000) await ensurePicks().catch((e) => console.log('[picks]', e.message)); // first run of a new month publishes its list
  if (left() > 30000) await getMomentum().catch(() => null); // so the ranking opens instantly in the morning

  return NextResponse.json({
    ok: true,
    analysed: results.length,
    remaining: due.length - results.length,
    aiWritten: written,
    outlooks,
    aiPending: needAi.filter((r) => !written.includes(r.ticker)).map((r) => r.ticker),
    results,
  });
}
