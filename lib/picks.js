// The list of the month: the whole leading fifth by momentum. Picking a few "best" ones from it is deliberately not done —
// adding profit filters removed the whole advantage in the 14-year test (lib/edge.js, rule "combo").
import { unstable_cache } from 'next/cache';
import { db, dbConfigured } from './db';
import { getMomentum, place } from './momentum';
import { getSecFundamentals } from './sec';
import { getYearsOfBars } from './ohlc';
import { businessHealth } from './business';
import { trackPicks } from './picktrack';

const LENDERS = new Set(['JPM', 'BAC', 'WFC', 'C', 'GS', 'MS', 'AXP']);
const GOOD = { sales: 'ยอดขายโตต่อเนื่อง', margin: 'กำไรต่อยอดขายดี', cash: 'กำไรเป็นเงินสดจริง', debt: 'หนี้ไม่หนัก', shares: 'ไม่ได้ออกหุ้นเพิ่มเร็ว' };
const BAD = { sales: 'ยอดขายรายปีหดตัว', margin: 'กำไรต่อยอดขายแย่ลงในรอบ 5 ปี หรือยังขาดทุน', cash: 'เงินสดเหลือไม่พอลงทุน', debt: 'หนี้หนัก', shares: 'ออกหุ้นเพิ่มเร็ว' };
const nyMonth = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }).slice(0, 7);

export function describe(s, closes, lender) {
  const good = [], bad = [];
  if (s) {
    const fresh = s.revenue && s.netIncome && (Date.now() - new Date(s.revenue.end)) / 86400000 < 200;
    if (fresh && s.revenue.yoy !== null && s.netIncome.yoy !== null) {
      if (s.revenue.yoy > 0 && s.netIncome.yoy > 0) good.push('ไตรมาสล่าสุดรายได้และกำไรโต');
      else if (s.revenue.yoy < 0 && s.netIncome.yoy < 0) bad.push('ไตรมาสล่าสุดรายได้และกำไรลด');
      else if (s.netIncome.yoy < 0) bad.push('ไตรมาสล่าสุดกำไรลด');
    }
    for (const c of businessHealth(s.annual, lender ? 'bank' : '').checks) {
      if (c.status === 'good') good.push(GOOD[c.key]);
      if (c.status === 'bad') bad.push(BAD[c.key]);
    }
  }
  let top = 0, drop = 0;
  for (const c of closes.slice(-252)) { top = Math.max(top, c); drop = Math.max(drop, 1 - c / top); }
  if (drop >= 0.2) bad.push(`ในรอบปีเคยร่วง ${Math.round(drop * 100)}% จากยอด`);
  return { good, bad, known: Boolean(s) };
}

const list = () => db.select('sa_picks', 'select=month,day,picks,universe,info,created_at&order=month.asc');
export const latestPicks = async () => (dbConfigured() ? (await db.select('sa_picks', 'select=month,day,picks&order=month.desc&limit=1').catch(() => []))[0] || null : null);

// Publishes this month's list once; afterwards the database refuses to change the stocks.
export async function ensurePicks() {
  const month = nyMonth();
  const have = await db.select('sa_picks', `select=month&month=eq.${month}`);
  if (have.length) return false;
  const m = await getMomentum();
  if ((Date.now() - new Date(m.day)) / 86400000 > 7) throw new Error(`old prices (${m.day})`);
  const lead = m.list.filter((x) => place(m.list, x.mom).group === 'lead');
  const info = {};
  for (let i = 0; i < lead.length; i += 6) {
    await Promise.all(lead.slice(i, i + 6).map(async ({ t }) => {
      const [s, d] = await Promise.all([getSecFundamentals(t).catch(() => null), getYearsOfBars(t, 1.3)]);
      const closes = d ? d.bars.map((b) => b.close) : [];
      info[t] = { name: s ? s.company : null, ...describe(s, closes, LENDERS.has(t)) };
    }));
  }
  // A failed data source must not be locked in for a month.
  if (Object.values(info).filter((p) => p.known).length < lead.length * 0.8) throw new Error('too little business data');
  await db.insert('sa_picks', [{ month, day: m.day, picks: lead, universe: m.list.map((x) => x.t), info }]).catch((e) => { if (!/409|duplicate/.test(e.message)) throw e; });
  return true;
}

async function measure() {
  const records = await list();
  const years = Math.max(0.5, (Date.now() - new Date(records[0].day)) / 31557600000 + 0.2);
  const done = (d) => (d.lastOpen ? d.bars.slice(0, -1) : d.bars).filter((b) => b.adj).map(({ date, adj }) => ({ date, adj }));
  const spy = await getYearsOfBars('SPY', years);
  if (!spy) throw new Error('no market data');
  const all = [...new Set(records.flatMap((r) => [...r.universe, ...r.picks.map((p) => p.t)]))];
  const bars = {};
  let ok = 0;
  for (let i = 0; i < all.length; i += 12) await Promise.all(all.slice(i, i + 12).map(async (t) => { const d = await getYearsOfBars(t, years); if (d) { bars[t] = done(d); ok += 1; } }));
  if (ok < all.length * 0.9) throw new Error('too few prices');
  return trackPicks(records, bars, done(spy));
}

export async function getPicks() {
  const failed = await ensurePicks().then(() => null, (e) => e.message);
  if (failed) console.log('[picks]', failed);
  const records = await list();
  if (!records.length) throw new Error(failed || 'no list yet');
  const now = records[records.length - 1];
  const before = records[records.length - 2];
  const slot = Math.floor((Date.now() / 1000 - 79200) / 86400); // new each day after the US close
  const track = await unstable_cache(measure, ['picks-1', now.month, String(slot)], { revalidate: 172800 })().catch((e) => { console.log('[picks]', e.message); return null; });
  const names = (r) => new Set(r.picks.map((p) => p.t));
  return {
    month: now.month, day: now.day, published: now.created_at, picks: now.picks.map((p) => ({ ...p, ...(now.info[p.t] || { good: [], bad: [], known: false }) })), total: now.universe.length, track,
    fresh: before ? now.picks.filter((p) => !names(before).has(p.t)).map((p) => p.t) : null,
    gone: before ? before.picks.filter((p) => !names(now).has(p.t)).map((p) => p.t) : null,
  };
}
