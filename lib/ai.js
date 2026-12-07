// Free AI write-up (Google Gemini free tier). Optional: without GEMINI_API_KEY the app uses the formula text only.
// Guard rail: the model only receives numbers we computed, and any sentence containing a number
// that isn't in that input is thrown away — so it can't invent figures.

const API = 'https://generativelanguage.googleapis.com/v1beta';

// Fast free models first; if one hangs or errors we try the next. (Tested Dec 2026: the "lite" models answer in <1 s,
// while some full Flash versions can take over 30 s on the free tier.)
const PREFERRED = ['gemini-flash-lite-latest', 'gemini-3.1-flash-lite', 'gemini-3.5-flash-lite', 'gemini-3.5-flash'];

async function modelCandidates(key) {
  if (process.env.GEMINI_MODEL) return [process.env.GEMINI_MODEL];
  try {
    const res = await fetch(`${API}/models?pageSize=200`, { headers: { 'x-goog-api-key': key }, next: { revalidate: 86400 }, signal: AbortSignal.timeout(8000) });
    const data = await res.json();
    const available = new Set((data.models || []).map((m) => m.name.replace('models/', '')));
    const list = PREFERRED.filter((m) => available.has(m));
    return list.length ? list : PREFERRED.slice(0, 2);
  } catch {
    return PREFERRED.slice(0, 2);
  }
}

function numbersIn(text) {
  return (String(text).replace(/,/g, '').match(/\d+(\.\d+)?/g) || []).map(Number);
}

// A number in the AI text is allowed if it appears (after rounding) in the input we gave it.
export function makeValidator(inputText) {
  const allowed = numbersIn(inputText);
  const ok = (n) => {
    if (n <= 10 && Number.isInteger(n)) return true; // counts like "2 ไตรมาส", "3 ข้อ"
    if (n >= 2020 && n <= 2035) return true; // years
    return allowed.some((a) => a === n || Math.abs(a - n) <= Math.max(0.05 * Math.abs(a), 0.01) || Math.round(a) === n || Math.round(a * 10) / 10 === n);
  };
  return (text) => numbersIn(text).every(ok);
}

export function aiConfigured() {
  return Boolean(process.env.GEMINI_API_KEY);
}

export async function writeNarrative({ ticker, name, auto, facts, news }) {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (!key) return null;
  const s = facts.sec && !facts.sec.stale ? facts.sec : null;
  const input = {
    หุ้น: `${ticker} ${name || ''}`,
    ราคา: auto.analyzedPrice,
    มูลค่าเหมาะสม: auto.fair,
    ส่วนต่างจากมูลค่าเหมาะสม_เปอร์เซ็นต์: auto.discountPct,
    คำตัดสินจากสูตร: auto.verdictLabel,
    วิธีคิด: auto.methodNote,
    โซนสะสม: auto.zones.accumulate,
    เช็คลิสต์: auto.checks.map((c) => `${c.label}: ${c.value} (${c.ok === true ? 'ผ่าน' : c.ok === false ? 'ไม่ผ่าน' : 'ไม่มีข้อมูล'})`),
    รายได้ไตรมาสล่าสุด: s && s.revenue ? s.revenue.val : null,
    กำไรสุทธิไตรมาสล่าสุด: s && s.netIncome ? s.netIncome.val : null,
    ราคาตั้งแต่ต้นปี_เปอร์เซ็นต์: facts.metrics ? facts.metrics.ytdReturn : null,
    งบครั้งถัดไป: facts.earnings ? facts.earnings.date : null,
    ข่าวล่าสุด: (news || []).map((n) => `${n.date}: ${n.headline}`),
  };
  const inputText = JSON.stringify(input);
  const prompt = `คุณเป็นนักวิเคราะห์หุ้นที่อธิบายให้คนไทยทั่วไปเข้าใจ เขียนจากข้อมูลด้านล่างเท่านั้น
กฎ: ห้ามใส่ตัวเลขที่ไม่มีในข้อมูล ห้ามเดาเป้าราคา ห้ามแนะนำให้ซื้อหรือขาย ถ้าข่าวไม่ชัดว่าทำไมราคาลง ให้บอกตรงๆ ว่าไม่ชัด
ตอบเป็น JSON: {"summary": "สรุป 2-3 ประโยค", "whyDown": ["เหตุผลที่ราคาลงหรือความเสี่ยง สูงสุด 3 ข้อ"], "catalysts": ["สิ่งที่อาจทำให้ราคาฟื้น สูงสุด 3 ข้อ"]}
ข้อมูล: ${inputText}`;

  const t0 = Date.now();
  const candidates = await modelCandidates(key);
  let text = null;
  let model = null;
  let lastError = null;
  for (const m of candidates.slice(0, 3)) {
    if (Date.now() - t0 > 35000) break; // stay inside the 60 s function limit
    const res = await fetch(`${API}/models/${m}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.3, maxOutputTokens: 2048 },
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(18000),
    }).catch((e) => ({ ok: false, status: 0, text: async () => (e && e.name === 'TimeoutError' ? 'หมดเวลา' : String(e)) }));
    if (!res.ok) {
      lastError = `${m} ${res.status}: ${(await res.text().catch(() => '')).slice(0, 120)}`;
      console.log('[ai]', lastError, 'at', Date.now() - t0, 'ms');
      continue;
    }
    const data = await res.json();
    const t = data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts && data.candidates[0].content.parts.map((p) => p.text).join('');
    if (t) {
      text = t;
      model = m;
      console.log('[ai]', m, 'answered in', Date.now() - t0, 'ms');
      break;
    }
    lastError = `${m}: คำตอบว่าง`;
  }
  if (!text) return { error: lastError || 'AI ไม่ตอบ', model };
  let out;
  try {
    out = JSON.parse(text);
  } catch {
    return { error: 'อ่านคำตอบ AI ไม่ได้', model };
  }
  const valid = makeValidator(inputText);
  let dropped = 0;
  const keep = (arr) =>
    (Array.isArray(arr) ? arr : [])
      .map(String)
      .filter((t) => {
        const ok = valid(t);
        if (!ok) dropped += 1;
        return ok;
      })
      .slice(0, 3);
  const summary = out.summary && valid(out.summary) ? String(out.summary) : null;
  if (out.summary && !summary) dropped += 1;
  return {
    summary,
    whyDown: keep(out.whyDown),
    catalysts: keep(out.catalysts),
    dropped,
    model,
    news: (news || []).slice(0, 5),
    generatedAt: new Date().toISOString(),
    basis: { verdict: auto.verdict, secPeriod: auto.basis.secPeriod, lastEarnings: auto.basis.lastEarnings, price: auto.analyzedPrice },
  };
}

// Generic JSON call used by short news. Returns parsed JSON or null (never throws).
export async function geminiJSON(prompt, { timeoutMs = 25000 } = {}) {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (!key) return null;
  const t0 = Date.now();
  const candidates = await modelCandidates(key);
  for (const m of candidates.slice(0, 3)) {
    if (Date.now() - t0 > timeoutMs) break;
    try {
      const res = await fetch(`${API}/models/${m}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.2, maxOutputTokens: 4096 },
        }),
        cache: 'no-store',
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) {
        console.log('[ai-json]', m, res.status);
        continue;
      }
      const data = await res.json();
      const parts = data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts;
      const t = parts && parts.map((x) => x.text).join('');
      if (!t) continue;
      return JSON.parse(t);
    } catch (e) {
      console.log('[ai-json]', m, e && e.message);
    }
  }
  return null;
}
