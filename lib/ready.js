// Numbers behind the one-word answer (lib/answer.js), and what buying at different moments did (research/timing).
// 349 good US businesses, every month 2013-2023, held three years. med = middle result, lost = share that lost money.
export const WHEN = [
  { max: 5, name: 'ใกล้จุดสูงสุด', med: 36, lost: 21 },
  { max: 20, name: 'ร่วง 5–20%', med: 35, lost: 22 },
  { max: 40, name: 'ร่วง 20–40%', med: 25, lost: 29 },
  { max: 101, name: 'ร่วงเกิน 40%', med: 18, lost: 39 },
];
export const ANY = { med: 33, lost: 24 };
export const REBOUND = { med: 14, lost: 40 };
export const whenOf = (drop) => WHEN.find((w) => drop < w.max) || WHEN[3];

// Saved with each analysis.
export function readyFacts({ priceStatus, implied, pe, history, signs, review }) {
  const closes = (history || []).map((b) => b.close);
  return {
    price: priceStatus,
    need: implied && implied.kind === 'profit' ? { g: implied.g, past: implied.past, of: implied.pastOf } : null,
    pe: pe > 0 ? pe : null,
    top: closes.length >= 200 ? Math.max(...closes) : null,
    warn: signs.signs.filter((s) => s.state === 'warn' || s.state === 'bad').map((s) => s.title),
    worse: review ? review.rows.filter((r) => r.st === 'down' && r.key !== 'expect').map((r) => r.title) : [],
  };
}

export function dropNow(top, price) {
  return top > 0 && price > 0 ? Math.max(0, (1 - price / top) * 100) : null;
}
