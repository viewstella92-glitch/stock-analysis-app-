// "What does this company do, how does it make money, what could go wrong" — in plain Thai, for any US-listed stock.
// Source: the company's own latest annual report (or IPO prospectus) at the SEC. Free Gemini does the explaining.
// Guard rail: every point must come with a phrase copied from the filing. No matching phrase in the filing = thrown away.
import { db, dbConfigured } from './db';
import { getCik, secHeaders } from './sec';
import { aiConfigured, geminiJSON, makeValidator } from './ai';
import { htmlToText, splitFiling, quoteChecker } from './filing';

const MIN_V = 3;
const V = 4; // 4 = corrections stay short and must still answer their heading; 3 = a second AI pass corrects each Thai line so it says no more than its evidence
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
- what ต้องบอกชื่อสินค้าหรือบริการที่จับต้องได้ ห้ามใช้คำโฆษณาหรือพันธกิจ เลือก quote จากประโยคที่บอกว่าบริษัทขายหรือให้บริการอะไร
- earns แยกตามธุรกิจหลักทุกส่วนที่เอกสารแบ่งไว้ บอกว่าใครจ่ายค่าอะไร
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
earns 1-4 ข้อ (ใส่ช่องทางรายได้หลักให้ครบ), edge 1-2 ข้อ, drivers 2-3 ข้อ, risks 3-4 ข้อ
เอกสาร:
${source}`;
  const t0 = Date.now();
  let fail = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt && Date.now() - t0 > 18000) break; // stay inside the 60 s function limit
    const out = await geminiJSON(prompt, { timeoutMs: 18000, callMs: 18000, maxTokens: 8192 });
    if (!out) { fail = 'AI ไม่ตอบ ลองใหม่ภายหลัง'; continue; }
    const data = await check(out, source, filing);
    if (data.what && data.earns.length && data.risks.length) return { data };
    console.log('[company]', ticker, 'rejected', JSON.stringify(data.why));
    fail = 'คำอธิบายไม่ผ่านการตรวจกับเอกสารจริง จึงไม่นำมาแสดง';
  }
  return { error: fail };
}

async function check(out, source, filing) {
  const KEYS = ['earns', 'edge', 'drivers', 'risks'];
  const TOPIC = { earns: 'ใครจ่ายเงินให้บริษัท ค่าอะไร', edge: 'จุดแข็ง', drivers: 'อะไรทำให้รายได้หรือกำไรขึ้นลง', risks: 'ความเสี่ยง' };
  const real = quoteChecker(source);
  const why = { noText: 0, notInFiling: 0, unsupported: 0, number: 0 };
  const inFiling = (x) => {
    if (!x || !x.text || !x.quote) { why.noText += 1; return false; }
    if (!real(x.quote)) { why.notInFiling += 1; return false; }
    return true;
  };
  const lists = Object.fromEntries(KEYS.map((k) => [k, (Array.isArray(out[k]) ? out[k] : []).filter(inFiling)]));
  const what = inFiling(out.what) ? out.what : null;
  const items = [what, ...KEYS.flatMap((k) => lists[k])].filter(Boolean);
  // Second pass: correct anything that says more than its quote (exaggeration, mistranslation), and spelling.
  const review = items.length ? await geminiJSON(`ตรวจข้อความภาษาไทยแต่ละข้อเทียบกับหลักฐานภาษาอังกฤษของข้อนั้น
- ถ้า text พูดเกินหลักฐาน ใช้คำแรงกว่า แปลผิด มีตัวเลขที่ไม่อยู่ในหลักฐาน หรือสะกดผิด ให้เขียน text ใหม่ให้ถูกต้อง อ่านง่าย และไม่เกินหลักฐาน
- แก้ให้น้อยที่สุด คงความเรียบง่ายและยังตอบหัวข้อ (topic) ของข้อนั้น ห้ามแปลหลักฐานคำต่อคำ ห้ามเกิน 2 ประโยคสั้น
- ถ้าหลักฐานไม่เกี่ยวกับ text หรือใช้ตอบหัวข้อไม่ได้ ให้ text เป็น null
- ข้อที่ถูกต้องแล้วไม่ต้องใส่มา
ตอบเป็น JSON: {"fix": [{"no": เลขข้อ, "text": "ข้อความใหม่"}]}
${JSON.stringify(items.map((x, i) => ({ no: i + 1, topic: x === what ? 'บริษัททำสินค้าหรือบริการอะไร' : TOPIC[KEYS.find((k) => lists[k].includes(x))], name: x.name, text: x.text, quote: x.quote })))}`, { timeoutMs: 10000, callMs: 12000, maxTokens: 4096 }) : null;
  const reviewed = Boolean(review && Array.isArray(review.fix));
  const fixed = new Map();
  if (reviewed) for (const f of review.fix) if (f && items[Number(f.no) - 1]) fixed.set(items[Number(f.no) - 1], f.text ? String(f.text) : null);
  const finish = (x) => {
    const text = fixed.has(x) ? fixed.get(x) : String(x.text);
    if (text && !/[\u0e00-\u0e7f]{6}/.test(text)) { why.notThai = (why.notThai || 0) + 1; return null; }
    if (!text) { why.unsupported += 1; return null; }
    if (!makeValidator(x.quote)(text)) { why.number += 1; return null; }
    return { ...(x.name ? { name: String(x.name) } : {}), text, quote: String(x.quote) };
  };
  const clean = (k, n) => lists[k].map(finish).filter(Boolean).slice(0, n);
  const data = { v: V, what: what && finish(what), earns: clean('earns', 4), edge: clean('edge', 2), drivers: clean('drivers', 3), risks: clean('risks', 4), filing };
  data.why = why;
  data.dropped = Object.values(why).reduce((a, b) => a + b, 0);
  data.reviewed = reviewed;
  data.writtenAt = new Date().toISOString();
  return data;
}

export async function getCompany(ticker) {
  if (!dbConfigured()) return null;
  const rows = await db.select('sa_company', `select=*&ticker=eq.${encodeURIComponent(ticker)}`).catch(() => []);
  return rows[0] && rows[0].data && rows[0].data.v >= MIN_V ? rows[0] : null;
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
