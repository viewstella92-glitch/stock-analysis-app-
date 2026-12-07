import { NextResponse } from 'next/server';
import { db, dbConfigured } from '@/lib/db';
import { getProfile, getQuote } from '@/lib/finnhub';

export async function POST(req) {
  if (!dbConfigured()) return NextResponse.json({ error: 'ยังไม่ได้เชื่อมฐานข้อมูล' }, { status: 400 });
  const { ticker } = await req.json().catch(() => ({}));
  const t = String(ticker || '').trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9.\-]{0,9}$/.test(t)) return NextResponse.json({ error: 'ชื่อย่อหุ้นไม่ถูกต้อง' }, { status: 400 });
  const [profile, quote] = await Promise.all([getProfile(t), getQuote(t)]);
  if (!profile && !quote) return NextResponse.json({ error: `ไม่พบหุ้น ${t} ในตลาดสหรัฐฯ` }, { status: 404 });
  try {
    const rows = await db.upsert('sa_stocks', [{ ticker: t, name: profile ? profile.name : t }]);
    return NextResponse.json({ ok: true, stock: rows[0] });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
