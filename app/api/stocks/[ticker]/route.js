import { NextResponse } from 'next/server';
import { db, dbConfigured } from '@/lib/db';

export async function PUT(req, { params }) {
  if (!dbConfigured()) return NextResponse.json({ error: 'ยังไม่ได้เชื่อมฐานข้อมูล' }, { status: 400 });
  const t = params.ticker.toUpperCase();
  const { name, analysis } = await req.json().catch(() => ({}));
  if (!analysis || typeof analysis !== 'object') return NextResponse.json({ error: 'ไม่มีข้อมูลบทวิเคราะห์' }, { status: 400 });
  try {
    const row = { ticker: t, analysis, updated_at: new Date().toISOString() };
    if (name) row.name = name;
    const rows = await db.upsert('sa_stocks', [row]);
    return NextResponse.json({ ok: true, stock: rows[0] });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function DELETE(_req, { params }) {
  if (!dbConfigured()) return NextResponse.json({ error: 'ยังไม่ได้เชื่อมฐานข้อมูล' }, { status: 400 });
  const t = params.ticker.toUpperCase();
  try {
    // Remove its alerts first so the price checker stops notifying for a stock you no longer follow.
    await db.remove('sa_alerts', `ticker=eq.${encodeURIComponent(t)}`);
    await db.remove('sa_stocks', `ticker=eq.${encodeURIComponent(t)}`);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
