// What is the market afraid of, and did the company itself raise or cut its targets? Written for every stock, new ones included.
// Sources: the company's last two earnings releases at the SEC, and recent news headlines. Free Gemini does the reading.
// Guard rails: every point needs a phrase copied from a release (checked word for word), numbers must appear in that phrase,
// and "raised" or "cut" is only accepted when the phrases themselves say so or their numbers moved that way.
import { db, dbConfigured } from './db';
import { getCik, secHeaders } from './sec';
import { aiConfigured, geminiJSON, makeValidator } from './ai';
import { htmlToText, quoteChecker } from './filing';
import { getNews } from './finnhub';

const V = 2; // 2 = money is compared with its unit, and target changes announced between two reports are read too
const DAY = 86400000;
const get = async (url, revalidate) => {
  const res = await fetch(url, { headers: secHeaders(), ...(revalidate ? { next: { revalidate } } : { cache: 'no-store' }), signal: AbortSignal.timeout(10000) });
  return res.ok ? res : null;
};
const RESULTS = /(first|second|third|fourth|1st|2nd|3rd|4th|full)[\s-]+(fiscal[\s-]+)?(quarter|year)|Q[1-4]\b|quarterly results|financial results/i;

// The newest two earnings releases. US companies: 8-K item 2.02. Foreign ones: a 6-K whose exhibit reads like results.
export async function releases(ticker, want = 2) {
  const cik = await getCik(ticker);
  if (!cik) return [];
  const res = await get(`https://data.sec.gov/submissions/CIK${cik}.json`, 3600);
  if (!res) return [];
  const r = (await res.json()).filings.recent, out = [];
  const us = r.form.some((f, i) => f === '8-K' && (r.items[i] || '').includes('2.02'));
  let looked = 0;
  for (let i = 0; i < r.form.length && out.length < want && looked < (us ? want + 1 : 14); i++) {
    if (us ? !(r.form[i] === '8-K' && (r.items[i] || '').split(',').includes('2.02')) : r.form[i] !== '6-K') continue;
    if (out.length && (new Date(out[out.length - 1].filed) - new Date(r.filingDate[i])) / DAY < 45) continue; // the same quarter again
    looked += 1;
    const folder = `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${r.accessionNumber[i].replace(/-/g, '')}`;
    const list = await get(`${folder}/index.json`, 86400 * 7).catch(() => null);
    const names = (list ? (await list.json()).directory.item : []).map((x) => x.name).filter((n) => /\.htm$/i.test(n) && !/^R\d|index/i.test(n) && n !== r.primaryDocument[i]);
    names.sort((a, b) => Number(/99|release|letter/i.test(b)) - Number(/99|release|letter/i.test(a)) || a.localeCompare(b));
    let text = '', url = null;
    for (const n of names.slice(0, 2)) {
      const doc = await get(`${folder}/${n}`, 86400 * 7).catch(() => null);
      const t = doc ? htmlToText(await doc.text()) : '';
      if (!RESULTS.test(t.slice(0, 4000)) || !/revenue|sales/i.test(t)) continue;
      if (!url) url = `${folder}/${n}`;
      text += `${t}\n`;
      if (text.length > 20000) break;
    }
    if (url) out.push({ id: r.accessionNumber[i], filed: r.filingDate[i], url, text });
  }
  // Companies also change their targets between reports (LEU, 7 Dec 2026): look at the announcements since the last one.
  if (us && out.length) {
    const top = out[0];
    let n = 0;
    for (let i = 0; i < r.form.length && r.filingDate[i] > top.filed && n < 4; i++) {
      if (r.form[i] !== '8-K' || !/7\.01|8\.01/.test(r.items[i] || '')) continue;
      n += 1;
      const folder = `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${r.accessionNumber[i].replace(/-/g, '')}`;
      const list = await get(`${folder}/index.json`, 86400 * 7).catch(() => null);
      const name = (list ? (await list.json()).directory.item : []).map((x) => x.name).find((x) => /\.htm$/i.test(x) && /99|release/i.test(x));
      const doc = name ? await get(`${folder}/${name}`, 86400 * 7).catch(() => null) : null;
      const t = doc ? htmlToText(await doc.text()) : '';
      if (!/(guidance|outlook)/i.test(t) || !/revenue|sales/i.test(t)) continue;
      top.update = { id: r.accessionNumber[i], filed: r.filingDate[i], url: `${folder}/${name}`, text: t.slice(0, 9000) };
      break;
    }
  }
  return out;
}

// Targets often sit far down in the text, so keep the opening plus every stretch around the words that announce them.
const GUIDE = /(outlook|guidance|we expect|expects? (to|full|fiscal|revenue)|targets?|forecast|anticipat|reaffirm|rais(ed|ing)|lower(ed|ing))/gi;
export function trim(text, head = 20000, max = 32000) {
  if (text.length <= max) return text;
  let out = text.slice(0, head), at = head;
  for (const m of text.slice(head).matchAll(GUIDE)) {
    const i = head + m.index, a = Math.max(at, i - 300), b = i + 700;
    if (b <= at) continue;
    if (out.length + b - a > max) break;
    out += `${a > at ? '\n...\n' : ''}${text.slice(a, b)}`;
    at = b;
  }
  return out;
}

const UP = /\b(rais(e|es|ed|ing)|increas(e|es|ed|ing)|higher than (our |its )?(prior|previous))\b/i, DOWN = /\b(lower(s|ed|ing)?|reduc(e|es|ed|ing)|cut(s|ting)?|decreas(e|es|ed|ing)|narrow(s|ed|ing)? to the low)\b/i, TARGET = /(guidance|outlook|forecast|target|full[- ]year|fiscal)/i;
const YEAR = /\b20\d\d\b/g;
// Middle of the figures in a phrase, years and percentages of growth kept apart by unit.
function mid(q) {
  const t = q.replace(/\b(fiscal|fy|year|in|for|of)?\s*20\d\d\b/gi, ' ');
  const money = [...t.matchAll(/\$\s*(\d[\d,]*(?:\.\d+)?)\s*(billion|million|B|M)?/gi)].map((m) => [Number(m[1].replace(/,/g, '')), (m[2] || '').toLowerCase()[0] || '']);
  const unit = money.map((x) => x[1]).find(Boolean) || '';
  const v = money.length ? money.map(([n, u]) => n * ((u || unit) === 'b' ? 1000 : 1)) : [...t.matchAll(/(\d+(?:\.\d+)?)\s*%/g)].map((m) => Number(m[1]));
  return v.length ? { kind: money.length ? '$' : '%', v: v.slice(0, 2).reduce((a, b) => a + b, 0) / Math.min(2, v.length) } : null;
}
// What the phrases themselves support: up | down | same | null (cannot tell).
export function direction(now, before) {
  const flat = (q) => q.toLowerCase().replace(/[^a-z0-9.%$]+/g, ' ').trim();
  if (before && flat(now) === flat(before)) return 'same';
  const said = TARGET.test(now) ? (UP.test(now) && !DOWN.test(now) ? 'up' : DOWN.test(now) && !UP.test(now) ? 'down' : /reaffirm|reiterat|maintain/i.test(now) ? 'same' : null) : null;
  let moved = null;
  if (before) {
    const a = mid(now), b = mid(before), ya = now.match(YEAR) || [], yb = before.match(YEAR) || [];
    const samePeriod = ya.length && yb.length && ya.some((y) => yb.includes(y)) && !/quarter/i.test(now + before);
    if (a && b && a.kind === b.kind && samePeriod && b.v > 0) moved = a.v / b.v > 1.005 ? 'up' : a.v / b.v < 0.995 ? 'down' : 'same';
  }
  return said && moved && said !== moved ? null : moved || said;
}

// Money in the Thai line must be the same amount as in the English phrase, units included (10.75 พันล้าน = $10,750mn).
const TU = { ล้านล้าน: 1e12, แสนล้าน: 1e11, หมื่นล้าน: 1e10, พันล้าน: 1e9, ร้อยล้าน: 1e8, สิบล้าน: 1e7, ล้าน: 1e6 };
const EU = { trillion: 1e12, tn: 1e12, t: 1e12, billion: 1e9, bn: 1e9, b: 1e9, million: 1e6, mn: 1e6, mm: 1e6, m: 1e6 };
export function sameNumbers(text, quote) {
  const dollars = [];
  const en = [...quote.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(trillion|billion|million|tn|bn|mn|mm|[tbm])?\b/gi)].map((m) => [Number(m[1].replace(/,/g, '')), m[2] ? EU[m[2].toLowerCase()] : 0]);
  en.forEach(([n, u], i) => { const k = u || (en[i + 1] && en[i + 1][1]) || 0; if (k) dollars.push(n * k); });
  let ok = true;
  const rest = text.replace(/(\d[\d,]*(?:\.\d+)?)\s*(ล้านล้าน|แสนล้าน|หมื่นล้าน|พันล้าน|ร้อยล้าน|สิบล้าน|ล้าน)/g, (_, n, u) => {
    const v = Number(n.replace(/,/g, '')) * TU[u];
    if (!dollars.some((d) => Math.abs(v / d - 1) <= 0.015)) ok = false;
    return ' ';
  });
  return ok && makeValidator(quote)(rest);
}

const TH = /[\u0e00-\u0e7f]{6}/;
export function checkOutlook(out, now, before, news) {
  const inNow = quoteChecker(now.text), inOld = quoteChecker(`${before ? before.text : ''}\n${now.text}`);
  const say = (x) => x && x.text && TH.test(x.text) && x.quote && inNow(x.quote) && sameNumbers(x.text, x.quote);
  const g = out.guide || {};
  let guide = null;
  if (say(g)) {
    const old = g.quoteBefore && g.quoteBefore !== g.quote && (!before || !inNow(g.quoteBefore) || now.update || quoteChecker(before.text)(g.quoteBefore)) && inOld(g.quoteBefore) ? String(g.quoteBefore) : null;
    guide = { dir: direction(String(g.quote), old), text: String(g.text), quote: String(g.quote), before: old };
  }
  const fears = (Array.isArray(out.fears) ? out.fears : [])
    .filter((f) => f && f.t && TH.test(f.t) && String(f.t).length <= 70 && say(f))
    .map((f) => ({ t: String(f.t), st: ['real', 'no', 'wait'].includes(f.st) ? f.st : 'wait', text: String(f.text), quote: String(f.quote), news: news[Number(f.news) - 1] ? Number(f.news) : null }))
    .slice(0, 3);
  const watch = out.watch && TH.test(out.watch) && makeValidator(now.text)(out.watch) ? String(out.watch).slice(0, 160) : null;
  return { guide, fears, watch };
}

async function read(ticker, list, news) {
  const [now, before] = list.map((x) => ({ ...x, text: `${x.update ? `=== UPDATE ออกทีหลังเมื่อ ${x.update.filed} ===\n${x.update.text}\n=== จบ UPDATE ===\n` : ''}${trim(x.text)}` }));
  const prompt = `คุณช่วยคนไทยที่ไม่มีพื้นฐานการเงินเข้าใจหุ้น ${ticker} อ่านใบประกาศผลประกอบการล่าสุด (NEW) ฉบับก่อนหน้า (OLD) และหัวข้อข่าว (NEWS) แล้วตอบว่า 1) บริษัทตั้งเป้าข้างหน้าไว้เท่าไร และเพิ่มหรือลดจากเดิม 2) ตลาดน่าจะกลัวอะไร และตัวเลขในใบประกาศเป็นอย่างที่กลัวหรือยัง
กฎ:
- ใช้เฉพาะสิ่งที่อยู่ในเอกสาร ห้ามเติมความรู้อื่น ห้ามแนะนำให้ซื้อหรือขาย ห้ามทำนายราคา
- "quote" ต้องคัดลอกจาก NEW ตรงทุกตัวอักษรและต่อเนื่องกัน 6-30 คำ ตัวเลขทุกตัวใน text ต้องอยู่ใน quote
- guide: เป้ายอดขายของทั้งปี (ถ้าไม่มีใช้เป้าที่บริษัทให้ไว้) quote ต้องมีตัวเลขเป้าและปี "quoteBefore" คัดลอกจาก OLD เป็นเป้าของเรื่องเดียวกันและปีเดียวกัน ถ้าไม่มีให้เป็น null ถ้า NEW ไม่ให้เป้าเลยให้ guide เป็น null
- ถ้า NEW มีส่วน UPDATE ให้ใช้เป้าจาก UPDATE เพราะใหม่กว่า และ quoteBefore ใช้เป้าเดิมจาก NEW หรือ OLD ได้
- ใน text ของ guide บอกแค่ว่าบริษัทคาดเท่าไร ไม่ต้องบอกว่าเพิ่มหรือลด
- fears 2-3 ข้อ เลือกเรื่องที่ข่าวพูดถึงหรือเรื่องที่แย่ลงใน NEW ต้องเจาะจงกับบริษัทนี้ t คือความกลัวสั้นๆ ไม่เกิน 8 คำ text คือสิ่งที่ NEW บอกเกี่ยวกับเรื่องนั้น 1 ประโยค
- จำนวนเงินเขียนเป็นพันล้านดอลลาร์หรือล้านดอลลาร์ ให้ตรงกับ quote
- st: "real" = ตัวเลขใน NEW แย่ลงชัดเจนอย่างที่กลัวแล้ว (ลดเล็กน้อยไม่นับ), "no" = ตัวเลขใน NEW ยังไม่เป็นอย่างที่กลัว, "wait" = ยังบอกไม่ได้
- news: เลขข่าวที่พูดเรื่องนี้ ถ้าไม่มีให้เป็น null
- watch: งบรอบหน้าควรดูตัวเลขอะไร 1 ประโยค เจาะจงกับบริษัทนี้
- ภาษาไทยง่ายๆ ประโยคสั้น
ตอบเป็น JSON: {"guide": {"text": "", "quote": "", "quoteBefore": ""}, "fears": [{"t": "", "text": "", "quote": "", "st": "", "news": null}], "watch": ""}
NEWS: ${JSON.stringify(news.map((n, i) => ({ no: i + 1, date: n.date, headline: n.headline, summary: n.summary })))}
=== NEW (${now.filed}) ===
${now.text}
=== OLD (${before ? before.filed : 'ไม่มี'}) ===
${before ? before.text.slice(0, 20000) : ''}`;
  const t0 = Date.now();
  let best = null;
  for (let i = 0; i < 2 && Date.now() - t0 < 16000; i++) {
    const out = await geminiJSON(prompt, { timeoutMs: 16000, callMs: 16000, maxTokens: 4096 });
    if (!out) continue;
    const got = checkOutlook(out, now, before, news);
    console.log('[outlook]', ticker, 'guide', got.guide ? got.guide.dir || 'unclear' : out.guide ? 'rejected' : 'none', 'fears', `${got.fears.length}/${(out.fears || []).length}`, got.fears.length < 2 ? JSON.stringify(out).slice(0, 900) : '');
    if (!best || got.fears.length + Number(Boolean(got.guide)) > best.fears.length + Number(Boolean(best.guide))) best = got;
    if (got.fears.length >= 2 && (got.guide || !out.guide)) break;
  }
  return best && (best.fears.length || best.guide) ? best : null;
}

export async function getOutlook(ticker) {
  if (!dbConfigured()) return null;
  const rows = await db.select('sa_outlook', `select=*&ticker=eq.${encodeURIComponent(ticker)}`).catch(() => []);
  return rows[0] || null;
}
export const outlookIsOld = (row) => !row || !row.data || row.data.v !== V || Date.now() - new Date(row.checked_at).getTime() > 3 * DAY;

// Reads again when a new release is out, or once a month for the news side.
export async function refreshOutlook(ticker) {
  const row = await getOutlook(ticker);
  if (!outlookIsOld(row)) return { ok: true };
  if (!aiConfigured() || !dbConfigured()) return { ok: Boolean(row), error: 'ยังไม่ได้ตั้งค่า AI หรือฐานข้อมูล' };
  const now = new Date().toISOString();
  try {
    const list = await releases(ticker);
    if (!list.length) {
      await db.upsert('sa_outlook', [{ ticker, data: { v: V, none: true }, release: null, checked_at: now }]);
      return { ok: false, error: 'ยังไม่พบใบประกาศผลประกอบการของบริษัทนี้ที่ SEC' };
    }
    const relId = [list[0].id, list[0].update && list[0].update.id].filter(Boolean).join('+');
    const d0 = row && row.data;
    if (d0 && d0.v === V && row.release === relId && Date.now() - new Date(d0.writtenAt).getTime() < 30 * DAY) {
      await db.update('sa_outlook', `ticker=eq.${encodeURIComponent(ticker)}`, { checked_at: now });
      return { ok: true };
    }
    const news = (await getNews(ticker, 30).catch(() => [])) || [];
    const got = await read(ticker, list, news);
    if (!got) return { ok: Boolean(d0 && d0.fears), error: 'AI ยังสรุปไม่ผ่านการตรวจกับเอกสารจริง จะลองใหม่ให้คืนนี้' };
    const used = [...new Set(got.fears.map((f) => f.news).filter(Boolean))].map((i) => ({ i, t: news[i - 1].headline, url: news[i - 1].url }));
    await db.upsert('sa_outlook', [{ ticker, data: { v: V, ...got, news: used, filed: list[0].update ? list[0].update.filed : list[0].filed, url: list[0].update ? list[0].update.url : list[0].url, writtenAt: now }, release: relId, checked_at: now }]);
    return { ok: true };
  } catch (e) {
    console.log('[outlook]', ticker, e.message);
    return { ok: Boolean(row), error: 'อ่านใบประกาศไม่สำเร็จ จะลองใหม่ให้คืนนี้' };
  }
}
