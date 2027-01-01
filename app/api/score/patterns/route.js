import { NextResponse } from 'next/server';
import { unstable_cache } from 'next/cache';
import { getLongBars } from '@/lib/ohlc';
import { UNIVERSE, proofHits, summarizeProof } from '@/lib/proof';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

async function run() {
  const spy = await getLongBars('SPY');
  if (!spy) throw new Error('no market data');
  const hits = [];
  let stocks = 0;
  for (let i = 0; i < UNIVERSE.length; i += 12) {
    const lists = await Promise.all(UNIVERSE.slice(i, i + 12).map((t) => getLongBars(t)));
    for (const o of lists) {
      if (!o) continue;
      stocks += 1;
      hits.push(...proofHits(o.lastOpen ? o.bars.slice(0, -1) : o.bars, spy.bars));
    }
  }
  if (stocks < 30) throw new Error('too few stocks');
  return { ...summarizeProof(hits), stocks };
}

// Heavy and slow-moving: recomputed once a week.
export async function GET() {
  try {
    const week = Math.floor(Date.now() / 604800000);
    return NextResponse.json(await unstable_cache(run, ['pattern-proof-1', String(week)], { revalidate: 1209600 })());
  } catch (e) {
    console.log('[patterns]', e.message);
    return NextResponse.json({ error: 'ทดสอบย้อนหลังไม่ได้ ลองใหม่ภายหลัง' }, { status: 502 });
  }
}
