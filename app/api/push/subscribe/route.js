import { NextResponse } from 'next/server';
import { db, dbConfigured } from '@/lib/db';

export async function POST(req) {
  if (!dbConfigured()) return NextResponse.json({ error: 'ยังไม่ได้เชื่อมฐานข้อมูล' }, { status: 400 });
  const sub = await req.json().catch(() => null);
  if (!sub || !sub.endpoint || !sub.keys || !sub.keys.p256dh || !sub.keys.auth) {
    return NextResponse.json({ error: 'ข้อมูลการสมัครรับแจ้งเตือนไม่ครบ' }, { status: 400 });
  }
  try {
    await db.upsert('sa_push_subscriptions', [{ endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth }, user_agent: req.headers.get('user-agent') || '' }]);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function DELETE(req) {
  if (!dbConfigured()) return NextResponse.json({ ok: true });
  const { endpoint } = await req.json().catch(() => ({}));
  if (!endpoint) return NextResponse.json({ error: 'no endpoint' }, { status: 400 });
  try {
    await db.remove('sa_push_subscriptions', `endpoint=eq.${encodeURIComponent(endpoint)}`);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
