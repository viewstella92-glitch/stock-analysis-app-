import { NextResponse } from 'next/server';
import { listStocks } from '@/lib/stocks';
import { momentumOf } from '@/lib/momentum';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

// ?t=NVDA for one stock, otherwise the whole watchlist.
export async function GET(req) {
  const t = (new URL(req.url).searchParams.get('t') || '').toUpperCase();
  if (t && !/^[A-Z][A-Z0-9.-]{0,9}$/.test(t)) return NextResponse.json({ error: 'ชื่อหุ้นไม่ถูกต้อง' }, { status: 400 });
  try {
    return NextResponse.json(await momentumOf(t ? [t] : (await listStocks()).map((s) => s.ticker)));
  } catch (e) {
    console.log('[momentum]', e.message);
    return NextResponse.json({ error: 'คำนวณแรงส่งไม่ได้ ลองใหม่ภายหลัง' }, { status: 502 });
  }
}
