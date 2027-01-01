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
    มูลค่าเหมาะสม: auto.fairRange ? `เป็นช่วงกว้าง ${auto.fairRange.low}–${auto.fairRange.high} ยังสรุปไม่ได้ว่าถูกหรือแพง` : auto.fair,
    ส่วนต่างจากมูลค่าเหมาะสม_เปอร์เซ็นต์: auto.discountPct,
    คำตัดสินจากสูตร: auto.verdictLabel,
    วิธีคิด: auto.methodNote,
    โซนสะสม: auto.zones.accumulate,
    เช็คลิสต์: auto.checks.map((c) => `${c.label}: ${c.value} (${c.ok === true ? 'ผ่าน' : c.ok === false ? 'ไม่ผ่าน' : 'ไม่มีข้อมูล'})`),
    รายได้ไตรมาสล่าสุด: s && s.revenue ? s.revenue.val : null,
    กำไรสุทธิไตรมาสล่าสุด: s && s.netIncome ? s.netIncome.val : null,
    ราคาตั้งแต่ต้นปี_เปอร์เซ็นต์: facts.metrics ? facts.metrics.ytdReturn : null,
    งบครั้งถัดไป: facts.earnings ? (facts.earnings.unconfirmed ? 'ยังไม่ยืนยันวัน' : facts.earnings.date) : null,
    มูลค่าวัดด้วย: auto.multiple ? `${auto.multiple.name} ตอนนี้ ${auto.multiple.now}x ${auto.multiple.fair ? `เหมาะสม ${auto.multiple.fair}x` : ''}` : auto.method,
    เทียบบริษัทกลุ่มเดียวกัน: auto.peers ? `${auto.peers.name} ${auto.peers.self}x เทียบค่ากลางกลุ่ม ${auto.peers.median}x (${auto.peers.label})` : null,
    กราฟ: facts.chart ? { สรุป: facts.chart.label, สัญญาณ: facts.chart.signals.map((x) => `${x.label}: ${x.detail}`) } : null,
    ข่าวล่าสุด: (news || []).map((n, i) => ({ เลขข่าว: i + 1, วันที่: n.date, หัวข้อ: n.headline, เนื้อหาย่อ: n.summary || '' })),
  };
  const inputText = JSON.stringify(input);
  const prompt = `คุณเป็นนักวิเคราะห์หุ้นที่อธิบายให้คนไทยทั่วไปเข้าใจ เขียนจากข้อมูลด้านล่างเท่านั้น
กฎ:
- ห้ามใส่ตัวเลขที่ไม่มีในข้อมูล ห้ามเดาเป้าราคา ห้ามแนะนำให้ซื้อหรือขาย
- ทุกข้อใน whyDown และ catalysts ต้องบอกที่มา: "news" = เลขข่าวที่ใช้ (อ่านจากหัวข้อและเนื้อหาย่อเท่านั้น ห้ามเติมสิ่งที่ข่าวไม่ได้พูด), หรือ "data": true ถ้ามาจากตัวเลขในข้อมูล
- ถ้าเขียนจากข่าว ให้ขึ้นต้นว่า "ข่าวระบุว่า" และเขียนเฉพาะสิ่งที่ข่าวพูดจริง ห้ามสรุปเหตุผลเอง
- ถ้าข่าวไม่ชัดว่าทำไมราคาลง ให้บอกตรงๆ ว่าไม่ชัด
ตอบเป็น JSON: {"summary": "สรุป 2-3 ประโยค", "whyDown": [{"text": "เหตุผลที่ราคาลงหรือความเสี่ยง", "news": [1], "data": false}], "catalysts": [{"text": "สิ่งที่อาจทำให้ราคาฟื้น", "news": [], "data": true}]} สูงสุดอย่างละ 3 ข้อ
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
  const nNews = (news || []).length;
  let unsourced = 0;
  // Each item must say where it came from: real news numbers (1..n) or the numbers we supplied.
  const keep = (arr) =>
    (Array.isArray(arr) ? arr : [])
      .map((it) => (typeof it === 'string' ? { text: it, news: [], data: false } : it || {}))
      .map((it) => ({
        text: String(it.text || ''),
        news: [...new Set((Array.isArray(it.news) ? it.news : []).map(Number).filter((k) => Number.isInteger(k) && k >= 1 && k <= nNews))],
        data: it.data === true,
      }))
      .filter((it) => {
        if (!it.text) return false;
        if (!valid(it.text)) {
          dropped += 1;
          return false;
        }
        if (!it.news.length && !it.data) {
          unsourced += 1;
          return false;
        }
        return true;
      })
      .slice(0, 3);
  const summary = out.summary && valid(out.summary) ? String(out.summary) : null;
  if (out.summary && !summary) dropped += 1;
  return {
    summary,
    whyDown: keep(out.whyDown),
    catalysts: keep(out.catalysts),
    dropped,
    unsourced,
    v: 2, // 2 = every point cites a news item or the data
    model,
    news: (news || []).map(({ summary, ...n }) => n),
    generatedAt: new Date().toISOString(),
    basis: { autoV: auto.v, verdict: auto.verdict, secPeriod: auto.basis.secPeriod, lastEarnings: auto.basis.lastEarnings, price: auto.analyzedPrice },
  };
}

// Generic JSON call used by short news. Returns parsed JSON or null (never throws).
export async function geminiJSON(prompt, { timeoutMs = 25000, callMs = 15000, maxTokens = 4096 } = {}) {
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
          generationConfig: { responseMimeType: 'application/json', temperature: 0.2, maxOutputTokens: maxTokens },
        }),
        cache: 'no-store',
        signal: AbortSignal.timeout(Math.max(1000, Math.min(callMs, timeoutMs + 8000 - (Date.now() - t0)))),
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
