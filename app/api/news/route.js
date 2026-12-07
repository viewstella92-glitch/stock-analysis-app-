import { NextResponse } from 'next/server';
import { getHomeItems } from '@/lib/home';
import { getStories } from '@/lib/news';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Short news for the home page stories bar.
export async function GET() {
  const { items } = await getHomeItems();
  const data = await getStories(items.map((i) => ({ ticker: i.ticker, name: i.name })));
  const byTicker = Object.fromEntries(items.map((i) => [i.ticker, i]));
  const stocks = data.stocks.map((g) => {
    const it = byTicker[g.ticker] || {};
    const inZone = it.status === 'in';
    const near = inZone || (it.zoneDist !== null && it.zoneDist !== undefined && it.zoneDist <= 8);
    return {
      ...g,
      name: it.name || null,
      price: it.price ?? null,
      changePct: it.changePct ?? null,
      zone: it.zone || null,
      zoneDist: it.zoneDist ?? null,
      inZone,
      broken: Boolean(it.broken || it.freefall),
      downtrend: it.trend === 'down',
      quoteTime: it.quoteTime || null,
      nearZone: near,
    };
  });
  return NextResponse.json({ stocks, market: data.market, generatedAt: data.generatedAt });
}
