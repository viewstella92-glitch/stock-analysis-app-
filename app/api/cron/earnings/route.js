import { NextResponse } from 'next/server';
import { db, dbConfigured } from '@/lib/db';
import { getEarningsInfo } from '@/lib/earnings';
import { notify } from '@/lib/notify';
import { getNote } from '@/lib/notes';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const DAY = 86400000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pct = (v) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}%`;

async function sentRecently(ticker, kind, days) {
  const since = new Date(Date.now() - days * DAY).toISOString();
  const rows = await db.select('sa_alert_events', `select=id&ticker=eq.${encodeURIComponent(ticker)}&kind=eq.${kind}&created_at=gte.${since}&limit=1`).catch(() => []);
  return rows.length > 0;
}

// Runs a few times a day: "earnings soon" reminder (with a nudge to guess) and the result reveal.
export async function GET(req) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  if (!dbConfigured()) return NextResponse.json({ error: 'db not configured' }, { status: 500 });

  const stocks = await db.select('sa_stocks', 'select=ticker,auto');
  const today = new Date().toISOString().slice(0, 10);
  const soonCut = new Date(Date.now() + 2 * DAY).toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 2 * DAY).toISOString().slice(0, 10);
  const guesses = await db.select('sa_earnings_guesses', 'select=ticker,report_date,guess,result,notified&notified=eq.false').catch(() => []);

  // Only look up stocks with a report around now (saves Finnhub calls).
  const relevant = stocks.filter((s) => {
    const d = s.auto && s.auto.basis && s.auto.basis.nextEarnings;
    return (d && d >= yesterday && d <= soonCut) || guesses.some((g) => g.ticker === s.ticker);
  });

  const started = Date.now();
  const out = [];
  for (const s of relevant) {
    if (Date.now() - started > 45000) break;
    const info = await getEarningsInfo(s.ticker).catch(() => null);
    if (!info) continue;
    const url = `/stock/${s.ticker}#earnings`;

    // 1) Reminder: report within ~30 hours
    if (info.next && new Date(info.next.at).getTime() - Date.now() < 30 * 3600000 && new Date(info.next.at).getTime() > Date.now()) {
      if (!(await sentRecently(s.ticker, 'earnings_soon', 3))) {
        const g = guesses.find((x) => x.ticker === s.ticker && x.report_date === info.next.date);
        const subject = `📅 ${s.ticker} ประกาศงบ${info.next.date === today ? 'วันนี้' : 'พรุ่งนี้'} ${info.next.hourTh}`;
        const text = `ตลาดคาด EPS $${info.next.epsEstimate ?? '—'}${info.stats.streak >= 2 && info.stats.streakKind ? ` · ชนะคาดติดกัน ${info.stats.streak} รอบ` : ''} · ${g ? `คุณทาย${g.guess === 'beat' ? 'ชนะคาด 👍' : 'พลาดคาด 😬'} ลุ้นกัน!` : 'ทายผลก่อนงบออกได้เลย 🎯'}`;
        const sent = await notify(['app', 'push'], subject, text, url);
        await db.insert('sa_alert_events', [{ ticker: s.ticker, kind: 'earnings_soon', message: `${subject} · ${text}`, channels: sent }]);
        out.push({ ticker: s.ticker, sent: 'soon' });
      }
    }

    // 2) Result: newest report with real numbers, within the last 2 days
    const last = info.past.find((e) => e.date && !e.estimatedDate);
    if (last && last.beat !== null && last.date >= yesterday && !(await sentRecently(s.ticker, 'earnings_result', 5))) {
      const g = info.guess && info.guess.report_date === last.date ? info.guess : null;
      const subject = `${last.beat ? '✅' : '❌'} ${s.ticker} งบ${last.beat ? 'ชนะคาด' : 'พลาดคาด'}${last.surprisePct !== null ? ` ${pct(last.surprisePct)}` : ''}`;
      const verdict = g ? (g.guess === g.result ? ' · คุณทายถูก! 🎉' : ' · รอบนี้ทายพลาด 😅') : '';
      const text = `EPS $${last.epsActual} vs คาด $${last.epsEstimate}${last.move !== null ? ` · ราคา ${pct(last.move)}` : ''}${verdict}${(await getNote(s.ticker)) ? ' · กลับมาทบทวนเหตุผลที่จดไว้' : ''}`;
      const sent = await notify(['app', 'push'], subject, text, url);
      await db.insert('sa_alert_events', [{ ticker: s.ticker, kind: 'earnings_result', message: `${subject} · ${text}`, channels: sent }]);
      if (g) await db.update('sa_earnings_guesses', `ticker=eq.${encodeURIComponent(s.ticker)}&report_date=eq.${g.report_date}`, { notified: true });
      out.push({ ticker: s.ticker, sent: 'result' });
    }
    await sleep(800);
  }
  return NextResponse.json({ ok: true, checked: relevant.length, sent: out });
}
