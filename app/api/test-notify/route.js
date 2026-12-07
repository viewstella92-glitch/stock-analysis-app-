import { NextResponse } from 'next/server';
import { sendPush, pushConfigured } from '@/lib/notify';

export async function POST() {
  if (!pushConfigured()) return NextResponse.json({ ok: false, error: 'ยังไม่ได้ตั้งค่า VAPID key ใน Vercel' }, { status: 400 });
  const r = await sendPush({
    title: 'ทดสอบแจ้งเตือน',
    body: 'ถ้าเห็นข้อความนี้ แปลว่าเครื่องนี้พร้อมรับแจ้งเตือนโซนซื้อแล้ว',
    url: '/alerts',
    tag: 'test',
  });
  if (r.skipped) return NextResponse.json({ ok: false, error: 'ยังไม่ได้เชื่อมฐานข้อมูล' }, { status: 400 });
  if (!r.sent) return NextResponse.json({ ok: false, error: 'ยังไม่มีเครื่องที่เปิดรับแจ้งเตือน' }, { status: 400 });
  return NextResponse.json({ ok: true, sent: r.sent });
}
