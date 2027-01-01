import { NextResponse } from 'next/server';
import { db, dbConfigured } from '@/lib/db';
import { PLAN_LABEL, isPlan } from '@/lib/plan';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!dbConfigured()) return NextResponse.json({ alerts: [], events: [], error: 'ยังไม่ได้เชื่อมฐานข้อมูล' });
  try {
    const [alerts, events] = await Promise.all([
      db.select('sa_alerts', 'select=*&order=created_at.desc'),
      db.select('sa_alert_events', 'select=*&order=created_at.desc&limit=30'),
    ]);
    return NextResponse.json({ alerts, events });
  } catch (e) {
    return NextResponse.json({ alerts: [], events: [], error: e.message }, { status: 500 });
  }
}

export async function POST(req) {
  if (!dbConfigured()) return NextResponse.json({ error: 'ยังไม่ได้เชื่อมฐานข้อมูล' }, { status: 400 });
  const b = await req.json().catch(() => ({}));
  const ticker = String(b.ticker || '').toUpperCase();
  const low = Number(b.zone_low);
  const high = Number(b.zone_high);
  if (!ticker || !(low > 0) || !(high > 0) || low > high) {
    return NextResponse.json({ error: 'ใส่ชื่อหุ้นและช่วงราคาให้ถูกต้อง (ต่ำสุด ≤ สูงสุด)' }, { status: 400 });
  }
  const channels = Array.isArray(b.channels) && b.channels.length ? b.channels.filter((c) => ['app', 'push'].includes(c)) : ['app', 'push'];
  if (!channels.includes('app')) channels.unshift('app');
  const row = {
    ticker,
    zone_low: low,
    zone_high: high,
    zone_label: b.zone_label || 'โซนซื้อ',
    notify_support: b.notify_support ? Number(b.notify_support) : null,
    notify_target: b.notify_target ? Number(b.notify_target) : null,
    channels,
    frequency: b.frequency === 'once' ? 'once' : 'every',
    zone_mode: b.zone_mode === 'auto' ? 'auto' : 'fixed',
    active: true,
  };
  try {
    // One plan per stock: a new one replaces the old one.
    if (isPlan(row.zone_label)) await db.update('sa_alerts', `ticker=eq.${encodeURIComponent(ticker)}&active=eq.true&zone_label=in.(${Object.values(PLAN_LABEL).map((l) => `"${encodeURIComponent(l)}"`).join(',')})`, { active: false });
    const rows = await db.insert('sa_alerts', [row]);
    return NextResponse.json({ ok: true, alert: rows[0] });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
