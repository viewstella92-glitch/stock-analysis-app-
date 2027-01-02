// A diary of what the current rules said, so they can be judged later on real outcomes instead of old data.
// buy: good business reached a big support. add: reached the next one. target: first target reached. exit: met the condition to sell.
import { db } from './db';
import { answer } from './answer';

const DAY = 86400000;
export const REPEAT = 90; // the same signal for the same stock counts once in 90 days
export const KINDS = { buy: 'บอกว่าถึงจุดซื้อ', add: 'บอกว่าถึงจุดถัว', target: 'ถึงเป้าแรก', exit: 'เข้าเงื่อนไขขาย' };

export function signalsOf(ticker, auto) {
  const a = answer(ticker, auto, auto.analyzedPrice);
  return [a.pass && a.stage === 'buy' && 'buy', a.pass && a.stage === 'add' && 'add', a.stage === 'sell' && 'target', a.exit && a.exit.k === 'sell' && 'exit'].filter(Boolean);
}

export async function logSignals(ticker, auto, day) {
  const now = signalsOf(ticker, auto);
  if (!now.length) return [];
  const since = new Date(new Date(day).getTime() - REPEAT * DAY).toISOString().slice(0, 10);
  const have = await db.select('sa_signals', `select=kind&ticker=eq.${encodeURIComponent(ticker)}&day=gte.${since}`);
  const fresh = now.filter((k) => !have.some((h) => h.kind === k));
  if (fresh.length) await db.insert('sa_signals', fresh.map((kind) => ({ ticker, kind, day, price: auto.analyzedPrice, info: { type: auto.exit && auto.exit.type, target: auto.swing && auto.swing.sell, v: auto.v } })));
  return fresh;
}

// bars and market: daily, oldest first. Results after 126 and 252 trading days; until then only "so far".
export function outcome(s, bars, market) {
  const i = (bars || []).findIndex((b) => b.date >= s.day), m0 = (market || []).findIndex((b) => b.date >= s.day);
  if (i < 0 || m0 < 0) return { ...s, held: 0, now: null };
  const from = bars[i].close, at = (n) => (i + n < bars.length && m0 + n < market.length ? { move: (bars[i + n].close / from - 1) * 100, market: (market[m0 + n].close / market[m0].close - 1) * 100 } : null);
  const held = Math.min(bars.length - 1 - i, market.length - 1 - m0);
  const t = Number(s.info && s.info.target) || null;
  return { ...s, held, from, now: at(held), m6: at(126), y1: at(252), hit: s.kind === 'buy' && t ? bars.slice(i + 1, i + 253).some((b) => b.high >= t) : null };
}
