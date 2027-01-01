import { NextResponse } from 'next/server';
import { refreshCompany } from '@/lib/company';

export const maxDuration = 60;

export async function POST(_req, { params }) {
  const t = params.ticker.toUpperCase();
  if (!/^[A-Z][A-Z0-9.\-]{0,9}$/.test(t)) return NextResponse.json({ ok: false, error: 'ชื่อย่อหุ้นไม่ถูกต้อง' }, { status: 400 });
  return NextResponse.json(await refreshCompany(t));
}
