import { NextResponse } from 'next/server';
import { getStockFacts } from '@/lib/facts';
import { computeAuto } from '@/lib/auto';
import { writeNarrative } from '@/lib/ai';
import { getNews } from '@/lib/finnhub';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;
export async function GET(req) {
  const t = new URL(req.url).searchParams.get('t') || 'RDDT';
  const facts = await getStockFacts(t);
  const auto = computeAuto(facts);
  const news = await getNews(t);
  const n = await writeNarrative({ ticker: t, name: facts.profile && facts.profile.name, auto, facts, news });
  return NextResponse.json({ verdict: auto.verdictLabel, method: auto.method, n });
}
