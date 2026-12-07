import { NextResponse } from 'next/server';
import { getStock } from '@/lib/stocks';
import { analyzeStock } from '@/lib/analyze';
import { aiConfigured } from '@/lib/ai';

export const maxDuration = 60;

// Refresh the automatic analysis and (if the data changed) the AI write-up for one stock.
export async function POST(_req, { params }) {
  const t = params.ticker.toUpperCase();
  if (!aiConfigured()) return NextResponse.json({ ok: false, error: 'ยังไม่ได้ใส่ GEMINI_API_KEY' }, { status: 400 });
  const row = await getStock(t).catch(() => null);
  if (!row) return NextResponse.json({ ok: false, error: 'ไม่พบหุ้นนี้ในรายการ' }, { status: 404 });
  const { auto } = await analyzeStock(t, { stockRow: row, withNarrative: true });
  if (!auto) return NextResponse.json({ ok: false, error: 'ข้อมูลไม่พอสำหรับวิเคราะห์' }, { status: 422 });
  return NextResponse.json({ ok: Boolean(auto.narrative), error: auto.narrativeError || null });
}
