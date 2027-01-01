import { NextResponse } from 'next/server';
import { unstable_cache } from 'next/cache';
import { getLongBars } from '@/lib/ohlc';
import { getRawFacts } from '@/lib/sec';
import { VALUE_UNIVERSE, pickFacts, valueHits, summarizeValue } from '@/lib/valueproof';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

async function run() {
  const spy = await getLongBars('SPY', '10y');
  if (!spy) throw new Error('no market data');
  const hits = [];
  let stocks = 0;
  const t0 = Date.now();
  for (let i = 0; i < VALUE_UNIVERSE.length; i += 5) { // 5 at a time: SEC allows 10 requests a second
    if (Date.now() - t0 > 240000) break;
    await Promise.all(VALUE_UNIVERSE.slice(i, i + 5).map(async (t) => {
      const [bars, facts] = await Promise.all([getLongBars(t, '10y'), getRawFacts(t)]);
      if (!bars || !facts) return;
      const h = valueHits(bars.lastOpen ? bars.bars.slice(0, -1) : bars.bars, pickFacts(facts, bars.splits), spy.bars);
      if (h.length) stocks += 1;
      hits.push(...h);
    }));
  }
  if (stocks < 40) throw new Error(`too few stocks (${stocks})`);
  return { ...summarizeValue(hits), stocks };
}

// Very heavy and slow-moving: recomputed every 4 weeks.
export async function GET() {
  try {
    const slot = Math.floor(Date.now() / 2419200000);
    return NextResponse.json(await unstable_cache(run, ['value-proof-1', String(slot)], { revalidate: 4838400 })());
  } catch (e) {
    console.log('[value-proof]', e.message);
    return NextResponse.json({ error: 'ทดสอบย้อนหลังไม่ได้ ลองใหม่ภายหลัง' }, { status: 502 });
  }
}
