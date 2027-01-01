import { NextResponse } from 'next/server';
import { getFinds } from '@/lib/finds';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export async function GET() {
  try {
    return NextResponse.json(await getFinds());
  } catch (e) {
    console.log('[finds]', e.message);
    return NextResponse.json({ error: 'ดึงงบจาก SEC ไม่ได้ ลองใหม่ภายหลัง' }, { status: 502 });
  }
}
