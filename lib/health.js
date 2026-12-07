// Quick live checks so the settings page can show whether each data source really answers.
export async function checkFinnhub() {
  const key = process.env.FINNHUB_API_KEY;
  if (!key) return { ok: false, detail: 'ยังไม่ได้ใส่คีย์' };
  try {
    const res = await fetch(`https://finnhub.io/api/v1/quote?symbol=AAPL&token=${encodeURIComponent(key.trim())}`, { cache: 'no-store' });
    const body = await res.text();
    if (res.status === 401 || res.status === 403) return { ok: false, detail: `คีย์ไม่ถูกต้อง (Finnhub ตอบ ${res.status})` };
    if (res.status === 429) return { ok: false, detail: 'เรียกใช้เกินโควต้าชั่วคราว (429)' };
    if (!res.ok) return { ok: false, detail: `Finnhub ตอบ ${res.status}: ${body.slice(0, 80)}` };
    const q = JSON.parse(body);
    return q && q.c ? { ok: true, detail: `ทดสอบแล้ว: AAPL $${q.c}` } : { ok: false, detail: 'ตอบกลับแต่ไม่มีราคา' };
  } catch (e) {
    return { ok: false, detail: `เชื่อมต่อไม่ได้: ${e.message}` };
  }
}
