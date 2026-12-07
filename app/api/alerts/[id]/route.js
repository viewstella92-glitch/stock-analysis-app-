import { NextResponse } from 'next/server';
import { db, dbConfigured } from '@/lib/db';

const validId = (id) => /^[0-9a-f-]{36}$/i.test(id);

export async function PATCH(req, { params }) {
  if (!dbConfigured() || !validId(params.id)) return NextResponse.json({ error: 'bad request' }, { status: 400 });
  const { active } = await req.json().catch(() => ({}));
  try {
    const rows = await db.update('sa_alerts', `id=eq.${params.id}`, { active: Boolean(active), state: {} });
    return NextResponse.json({ ok: true, alert: rows[0] });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function DELETE(_req, { params }) {
  if (!dbConfigured() || !validId(params.id)) return NextResponse.json({ error: 'bad request' }, { status: 400 });
  try {
    await db.remove('sa_alerts', `id=eq.${params.id}`);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
