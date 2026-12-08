// Short news ("บูลเล่าข่าว"): Finnhub headlines → Thai one-liners + mood via free Gemini.
// Cached for 30 minutes so the free AI quota is barely touched.
import { unstable_cache } from 'next/cache';
import { getShortNews, getMarketNews } from './finnhub';
import { geminiJSON, makeValidator } from './ai';

const GOOD = /\b(beat|beats|surge|surges|soar|soars|jump|jumps|rall(y|ies)|upgrade[sd]?|record|raises?|gains?|rises?|buyback|approv(al|ed|es)|wins?|tops?|strong|boost|outperform)/i;
const BAD = /\b(miss(es|ed)?|plunge[sd]?|drops?|fall(s|en)?|slump(s|ed)?|downgrade[sd]?|cuts?|lawsuit|probe|recall|layoffs?|warns?|sinks?|tumble[sd]?|loss(es)?|declines?|fine[sd]?|weak|halt|investigation|crash)/i;

const FOREIGN = /[\u0400-\u04FF\u0590-\u06FF\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/; // AI slipped in another script

// Keep only news that is really about this company (Finnhub's company feed also returns loosely related stories).
function aboutCompany(n, ticker, name) {
  const text = `${n.headline} ${n.summary}`;
  if (new RegExp(`(^|[^A-Za-z])\\$?${ticker}([^A-Za-z]|$)`).test(text)) return true;
  const word = (name || '').replace(/,?\s+(Inc|Corp|Corporation|Ltd|Holdings|Co|Company|PLC|N\.V\.|S\.A\.)\b.*$/i, '').split(/\s+/)[0];
  return word && word.length >= 3 ? new RegExp(`\\b${word.replace(/[^A-Za-z0-9]/g, '')}`, 'i').test(text) : false;
}

function guessMood(text) {
  const g = GOOD.test(text);
  const b = BAD.test(text);
  if (g && !b) return 'good';
  if (b && !g) return 'bad';
  return 'neutral';
}

async function translate(all) {
  if (!all.length) return {};
  const input = all.map((n) => ({ id: n.id, หุ้น: n.ticker || 'ตลาด', headline: n.headline, summary: n.summary.slice(0, 280) }));
  const prompt = `สรุปข่าวหุ้นแต่ละข่าวเป็นภาษาไทยสั้นๆ ที่คนทั่วไปอ่านเข้าใจ (ไม่เกิน 2 ประโยค ประมาณ 25-40 คำ) และบอกว่าข่าวนี้ดี ร้าย หรือกลางๆ ต่อหุ้นตัวนั้น
กฎ: ใช้เฉพาะข้อมูลในข่าว ห้ามใส่ตัวเลขที่ไม่มีในข่าว ห้ามแนะนำให้ซื้อหรือขาย
ตอบเป็น JSON: {"items":[{"id":"...","th":"สรุปภาษาไทย","mood":"good|bad|neutral"}]}
ข่าว: ${JSON.stringify(input)}`;
  const out = await geminiJSON(prompt);
  const map = {};
  for (const r of (out && Array.isArray(out.items) ? out.items : [])) {
    const src = all.find((n) => n.id === String(r.id));
    if (!src) continue;
    const th = typeof r.th === 'string' ? r.th.trim() : '';
    // Guard rail: drop the Thai line if it contains a number that isn't in the original news.
    const ok = th && !FOREIGN.test(th) && makeValidator(`${src.headline} ${src.summary}`)(th);
    map[src.id] = { th: ok ? th : null, mood: ['good', 'bad', 'neutral'].includes(r.mood) ? r.mood : null };
  }
  return map;
}

async function build(key, { ai = true } = {}) {
  const pairs = key ? key.split('|').map((x) => x.split('~')) : [];
  const tickers = pairs.map((p) => p[0]);
  const [raw, market] = await Promise.all([
    Promise.all(pairs.map(([t]) => getShortNews(t, { days: 3, limit: 12 }))),
    getMarketNews(4),
  ]);
  const perStock = raw.map((list, i) => list.filter((n) => aboutCompany(n, pairs[i][0], pairs[i][1])).slice(0, 3));
  const all = [];
  perStock.forEach((list, i) => list.forEach((n) => all.push({ ...n, ticker: tickers[i] })));
  market.forEach((n) => all.push({ ...n, ticker: null }));
  const th = ai ? await translate(all) : {};
  // If the free AI failed (timeout / quota), don't let the cache keep the English version for 30 minutes:
  // throw so nothing is stored, and the next visit tries again.
  if (ai && all.length && Object.values(th).filter((t) => t.th).length < all.length / 2) throw new Error('translate-failed');
  const finish = (n) => {
    const t = th[n.id] || {};
    return { ...n, th: t.th || null, mood: t.mood || guessMood(`${n.headline} ${n.summary}`), ai: Boolean(t.th) };
  };
  return {
    stocks: tickers.map((t, i) => ({ ticker: t, items: perStock[i].map((n) => finish({ ...n, ticker: t })) })).filter((g) => g.items.length),
    market: market.map((n) => finish({ ...n, ticker: null })),
    generatedAt: new Date().toISOString(),
  };
}

const cached = unstable_cache((key) => build(key), ['short-news-v3'], { revalidate: 1800, tags: ['short-news'] });

// stocks: [{ ticker, name }]
export async function getStories(stocks) {
  const seen = new Set();
  const key = stocks
    .filter((s) => !seen.has(s.ticker) && seen.add(s.ticker))
    .sort((a, b) => a.ticker.localeCompare(b.ticker))
    .map((s) => `${s.ticker}~${(s.name || '').replace(/[|~]/g, ' ')}`)
    .join('|');
  try {
    return await cached(key);
  } catch {
    // AI unavailable right now: show the original headlines (not cached), marked as untranslated.
    return { ...(await build(key, { ai: false })), aiFailed: true };
  }
}
