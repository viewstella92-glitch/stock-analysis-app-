import { NextResponse } from 'next/server';
import { getPicks } from '@/lib/picks';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export async function GET() {
  try {
    return NextResponse.json(await getPicks());
  } catch (e) {
    console.log('[picks]', e.message);
    return NextResponse.json({ error: 'โหลดรายชื่อไม่ได้ ลองใหม่ภายหลัง' }, { status: 502 });
  }
}
