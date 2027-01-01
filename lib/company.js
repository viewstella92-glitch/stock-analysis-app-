// "What does this company do, how does it make money, what could go wrong" — in plain Thai, for any US-listed stock.
// Source: the company's own latest annual report (or IPO prospectus) at the SEC. Free Gemini does the explaining.
// Guard rail: every point must come with a phrase copied from the filing. No matching phrase in the filing = thrown away.
import { db, dbConfigured } from './db';
import { getCik, secHeaders } from './sec';
import { aiConfigured, geminiJSON, makeValidator } from './ai';
import { htmlToText, splitFiling, quoteChecker } from './filing';

const V = 2; // 2 = second AI pass checks that each Thai line says no more than its evidence
const MAX_AGE = 30 * 86400000;
const FORMS = [['10-K', '20-F', '40-F'], ['424B4', '424B1', 'S-1/A', 'F-1/A', 'S-1', 'F-1']];

async function latestFiling(ticker) {
  const cik = await getCik(ticker);
  if (!cik) return null;
  const res = await fetch(`https://data.sec.gov/submissions/CIK${cik}.json`, { headers: secHeaders(), cache: 'no-store', signal: AbortSignal.timeout(12000) });
  if (!res.ok) return null;
  const r = (await res.json()).filings.recent;
  for (const forms of FORMS) {
    const i = r.form.findIndex((f) => forms.includes(f)); // newest first
    if (i >= 0) {
      const id = r.accessionNumber[i];
      return { id, form: r.form[i], filed: r.filingDate[i], period: r.reportDate[i] || null, url: `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${id.replace(/-/g, '')}/${r.primaryDocument[i]}` };
    }
  }
  return null;
}

async function explain(ticker, filing) {
  const res = await fetch(filing.url, { headers: { ...secHeaders(), Accept: 'text/html' }, cache: 'no-store', signal: AbortSignal.timeout(20000) });
  if (!res.ok) return { error: `SEC ตอบ ${res.status}` };
  const { business, risks } = splitFiling(htmlToText(await res.text()), filing.form);
  if (!business) return { error: 'หาส่วนที่อธิบายธุรกิจในเอกสารไม่เจอ' };
  const source = `${business.slice(0, 45000)}\n\n=== RISK FACTORS ===\n${risks.slice(0, 25000)}`;
  const prompt = `อ่านเอกสารทางการของบริษัท ${ticker} ด้านล่าง แล้วอธิบายให้คนไทยที่ไม่มีพื้นฐานการเงินเข้าใจว่ากำลังซื้ออะไร
กฎ:
- ใช้เฉพาะสิ่งที่อยู่ในเอกสาร ห้ามเติมความรู้อื่น ห้ามแนะนำให้ซื้อหรือขาย
- ภาษาไทยง่ายๆ เหมือนเล่าให้เพื่อนฟัง ประโยคสั้น ถ้าต้องใช้ศัพท์เฉพาะให้อธิบายในวงเล็บ
- ทุกข้อต้องมี "quote": วลีภาษาอังกฤษ 5-20 คำ คัดลอกจากเอกสารแบบตรงทุกตัวอักษรและต่อเนื่องกัน ที่เป็นหลักฐานของข้อนั้น
- ถ้าเขียนตัวเลขใน text ตัวเลขนั้นต้องอยู่ใน quote ด้วย
- ห้ามใช้คำที่แรงกว่าหลักฐาน เช่น ผูกขาด ดีที่สุด แน่นอน · ข้อใน edge ให้ขึ้นต้นว่า "บริษัทบอกว่า"
- drivers และ risks ต้องเจาะจงกับบริษัทนี้ ห้ามเขียนกว้างๆ ที่ใช้ได้กับทุกบริษัท
ตอบเป็น JSON:
{"what": {"text": "บริษัทนี้ทำอะไร 1-2 ประโยค", "quote": ""},
"earns": [{"name": "ชื่อช่องทางรายได้สั้นๆ", "text": "ใครจ่ายเงินให้ จ่ายค่าอะไร", "quote": ""}],
"edge": [{"text": "จุดแข็งที่บริษัทบอกว่าตัวเองมี", "quote": ""}],
"drivers": [{"text": "อะไรทำให้รายได้หรือกำไรขึ้นลง", "quote": ""}],
"risks": [{"text": "ความเสี่ยงสำคัญ และถ้าเกิดขึ้นจะกระทบยังไง", "quote": ""}]}
earns 1-4 ข้อ, edge 1-2 ข้อ, drivers 2-3 ข้อ, risks 3-4 ข้อ
เอกสาร:
${source}`;
  const out = await geminiJSON(prompt, { timeoutMs: 30000, callMs: 25000, maxTokens: 8192 });
  if (!out) return { error: 'AI ไม่ตอบ ลองใหม่ภายหลัง' };
  const real = quoteChecker(source);
  let dropped = 0;
  const ok = (x) => {
    const good = Boolean(x && !bad.has(x) && x.text && x.quote && real(x.quote) && makeValidator(x.quote)(x.text));
    if (!good) dropped += 1;
    return good;
  };
  // Second pass: does the quote really support the Thai sentence, without exaggeration or wrong translation?
  const items = [out.what, ...['earns', 'edge', 'drivers', 'risks'].flatMap((k) => (Array.isArray(out[k]) ? out[k] : []))].filter((x) => x && x.text && x.quote);
  const review = await geminiJSON(`ตรวจคำแปล/สรุปภาษาไทยแต่ละข้อเทียบกับหลักฐานภาษาอังกฤษของข้อนั้น
ตอบ bad = เลขข้อที่ text พูดเกินหลักฐาน ใช้คำแรงกว่า แปลผิด หรือพูดเรื่องที่หลักฐานไม่ได้รองรับ (การสรุปให้ง่ายขึ้นโดยความหมายเท่าเดิมถือว่าผ่าน)
ตอบเป็น JSON: {"bad": [เลขข้อ]}
${JSON.stringify(items.map((x, i) => ({ no: i + 1, text: x.text, quote: x.quote })))}`, { timeoutMs: 10000, callMs: 12000, maxTokens: 1024 });
  const reviewed = Boolean(review && Array.isArray(review.bad));
  const bad = new Set(reviewed ? review.bad.map(Number).map((n) => items[n - 1]) : []);
  const clean = (arr, n) => (Array.isArray(arr) ? arr : []).filter(ok).slice(0, n).map((x) => ({ ...(x.name ? { name: String(x.name) } : {}), text: String(x.text), quote: String(x.quote) }));
  const data = { v: V, what: ok(out.what) ? { text: String(out.what.text), quote: String(out.what.quote) } : null, earns: clean(out.earns, 4), edge: clean(out.edge, 2), drivers: clean(out.drivers, 3), risks: clean(out.risks, 4), filing };
  data.dropped = dropped;
  data.reviewed = reviewed;
  data.writtenAt = new Date().toISOString();
  if (!data.what || !data.earns.length || !data.risks.length) return { error: 'คำอธิบายไม่ผ่านการตรวจกับเอกสารจริง จึงไม่นำมาแสดง' };
  return { data };
}

export async function getCompany(ticker) {
  if (!dbConfigured()) return null;
  const rows = await db.select('sa_company', `select=*&ticker=eq.${encodeURIComponent(ticker)}`).catch(() => []);
  return rows[0] && rows[0].data && rows[0].data.v === V ? rows[0] : null;
}

export const companyIsOld = (row) => !row || Date.now() - new Date(row.checked_at).getTime() > MAX_AGE;

// Writes the explanation if it's missing or a newer annual report is out.
export async function refreshCompany(ticker) {
  const row = await getCompany(ticker);
  if (!companyIsOld(row)) return { ok: true };
  if (!aiConfigured() || !dbConfigured()) return { ok: Boolean(row), error: 'ยังไม่ได้ตั้งค่า AI หรือฐานข้อมูล' };
  try {
    const filing = await latestFiling(ticker);
    if (!filing) return { ok: Boolean(row), error: 'ไม่พบรายงานประจำปีที่ SEC (อาจเป็นกองทุนหรือหุ้นต่างประเทศ)' };
    const now = new Date().toISOString();
    if (row && row.filing === filing.id) {
      await db.update('sa_company', `ticker=eq.${encodeURIComponent(ticker)}`, { checked_at: now });
      return { ok: true };
    }
    const { data, error } = await explain(ticker, filing);
    if (!data) return { ok: Boolean(row), error };
    await db.upsert('sa_company', [{ ticker, data, filing: filing.id, checked_at: now }]);
    return { ok: true };
  } catch (e) {
    console.log('[company]', ticker, e.message);
    return { ok: Boolean(row), error: 'อ่านเอกสารบริษัทไม่สำเร็จ ลองใหม่ภายหลัง' };
  }
}
