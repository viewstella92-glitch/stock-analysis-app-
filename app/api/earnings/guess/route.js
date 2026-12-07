import { NextResponse } from 'next/server';
import { db, dbConfigured } from '@/lib/db';
import { getEarningsInfo } from '@/lib/earnings';

export const dynamic = 'force-dynamic';

// "ทายผลงบ": save a beat/miss guess for the next report. Locked once the report time has passed.
export async function POST(req) {
  if (!dbConfigured()) return NextResponse.json({ error: 'ยังไม่ได้เชื่อมฐานข้อมูล' }, { status: 400 });
  const { ticker, guess } = await req.json().catch(() => ({}));
  const t = String(ticker || '').toUpperCase().trim();
  if (!/^[A-Z.\-]{1,8}$/.test(t) || !['beat', 'miss'].includes(guess)) return NextResponse.json({ error: 'ข้อมูลไม่ถูกต้อง' }, { status: 400 });
  const info = await getEarningsInfo(t, { withGuess: false });
  if (!info.next) return NextResponse.json({ error: 'ยังไม่มีวันประกาศงบครั้งถัดไป' }, { status: 400 });
  if (Date.now() >= new Date(info.next.at).getTime()) return NextResponse.json({ error: 'ปิดรับทายแล้ว งบใกล้ออก/ออกแล้ว' }, { status: 400 });
  const rows = await db.upsert('sa_earnings_guesses', [{ ticker: t, report_date: info.next.date, guess, created_at: new Date().toISOString() }]);
  return NextResponse.json({ ok: true, guess: rows[0] });
}
