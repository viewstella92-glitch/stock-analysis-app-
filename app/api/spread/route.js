import { NextResponse } from 'next/server';
import { listStocks } from '@/lib/stocks';
import { getDailyBars } from '@/lib/ohlc';
import { weekly } from '@/lib/hold';
import { spread } from '@/lib/spread';
import { getProfile } from '@/lib/finnhub';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET() {
  const stocks = (await listStocks().catch(() => [])).slice(0, 40);
  const list = await Promise.all(stocks.map(async (s) => {
    const [d, p] = await Promise.all([getDailyBars(s.ticker).catch(() => null), s.auto && s.auto.industry ? null : getProfile(s.ticker).catch(() => null)]);
    return { t: s.ticker, industry: (s.auto && s.auto.industry) || (p && p.industry) || '', weeks: d ? weekly(d.bars) : [] };
  }));
  return NextResponse.json(list.length ? spread(list) : {}, { headers: { 'Cache-Control': 'private, max-age=3600' } });
}
