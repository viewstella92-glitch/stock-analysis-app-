import { NextResponse } from 'next/server';
import { db, dbConfigured } from '@/lib/db';
import { getQuote } from '@/lib/finnhub';
import { notify } from '@/lib/notify';
import { answer } from '@/lib/answer';
import { stageOf } from '@/lib/swing';
import { thDate } from '@/lib/format';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// The same alert for the same stock: buy zone / target at most once a week, broken support (risk) once a day.
const COOLDOWN_MS = { zone: 7 * 86400000, add: 7 * 86400000, target: 7 * 86400000, support: 86400000 };

function authorized(req) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const h = req.headers.get('authorization') || '';
  return h === `Bearer ${secret}`;
}

const fmt = (v) => '$' + Number(v).toFixed(2);

export async function GET(req) {
  if (!authorized(req)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  if (!dbConfigured()) return NextResponse.json({ error: 'db not configured' }, { status: 500 });

  const alerts = await db.select('sa_alerts', 'select=*&active=eq.true');
  const tickers = [...new Set(alerts.map((a) => a.ticker))];
  const quotes = {};
  for (const t of tickers) quotes[t] = await getQuote(t, { fresh: true });

  // Alerts in 'auto' mode follow the stock's current automatic buy zone.
  const autoZones = {};
  const trends = {};
  const autos = {};
  const autoTickers = [...new Set(alerts.filter((a) => a.zone_mode === 'auto').map((a) => a.ticker))];
  if (autoTickers.length) {
    const rows = await db.select('sa_stocks', `select=ticker,auto&ticker=in.(${autoTickers.map(encodeURIComponent).join(',')})`);
    for (const r of rows) {
      autos[r.ticker] = r.auto || null;
      if (r.auto && r.auto.zones && r.auto.zones.accumulate) autoZones[r.ticker] = r.auto.zones.accumulate;
      if (r.auto && r.auto.levels) trends[r.ticker] = r.auto.levels.trend;
    }
  }

  const results = [];
  for (const a of alerts) {
    const q = quotes[a.ticker];
    if (!q) {
      results.push({ id: a.id, ticker: a.ticker, skipped: 'no quote' });
      continue;
    }
    const p = q.price;
    const isAuto = a.zone_mode === 'auto';
    const auto = isAuto ? autos[a.ticker] : null;
    if (isAuto && auto) {
      // no confirmed support right now → 0–0, so an old zone never triggers anything
      a.zone_low = autoZones[a.ticker] ? autoZones[a.ticker].low : 0;
      a.zone_high = autoZones[a.ticker] ? autoZones[a.ticker].high : 0;
    }
    // The plan the stock page shows: buy near the support, add at the next one, sell at the resistance.
    const plan = (auto && auto.swing) || null;
    const pass = auto ? answer(a.ticker, auto, p).pass : true;
    if (plan && plan.buy) { a.zone_low = plan.low; a.zone_high = plan.high; }
    const hasZone = Number(a.zone_high) > 0;
    const prev = a.state || {};
    const lastSent = prev.lastSent || {};
    const now = Date.now();
    const state = {
      // Buy zone = a support zone: inside it counts. Below it means the support broke — a warning, not "cheaper".
      inZone: hasZone && p >= Number(a.zone_low) && p <= Number(a.zone_high),
      belowSupport: a.notify_support ? p <= Number(a.notify_support) : isAuto && hasZone ? p < Number(a.zone_low) : false,
      aboveTarget: a.notify_target ? p >= Number(a.notify_target) : false,
      atAdd: Boolean(plan && stageOf(plan, p) === 'add' && p <= plan.add * 1.005),
      atSell: Boolean(plan && plan.sell && p >= plan.sell),
      lastSent: { ...lastSent },
    };

    // A zone she typed in herself always alerts; buy and add only while the business passes. Selling prices alert for every stock.
    state.muted = (state.inZone || state.atAdd) && !pass ? 'พื้นฐานยังไม่ผ่าน' : null;
    state.zoneOk = state.inZone && !state.muted;
    state.addOk = state.atAdd && !state.muted;
    const prevZoneOk = prev.zoneOk === undefined ? prev.inZone : prev.zoneOk;
    const soon = auto && auto.basis && auto.basis.nextEarnings;
    const days = soon ? (new Date(soon).getTime() - now) / 86400000 : null;
    const notes = `${trends[a.ticker] === 'down' ? ' · กราฟยังเป็นขาลง' : ''}${days !== null && days > -1 && days < 21 ? ` · งบออก ${thDate(soon, { year: false })} ดูงบก่อน` : ''}`;

    const triggers = [];
    const url = `/stock/${a.ticker}`;
    if (state.zoneOk && !prevZoneOk) {
      triggers.push(plan
        ? { kind: 'zone', subject: `${a.ticker} ถึงจุดซื้อ`, text: `ราคา ${fmt(p)} อยู่แถวแนวรับ ${fmt(a.zone_low)}–${fmt(a.zone_high)}${plan.sell ? ` · จุดขาย ${fmt(plan.sell)}` : ''}${notes}` }
        : { kind: 'zone', subject: `${a.ticker} เข้าโซนซื้อแล้ว`, text: `ราคา ${fmt(p)} อยู่ใน${a.zone_label || 'โซนซื้อ'} ${fmt(a.zone_low)}–${fmt(a.zone_high)}${isAuto ? '' : ' ที่คุณตั้งไว้'}` });
    }
    if (state.addOk && !prev.addOk) triggers.push({ kind: 'add', subject: `${a.ticker} ถึงจุดถัว`, text: `ราคา ${fmt(p)} ใกล้แนวรับถัดไป ${fmt(plan.add)} · ถัวเฉพาะเมื่องบยังดี${notes}` });
    if (state.atSell && !prev.atSell) triggers.push({ kind: 'target', key: 'sell', subject: `${a.ticker} ถึงจุดขายทำกำไร`, text: `ราคา ${fmt(p)} ถึงแนวต้าน ${fmt(plan.sell)} · ถ้าถืออยู่ ดูว่าจะขายไหม` });
    if (state.belowSupport && !prev.belowSupport) {
      const lvl = a.notify_support ? a.notify_support : a.zone_low;
      // A falling price alone is no reason to act on a long-term holding: automatic ones stay in the app.
      triggers.push({ kind: 'support', quiet: isAuto, subject: `${a.ticker} หลุดแนวรับ ${fmt(lvl)}`, text: `ราคาตอนนี้ ${fmt(p)} · เป็นเรื่องของราคา ถ้าถือยาวให้ดูว่าธุรกิจยังดีอยู่ไหม` });
    }
    if (state.aboveTarget && !prev.aboveTarget) {
      triggers.push({ kind: 'target', subject: `${a.ticker} ถึงเป้า ${fmt(a.notify_target)}`, text: `ราคาตอนนี้ ${fmt(p)} — พิจารณาขายทำกำไร` });
    }

    const fired = [];
    for (const t of triggers) {
      if (a.frequency === 'every' && lastSent[t.key || t.kind] && now - lastSent[t.key || t.kind] < COOLDOWN_MS[t.kind]) continue;
      const sent = await notify(t.quiet ? ['app'] : a.channels || ['app', 'push'], t.subject, t.text, url);
      state.lastSent[t.key || t.kind] = now;
      await db.insert('sa_alert_events', [{ alert_id: a.id, ticker: a.ticker, kind: t.kind, price: p, message: `${t.subject} · ${t.text}`, channels: sent }]);
      fired.push(t.kind);
    }

    const patch = { state, last_price: p, last_checked_at: new Date().toISOString() };
    if (a.zone_mode === 'auto') Object.assign(patch, { zone_low: a.zone_low, zone_high: a.zone_high });
    if (a.frequency === 'once' && fired.includes('zone')) patch.active = false;
    await db.update('sa_alerts', `id=eq.${a.id}`, patch);
    results.push({ id: a.id, ticker: a.ticker, price: p, fired });
  }

  return NextResponse.json({ ok: true, checked: alerts.length, results, at: new Date().toISOString() });
}
