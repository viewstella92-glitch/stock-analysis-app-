// What is the market afraid of, and did the company itself raise or cut its targets? Written for every stock, new ones included.
// Sources: the company's last two earnings releases at the SEC, and recent news headlines. Free Gemini does the reading.
// Guard rails: every point needs a phrase copied from a release (checked word for word), numbers must appear in that phrase,
// and "raised" or "cut" is only accepted when the phrases themselves say so or their numbers moved that way.
import { db, dbConfigured } from './db';
import { getCik, secHeaders } from './sec';
import { aiConfigured, geminiJSON, makeValidator } from './ai';
import { htmlToText, quoteChecker } from './filing';
import { getNews } from './finnhub';

const V = 5; // 5 = evidence must be a sentence, never a table row (its columns can be in any order); 4 = the target line is written by code, not by the AI; table rows and legal boilerplate are not evidence; 3 = find the phrases first, then put each into Thai; 2 = money is compared with its unit, and target changes announced between two reports are read too
const MIN_V = 5;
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
      const names = (list ? (await list.json()).directory.item : []).map((x) => x.name).filter((x) => /\.htm$/i.test(x) && /99|release/i.test(x));
      names.sort((a, b) => Number(/present|slide|deck/i.test(a)) - Number(/present|slide|deck/i.test(b)));
      let t = '', name = null;
      for (const x of names.slice(0, 3)) {
        const doc = await get(`${folder}/${x}`, 86400 * 7).catch(() => null);
        const y = doc ? htmlToText(await doc.text()) : '';
        if (/(revenue|sales)[^.]{0,80}(guidance|outlook)|(guidance|outlook)[^.]{0,80}(revenue|sales)/i.test(y) && /\$\s*\d/.test(y) && /(rais|increas|lower|reduc|updat|reaffirm)\w*[^.]{0,120}(guidance|outlook)|(guidance|outlook)[^.]{0,120}(rais|increas|lower|reduc|updat|reaffirm)/i.test(y)) { t = y; name = x; break; }
      }
      if (!/(guidance|outlook)/i.test(t) || !/revenue|sales/i.test(t)) continue;
      top.update = { id: r.accessionNumber[i], filed: r.filingDate[i], url: `${folder}/${name}`, text: legal(t).slice(0, 12000) };
      break;
    }
  }
  return out;
}

// The long list of risks at the end ("forward-looking statements") says nothing about this quarter.
export function legal(t) {
  return t.split('\n').filter((x) => !/forward-looking|risks and uncertainties|could cause (our )?actual results|safe harbor/i.test(x) && !/^[•·\s]*(our ability to|the (impact|effects?) of|expectations with respect to|successfully|obtain |manage |maintain |compete )/i.test(x)).join('\n');
}

// Is the phrase a full-year or a one-quarter target, and for which year? Read from the phrase, else from the nearest heading above it.
export function periodOf(text, quote) {
  const words = norm(quote).split(' ').slice(0, 18).join('[^A-Za-z0-9]+');
  let at = -1;
  try { at = text.search(new RegExp(words, 'i')); } catch {}
  const look = (x) => {
    const all = [...x.matchAll(/(first|second|third|fourth)[\s-]+(fiscal[\s-]+)?quarter|\bQ[1-4]\b|\b[1-4]Q\d\d|next quarter|(full|fiscal)[\s-]+(fiscal[\s-]+)?year|\bFY\s?\d|\b(for|in) (fiscal )?20\d\d\b|20\d\d (guidance|outlook|targets)/gi)];
    const m = all[all.length - 1];
    if (!m) return null;
    const near = x.slice(Math.max(0, m.index - 30), m.index + 60).match(/20\d\d/);
    return { kind: /quarter|\bQ[1-4]|[1-4]Q/i.test(m[0]) ? 'quarter' : 'year', year: near ? near[0] : null };
  };
  const own = [...quote.matchAll(/(quarter|\bQ[1-4]\b)|(full|fiscal)[\s-]+year|\b(for|in) (fiscal )?20\d\d|20\d\d (revenue|guidance|outlook)/gi)];
  if (own.length) return { kind: own.some((m) => m[1]) ? 'quarter' : 'year', year: (quote.match(/20\d\d/) || [null])[0] };
  return at < 0 ? null : look(text.slice(Math.max(0, at - 700), at));
}
const norm = (x) => String(x).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// "$23,081 to $23,365" in a table in millions → 23.1–23.4 พันล้านดอลลาร์
export function targetText(quote, period, tableUnit) {
  const t = quote.replace(/\b(fiscal|fy|year|in|for)?\s*20\d\d\b/gi, ' ');
  const m = [...t.matchAll(/\$\s*(\d[\d,]*(?:\.\d+)?)\s*(trillion|billion|million|tn|bn|mn|[tbm])?\b/gi)].slice(0, 2).map((x) => [Number(x[1].replace(/,/g, '')), x[2] ? EU[x[2].toLowerCase()] : 0]);
  if (!m.length || !/revenue|sales/i.test(quote)) return null;
  const unit = m.map((x) => x[1]).find(Boolean) || tableUnit;
  if (!unit) return null;
  const v = m.map(([n, u]) => n * (u || unit)).filter((x, i, l) => !i || (x > l[0] && x < l[0] * 1.3));
  const big = v[0] >= 1e9, f = (x) => (big ? (x / 1e9).toFixed(x >= 1e10 ? 1 : 2) : Math.round(x / 1e6).toLocaleString('en-US'));
  const pm = quote.match(/plus or minus\s*(\d+(?:\.\d+)?)\s*%/i);
  return `บริษัทคาดว่ายอดขาย${period ? (period.kind === 'year' ? `ทั้งปี${period.year ? ` ${period.year} ` : ''}` : 'ไตรมาสถัดไป') : ''}จะอยู่ที่ ${[...new Set(v.map(f))].join('–')} ${big ? 'พันล้าน' : 'ล้าน'}ดอลลาร์${pm ? ` บวกลบ ${pm[1]}%` : ''}`;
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
// sameYear: the caller knows both phrases are full-year targets for the same year.
export function direction(now, before, sameYear = false) {
  const flat = (q) => q.toLowerCase().replace(/[^a-z0-9.%$]+/g, ' ').trim();
  if (before && flat(now) === flat(before)) return 'same';
  const said = TARGET.test(now) ? (UP.test(now) && !DOWN.test(now) ? 'up' : DOWN.test(now) && !UP.test(now) ? 'down' : /reaffirm|reiterat|maintain/i.test(now) ? 'same' : null) : null;
  let moved = null;
  if (before) {
    const a = mid(now), b = mid(before), ya = now.match(YEAR) || [], yb = before.match(YEAR) || [];
    const samePeriod = ya.length && yb.length && ya.some((y) => yb.includes(y)) && !/quarter/i.test(now + before);
    const ok = samePeriod || (sameYear && !(ya.length && yb.length) && !/quarter|\b[1-4]Q|Q[1-4]\b/i.test(now + before));
    if (a && b && a.kind === b.kind && ok && b.v > 0) moved = a.v / b.v > 1.005 ? 'up' : a.v / b.v < 0.995 ? 'down' : 'same';
  }
  return said && moved && said !== moved ? null : moved || said;
}

// Money in the Thai line must be the same amount as in the English phrase, units included (10.75 พันล้าน = $10,750mn).
const TU = { ล้านล้าน: 1e12, แสนล้าน: 1e11, หมื่นล้าน: 1e10, พันล้าน: 1e9, ร้อยล้าน: 1e8, สิบล้าน: 1e7, ล้าน: 1e6 };
const EU = { trillion: 1e12, tn: 1e12, t: 1e12, billion: 1e9, bn: 1e9, b: 1e9, million: 1e6, mn: 1e6, mm: 1e6, m: 1e6 };
export function sameNumbers(text, quote, tableUnit = 0) {
  const dollars = [];
  const en = [...quote.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(trillion|billion|million|tn|bn|mn|mm|[tbm])?\b/gi)].map((m) => [Number(m[1].replace(/,/g, '')), m[2] ? EU[m[2].toLowerCase()] : 0]);
  en.forEach(([n, u], i) => { const k = u || (en[i + 1] && en[i + 1][1]) || (en.some((x) => x[1]) ? 0 : tableUnit); if (k) dollars.push(n * k); });
  let ok = true;
  const rest = text.replace(/(\d[\d,]*(?:\.\d+)?)\s*(ล้านล้าน|แสนล้าน|หมื่นล้าน|พันล้าน|ร้อยล้าน|สิบล้าน|ล้าน)/g, (_, n, u) => {
    const v = Number(n.replace(/,/g, '')) * TU[u];
    if (!dollars.some((d) => Math.abs(v / d - 1) <= 0.015)) ok = false;
    return ' ';
  });
  return ok && makeValidator(quote)(rest);
}

const TH = /[\u0e00-\u0e7f]{6}/;
// A table row ("Debt, non-current 4,103.2 14,003.3") does not say which column is which year, so it is not evidence.
export const sentence = (q) => (q.match(/\d[\d,.]*/g) || []).length < 2 || /\b(was|were|is|are|be|has|have|had|will|expects?|increas\w*|decreas\w*|declin\w*|grew|rose|fell|up|down|compared|versus|reached|totall?ed|became|lower|higher|improv\w*)\b/i.test(q.replace(/\(used in\)|provided by/gi, ''));
// "Coming true" needs a phrase that shows a change or trouble, not just a level ("margin was 66%").
const WORSE = /decreas|declin|\bdown\b|\bfell\b|lower|loss|pressure|compress|increas|\bup\b|higher|weak|soft|slow|delay|no earlier|intensif|not include|incur|reject|versus|compared|flat|unfavorable|impair|\bfrom \$?\d/i;
const arr = (x) => (Array.isArray(x) ? x : []);
const EASY = 'ภาษาไทยง่ายๆ เหมือนเล่าให้เพื่อนที่ไม่มีพื้นฐานการเงินฟัง ประโยคสั้น ห้ามแนะนำให้ซื้อหรือขาย ห้ามทำนายราคา';

// Small separate questions: 1) copy the phrases, 2) say in Thai what each phrase says. Every phrase is checked before it is used.
async function read(ticker, [now, before], news) {
  const main = trim(legal(now.text)), old = before ? trim(legal(before.text), 14000, 22000) : '';
  const up = now.update ? now.update.text : '';
  const inMain = quoteChecker(`${main}\n${up}`), inOld = quoteChecker(`${old}\n${main}`), inNews = news.map((n) => quoteChecker(`${n.headline}. ${n.summary}`));
  const ask = (q, ms = 14000) => geminiJSON(q, { timeoutMs: ms, callMs: ms, maxTokens: 3000 });

  const askGuide = `Find the company's own revenue (or sales) target for the FULL YEAR in the documents of ${ticker}. If there is no full-year revenue target, use the next-quarter revenue target. If there is no revenue target at all, return {"quote": null}.
${up ? 'The UPDATE is newer than NEW: if it states a target, take the quote from UPDATE and quoteBefore from NEW.\n' : ''}Copy word for word, 5-35 consecutive words, including the figures.
JSON: {"quote": "the newest target", "quoteBefore": "the earlier target for the SAME period${up ? ', from NEW' : ', from OLD'}, or null", "period": "year" or "quarter"}
${up ? `=== UPDATE (${now.update.filed}) ===\n${up}\n` : ''}=== NEW (${now.filed}) ===\n${main}\n=== OLD ===\n${old}`;
  const [g0, f] = await Promise.all([
    ask(askGuide),
    ask(`You help a holder of ${ticker} check the worries about the company against its newest earnings release.
1. Think of up to 4 specific worries about this company (from NEWS, or things that got worse in NEW). Not about the share price, famous investors, or the market in general.
2. For each, copy the sentence or phrase from NEW (not from NEWS) that best shows whether the worry is coming true. 6-35 consecutive words, word for word, with the figures. Different phrases for each.
JSON: {"items": [{"worry": "short English description", "quote": "copied from NEW", "news": number of the NEWS item or null}]}
NEWS: ${JSON.stringify(news.map((n, i) => ({ no: i + 1, headline: n.headline, summary: n.summary })))}
=== NEW (${now.filed}) ===\n${main}`),
  ]);

  let g = g0;
  if (!(g && g.quote && inMain(g.quote)) && /(revenue|sales)/i.test(main) && GUIDE.test(main)) g = (await ask(askGuide)) || g; // the small model sometimes misses it the first time
  GUIDE.lastIndex = 0;
  const picked = [];
  if (g && g.quote && inMain(g.quote)) picked.push({ guide: true, quote: String(g.quote), before: g.quoteBefore && g.quoteBefore !== g.quote && inOld(g.quoteBefore) ? String(g.quoteBefore) : g.quoteBefore && inOld(g.quoteBefore) && old && quoteChecker(old)(g.quoteBefore) ? String(g.quoteBefore) : null });
  for (const x of arr(f && f.items)) {
    if (x && x.quote && !sentence(String(x.quote))) continue;
    if (!x || !x.quote || !x.worry || picked.some((y) => y.quote === x.quote)) continue;
    const n = news[Number(x.news) - 1] ? Number(x.news) : null;
    if (inMain(x.quote)) picked.push({ worry: String(x.worry), quote: String(x.quote), news: n });
    else if (n && inNews[n - 1](x.quote)) picked.push({ worry: String(x.worry), quote: String(x.quote), news: n, onlyNews: true });
  }
  if (!picked.length) { console.log('[outlook]', ticker, 'no usable phrase', JSON.stringify({ g, f }).slice(0, 700)); return null; }

  const tableUnit = /in millions/i.test(main) ? 1e6 : /in thousands/i.test(main) ? 1e3 : 0;
  const good = (x, w) => w && w.text && TH.test(w.text) && String(w.text).length <= 260 && sameNumbers(String(w.text), x.quote, tableUnit) && (x.guide || (w.title && TH.test(w.title) && String(w.title).length <= 60));
  const done = new Map();
  let watch = null;
  for (let i = 0; i < 2; i++) {
    const todo = picked.map((x, k) => ({ x, no: k + 1 })).filter((y) => !y.x.guide && !done.has(y.x));
    if (!todo.length) break;
    const out = await ask(`เขียนคำอธิบายภาษาไทยให้แต่ละข้อ จากหลักฐานภาษาอังกฤษ (quote) ของข้อนั้นเท่านั้น หุ้น ${ticker}
- text: 1 ประโยค บอกว่า quote พูดว่าอะไร ${EASY}
- ชื่อบริษัท สินค้า และคน ให้คงเป็นภาษาอังกฤษ ศัพท์เทคนิคให้แปลเป็นคำง่ายๆ
- ตัวเลขใน text ต้องตรงกับ quote เท่านั้น จำนวนเงินเขียนเป็น "พันล้านดอลลาร์" หรือ "ล้านดอลลาร์"${tableUnit === 1e6 ? ' (ถ้า quote ไม่บอกหน่วย หน่วยคือล้านดอลลาร์)' : ''}
- ข้อที่ kind เป็น target: text ขึ้นต้นว่า "บริษัทคาดว่า" บอกแค่เป้าและช่วงเวลา (ทั้งปีหรือไตรมาส) ไม่ต้องบอกว่าเพิ่มหรือลด
- ข้อที่ kind เป็น worry: title คือชื่อความกังวลภาษาไทยสั้นๆ ไม่เกิน 8 คำ และ state เลือกจาก "real" = quote แสดงว่าแย่ลงชัดเจนแล้ว, "no" = quote แสดงว่ายังไม่เป็นอย่างที่กังวล, "wait" = quote ยังบอกไม่ได้
${i ? '- รอบก่อนข้อเหล่านี้ไม่ผ่าน เพราะไม่ได้เขียนเป็นภาษาไทย หรือตัวเลขหรือหน่วยไม่ตรงกับ quote\n' : ''}ตอบเป็น JSON: {"items": [{"no": 1, "title": "", "text": "", "state": ""}], "watch": "งบรอบหน้าควรดูตัวเลขอะไรของบริษัทนี้ 1 ประโยค"}
${JSON.stringify(todo.map(({ x, no }) => ({ no, kind: x.guide ? 'target' : 'worry', worry: x.worry, quote: x.quote })))}`, 12000);
    for (const w of arr(out && out.items)) { const y = todo.find((t) => t.no === Number(w && w.no)); if (y && good(y.x, w)) done.set(y.x, w); }
    if (!watch && out && out.watch && TH.test(out.watch) && !/\d{3}/.test(out.watch)) watch = String(out.watch).slice(0, 160);
  }

  // Second look: wrong translations (locomotive is not a motorbike) and anything that says more than its phrase.
  if (done.size) {
    const items = picked.map((x, k) => ({ x, no: k + 1 })).filter((y) => done.has(y.x));
    const fix = await ask(`ตรวจคำแปลภาษาไทยเทียบกับ quote ภาษาอังกฤษทีละข้อ มองหาคำที่แปลผิด สะกดผิด หรือพูดเกิน quote
ตอบเฉพาะข้อที่ต้องแก้ เป็น JSON: {"fix": [{"no": 1, "title": "ชื่อที่ถูก", "text": "ข้อความที่ถูก"}]} ถ้าถูกหมดให้ fix เป็น []
${JSON.stringify(items.map(({ x, no }) => ({ no, title: done.get(x).title, text: done.get(x).text, quote: x.quote })))}`, 9000);
    for (const w of arr(fix && fix.fix)) { const y = items.find((t) => t.no === Number(w && w.no)); const next = y && { ...done.get(y.x), title: w.title || done.get(y.x).title, text: w.text }; if (next && good(y.x, next)) done.set(y.x, next); }
  }

  let guide = null;
  const gx = picked.find((x) => x.guide);
  if (gx) {
    const all = `${up}\n${main}`, p = periodOf(all, gx.quote), q = gx.before ? periodOf(`${old}\n${main}`, gx.before) : null;
    const text = targetText(gx.quote, p, tableUnit);
    // A full-year target keeps the same year from one report to the next, except when the newest report closes the year.
    const closing = /fourth[\s-]+(fiscal[\s-]+)?quarter|Q4\b|full[\s-]+(fiscal[\s-]+)?year (20\d\d )?results/i.test(main.slice(0, 1500));
    const same = Boolean(p && q && p.kind === 'year' && q.kind === 'year' && (p.year && q.year ? p.year === q.year : !closing));
    if (text) guide = { dir: p && p.kind === 'year' ? direction(gx.quote, gx.before, same) : null, text, quote: gx.quote, before: p && p.kind === 'year' ? gx.before : null, update: Boolean(up && quoteChecker(up)(gx.quote)) };
  }
  const fears = picked.filter((x) => !x.guide && done.has(x)).slice(0, 3).map((x) => { const w = done.get(x); return { t: String(w.title), st: x.onlyNews || /slight/i.test(x.quote) || (w.state === 'real' && !WORSE.test(x.quote)) ? 'wait' : ['real', 'no'].includes(w.state) ? w.state : 'wait', text: String(w.text), quote: x.quote, news: x.news, onlyNews: Boolean(x.onlyNews) }; });
  console.log('[outlook]', ticker, 'guide', guide ? guide.dir || 'unclear' : 'none', 'fears', fears.length, 'of', picked.length);
  return guide || fears.length ? { guide, fears, watch } : null;
}

export async function getOutlook(ticker) {
  if (!dbConfigured()) return null;
  const rows = await db.select('sa_outlook', `select=*&ticker=eq.${encodeURIComponent(ticker)}`).catch(() => []);
  const row = rows[0];
  return row ? { ...row, data: row.data && row.data.v >= MIN_V ? row.data : null } : null; // older versions could hold a wrong figure: not shown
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
    if (!got) {
      // e.g. a release made of tables only: try again in a few days instead of every run
      await db.upsert('sa_outlook', [{ ticker, data: d0 && d0.v === V ? d0 : { v: V, none: true }, release: d0 && d0.v === V ? row.release : null, checked_at: now }]);
    }
    if (!got) return { ok: Boolean(d0 && d0.fears), error: 'ใบประกาศล่าสุดยังสรุปให้ไม่ได้ เพราะหาข้อความที่ใช้เป็นหลักฐานไม่พอ จะลองใหม่ให้เองใน 3 วัน' };
    const used = [...new Set(got.fears.map((f) => f.news).filter(Boolean))].map((i) => ({ i, t: news[i - 1].headline, url: news[i - 1].url }));
    await db.upsert('sa_outlook', [{ ticker, data: { v: V, ...got, news: used, filed: list[0].filed, url: list[0].url, update: list[0].update ? { filed: list[0].update.filed, url: list[0].update.url } : null, writtenAt: now }, release: relId, checked_at: now }]);
    return { ok: true };
  } catch (e) {
    console.log('[outlook]', ticker, e.message);
    return { ok: Boolean(row), error: 'อ่านใบประกาศไม่สำเร็จ จะลองใหม่ให้คืนนี้' };
  }
}
