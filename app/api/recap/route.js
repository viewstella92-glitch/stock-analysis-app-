import { NextResponse } from 'next/server';
import { getHomeItems, recentVerdictChanges } from '@/lib/home';
import { getStories } from '@/lib/news';
import { db, dbConfigured } from '@/lib/db';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const DAY = 86400000;

// Weekly recap ("Wrapped" style): price moves vs our own daily snapshots, zone progress, verdicts, earnings, news mood.
export async function GET() {
  const [{ items }, weekChanges] = await Promise.all([getHomeItems(), recentVerdictChanges(7)]);
  const since = new Date(Date.now() - 10 * DAY).toISOString().slice(0, 10);
  const snaps = dbConfigured()
    ? await db.select('sa_price_snapshots', `select=ticker,day,price,verdict&day=gte.${since}&order=day.asc`).catch(() => [])
    : [];

  const moves = items
    .filter((i) => i.price)
    .map((i) => {
      const mine = snaps.filter((s) => s.ticker === i.ticker);
      // the oldest snapshot that is at least 5 days old, else the oldest one we have
      const cutoff = new Date(Date.now() - 5 * DAY).toISOString().slice(0, 10);
      const base = mine.filter((s) => s.day <= cutoff).pop() || mine[0];
      if (!base || base.day === (i.quoteTime || '').slice(0, 10)) return null;
      const from = Number(base.price);
      const pct = ((i.price - from) / from) * 100;
      const zoneThen = i.zone && i.zone.high ? Math.max(0, ((from - i.zone.high) / i.zone.high) * 100) : null;
      return {
        ticker: i.ticker,
        fromDay: base.day,
        from,
        to: i.price,
        pct,
        zoneThen,
        zoneNow: i.zoneDist,
        closer: zoneThen !== null && i.zoneDist !== null ? zoneThen - i.zoneDist : null,
      };
    })
    .filter(Boolean);

  const sorted = [...moves].sort((a, b) => b.pct - a.pct);
  const closest = moves.filter((m) => m.closer !== null && m.closer > 0).sort((a, b) => b.closer - a.closer)[0] || null;
  const days = moves.length ? Math.round((Date.now() - new Date(moves[0].fromDay + 'T00:00:00Z').getTime()) / DAY) : 0;

  let mood = { good: 0, bad: 0, neutral: 0 };
  try {
    const news = await getStories(items.map((i) => ({ ticker: i.ticker, name: i.name })));
    for (const g of news.stocks) for (const n of g.items) mood[n.mood] = (mood[n.mood] || 0) + 1;
  } catch {
    mood = null;
  }

  return NextResponse.json({
    days,
    count: items.length,
    best: sorted[0] || null,
    worst: sorted.length > 1 ? sorted[sorted.length - 1] : null,
    closest,
    moves: sorted,
    inZone: items.filter((i) => i.status === 'in' || (i.auto && i.status === 'below')).map((i) => i.ticker),
    verdictChanges: Object.entries(weekChanges).map(([ticker, c]) => ({ ticker, ...c })),
    earnings: items
      .filter((i) => i.daysToEarnings !== null && i.daysToEarnings <= 14)
      .sort((a, b) => a.daysToEarnings - b.daysToEarnings)
      .map((i) => ({ ticker: i.ticker, date: i.nextEarnings, days: i.daysToEarnings })),
    mood,
  });
}
