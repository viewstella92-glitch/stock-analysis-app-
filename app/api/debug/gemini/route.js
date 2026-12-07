import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Temporary: time a tiny request against each available Flash model.
export async function GET() {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  const API = 'https://generativelanguage.googleapis.com/v1beta';
  const list = await fetch(`${API}/models?pageSize=200`, { headers: { 'x-goog-api-key': key }, cache: 'no-store' }).then((r) => r.json());
  const names = (list.models || [])
    .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
    .map((m) => m.name.replace('models/', ''))
    .filter((n) => /flash/.test(n) && !/image|tts|audio|live|embedding/.test(n));
  const results = await Promise.all(
    names.slice(0, 8).map(async (n) => {
      const t = Date.now();
      try {
        const r = await fetch(`${API}/models/${n}:generateContent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'ตอบคำเดียว: สวัสดี' }] }], generationConfig: { maxOutputTokens: 20 } }),
          signal: AbortSignal.timeout(20000),
          cache: 'no-store',
        });
        const body = await r.text();
        return { model: n, status: r.status, ms: Date.now() - t, body: body.slice(0, 120) };
      } catch (e) {
        return { model: n, error: String(e.name || e), ms: Date.now() - t };
      }
    })
  );
  return NextResponse.json({ all: names, results });
}
