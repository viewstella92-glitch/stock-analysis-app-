import { NextResponse } from 'next/server';
import { getDailyBars } from '@/lib/ohlc';
import { getQuote } from '@/lib/finnhub';
import { computeLevels } from '@/lib/support';
import { analyzeChart } from '@/lib/chart';

export const dynamic = 'force-dynamic';

// Support/resistance for one stock, straight from the price history (for checking the numbers).
export async function GET(_req, { params }) {
  const t = params.ticker.toUpperCase();
  const [ohlc, quote] = await Promise.all([getDailyBars(t), getQuote(t)]);
  if (!ohlc) return NextResponse.json({ error: 'ดึงราคาย้อนหลังไม่ได้' }, { status: 502 });
  const price = quote ? quote.price : ohlc.bars[ohlc.bars.length - 1].close;
  const levels = computeLevels(ohlc.bars, price, ohlc.source);
  return NextResponse.json({ ticker: t, price, bars: ohlc.bars.length, from: ohlc.bars[0].date, to: ohlc.bars[ohlc.bars.length - 1].date, levels, chart: analyzeChart(ohlc.lastOpen ? ohlc.bars.slice(0, -1) : ohlc.bars, levels) });
}
