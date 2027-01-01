import { NextResponse } from 'next/server';
import { unstable_cache } from 'next/cache';
import { getYearsOfBars } from '@/lib/ohlc';
import { getRawFacts } from '@/lib/sec';
import { EDGE_UNIVERSE, FUNDS, edgeFacts, runEdge, fundResult } from '@/lib/edge';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;
const done = (d) => (d.lastOpen ? d.bars.slice(0, -1) : d.bars).filter((b) => b.adj);

async function run() {
  const t0 = Date.now();
  const spyRaw = await getYearsOfBars('SPY', 15);
  if (!spyRaw) throw new Error('no market data');
  const spy = done(spyRaw);
  const stocks = [];
  for (let i = 0; i < EDGE_UNIVERSE.length; i += 6) { // SEC allows 10 requests a second
    if (Date.now() - t0 > 220000) break;
    await Promise.all(EDGE_UNIVERSE.slice(i, i + 6).map(async (t) => {
      const [d, facts] = await Promise.all([getYearsOfBars(t, 15), getRawFacts(t).catch(() => null)]);
      if (d) stocks.push({ t, bars: done(d).map(({ date, close, adj }) => ({ date, close, adj })), f: facts ? edgeFacts(facts, d.splits) : null });
    }));
  }
  if (stocks.length < 90) throw new Error(`too few stocks (${stocks.length})`);
  const res = runEdge(stocks, spy);
  if (!res) throw new Error('not enough months');
  const funds = (await Promise.all(FUNDS.map(async ([t, rule]) => { const d = await getYearsOfBars(t, 15); const r = d && fundResult(done(d), spy); return r ? { t, rule, ...r } : null; }))).filter(Boolean);
  return { ...res, funds };
}

// Very heavy and slow-moving: recomputed every 4 weeks.
export async function GET() {
  try {
    const slot = Math.floor(Date.now() / 2419200000);
    return NextResponse.json(await unstable_cache(run, ['edge-1', String(slot)], { revalidate: 4838400 })());
  } catch (e) {
    console.log('[edge]', e.message);
    return NextResponse.json({ error: 'ทดสอบย้อนหลังไม่ได้ ลองใหม่ภายหลัง' }, { status: 502 });
  }
}
