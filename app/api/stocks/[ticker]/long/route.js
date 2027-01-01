import { NextResponse } from 'next/server';
import { getYearsOfBars } from '@/lib/ohlc';
import { weekly, journey } from '@/lib/hold';

export const dynamic = 'force-dynamic';
const r = (v) => Math.round(v * 100) / 100;

// Ten years of weekly prices and what holding has been like.
export async function GET(_req, { params }) {
  const d = await getYearsOfBars(params.ticker.toUpperCase(), 10);
  if (!d) return NextResponse.json({ error: 'ดึงราคาย้อนหลัง 10 ปีไม่ได้' }, { status: 502 });
  return NextResponse.json({ weeks: weekly(d.bars).map((b) => ({ ...b, open: r(b.open), high: r(b.high), low: r(b.low), close: r(b.close) })), journey: journey(d.bars), source: d.source }, { headers: { 'Cache-Control': 'private, max-age=3600' } });
}
