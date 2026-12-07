import { NextResponse } from 'next/server';
import { searchSymbols } from '@/lib/finnhub';

export const dynamic = 'force-dynamic';

// Type-ahead: US stocks matching a ticker or company name.
export async function GET(req) {
  const q = (new URL(req.url).searchParams.get('q') || '').trim();
  if (q.length < 1 || q.length > 40) return NextResponse.json({ results: [] });
  const results = await searchSymbols(q);
  return NextResponse.json({ results });
}
