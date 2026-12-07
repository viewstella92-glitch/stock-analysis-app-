import { NextResponse } from 'next/server';
import { AUTH_COOKIE, passcodeHash } from '@/lib/auth';

export async function POST(req) {
  const { code } = await req.json().catch(() => ({}));
  const expected = process.env.APP_PASSCODE;
  if (expected && code !== expected) {
    return NextResponse.json({ error: 'รหัสไม่ถูกต้อง' }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  if (expected) {
    res.cookies.set(AUTH_COOKIE, await passcodeHash(expected), {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 90,
    });
  }
  return res;
}
