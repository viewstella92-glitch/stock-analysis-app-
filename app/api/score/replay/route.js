import { NextResponse } from 'next/server';
import { unstable_cache } from 'next/cache';
import { listStocks } from '@/lib/stocks';
import { getDailyBars } from '@/lib/ohlc';
import { replay, summarizeReplay } from '@/lib/score';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

async function run(tickers) {
  const [spy, ...lists] = await Promise.all(['SPY', ...tickers].map((t) => getDailyBars(t)));
  if (!spy) throw new Error('no market data');
  const trim = (o) => (o.lastOpen ? o.bars.slice(0, -1) : o.bars);
  const market = trim(spy);
  const hits = [];
  let used = 0;
  tickers.forEach((t, i) => {
    if (!lists[i]) return;
    const h = replay(t, trim(lists[i]), market);
    if (h.length) used += 1;
    hits.push(...h);
  });
  return { ...summarizeReplay(hits), stocks: used, skipped: tickers.length - used, to: market[market.length - 1].date };
}

// Chart rules replayed over ~2 years for the stocks on the list. Heavy, so the result is kept for the day.
export async function GET() {
  try {
    const tickers = (await listStocks()).map((s) => s.ticker).sort();
    const day = new Date().toISOString().slice(0, 10);
    const data = await unstable_cache(() => run(tickers), ['score-replay-1', day, tickers.join(',')], { revalidate: 172800 })();
    return NextResponse.json(data);
  } catch (e) {
    return NextResponse.json({ error: 'ย้อนทดสอบไม่ได้ ลองใหม่ภายหลัง' }, { status: 502 });
  }
}
