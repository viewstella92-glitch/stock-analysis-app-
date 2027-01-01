import { NextResponse } from 'next/server';
import { db, dbConfigured } from '@/lib/db';
import { getStock } from '@/lib/stocks';
import { getNote, quarterOf } from '@/lib/notes';

const clean = (v) => String(v || '').trim().slice(0, 500);
const fail = (error, status) => NextResponse.json({ error }, { status });

// Save the note, or answer the "still true?" question after new results.
export async function PUT(req, { params }) {
  if (!dbConfigured()) return fail('ยังไม่ได้เชื่อมฐานข้อมูล', 400);
  const ticker = params.ticker.toUpperCase();
  const b = await req.json().catch(() => ({}));
  const stock = await getStock(ticker).catch(() => null);
  if (!stock) return fail('เพิ่มหุ้นนี้ในรายการก่อน', 404);
  const now = new Date().toISOString();
  const basis = quarterOf(stock.auto);
  try {
    const old = await getNote(ticker);
    if (b.status) {
      if (!old || !['still', 'broken'].includes(b.status)) return fail('ข้อมูลไม่ถูกต้อง', 400);
      const [note] = await db.update('sa_notes', `ticker=eq.${encodeURIComponent(ticker)}`, { status: b.status, basis, updated_at: now });
      return NextResponse.json({ note });
    }
    const why = clean(b.why);
    if (!why) return fail('เขียนเหตุผลก่อนนะ', 400);
    const row = { ticker, why, wrong_if: clean(b.wrong_if) || null, status: 'open', basis, updated_at: now };
    if (!old) Object.assign(row, { created_at: now, price: stock.auto ? stock.auto.analyzedPrice : null });
    const [note] = await db.upsert('sa_notes', [row]);
    return NextResponse.json({ note });
  } catch (e) {
    console.log('[note]', e.message);
    return fail('บันทึกไม่สำเร็จ ลองใหม่', 500);
  }
}

export async function DELETE(_req, { params }) {
  if (!dbConfigured()) return fail('ยังไม่ได้เชื่อมฐานข้อมูล', 400);
  try {
    await db.remove('sa_notes', `ticker=eq.${encodeURIComponent(params.ticker.toUpperCase())}`);
    return NextResponse.json({ ok: true });
  } catch {
    return fail('ลบไม่สำเร็จ ลองใหม่', 500);
  }
}
