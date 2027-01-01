import { NextResponse } from 'next/server';
import { db, dbConfigured } from '@/lib/db';
import { getQuote } from '@/lib/finnhub';
import { notify } from '@/lib/notify';
import { isPlan, planState } from '@/lib/plan';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// The same alert for the same stock: buy zone / target at most once a week, broken support (risk) once a day.
const COOLDOWN_MS = { zone: 7 * 86400000, target: 7 * 86400000, support: 86400000 };
const NOT_WORTH_IT = ['expensive', 'trap']; // in the zone, but the app itself thinks it's a bad buy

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
    const hasZone = Number(a.zone_high) > 0;
    const prev = a.state || {};
    const lastSent = prev.lastSent || {};
    const now = Date.now();
    const state = {
      // Buy zone = a support zone: inside it counts. Below it means the support broke — a warning, not "cheaper".
      inZone: hasZone && p >= Number(a.zone_low) && p <= Number(a.zone_high),
      belowSupport: a.notify_support ? p <= Number(a.notify_support) : isAuto && hasZone ? p < Number(a.zone_low) : false,
      aboveTarget: a.notify_target ? p >= Number(a.notify_target) : false,
      lastSent: { ...lastSent },
    };

    const plan = isPlan(a.zone_label) && a.notify_support && a.notify_target ? planState(a, p, prev) : null;
    if (plan) Object.assign(state, { inZone: plan.inZone, belowSupport: plan.belowSupport, aboveTarget: plan.aboveTarget, entered: plan.entered });

    // A zone she typed in herself always alerts; the automatic one only when the verdict isn't expensive/trap.
    state.muted = state.inZone && auto && NOT_WORTH_IT.includes(auto.verdict) ? auto.verdictLabel : null;
    state.zoneOk = state.inZone && !state.muted;
    const prevZoneOk = prev.zoneOk === undefined ? prev.inZone : prev.zoneOk;

    // Entering the zone in a downtrend did no better than a random day in the 2-year replay (/score): app only, no push.
    state.quiet = Boolean(isAuto && state.zoneOk && trends[a.ticker] === 'down');

    const triggers = [];
    const url = `/stock/${a.ticker}`;
    if (plan) {
      const exits = `ตัดขาดทุน ${fmt(a.notify_support)} · เป้า ${fmt(a.notify_target)}`;
      if (plan.kind !== 'held' && plan.entered && !prev.entered && plan.inZone) triggers.push({ kind: 'zone', subject: `${a.ticker} ถึงจุดเข้าตามแผน`, text: `ราคา ${fmt(p)} · ${exits}${plan.kind === 'break' ? ' · แผนนี้รอให้ปิดเหนือก่อน ระหว่างวันอาจหลอก' : ''}` });
    } else if (state.zoneOk && (!prevZoneOk || (prev.quiet && !state.quiet))) {
      triggers.push({
        kind: 'zone',
        key: state.quiet ? 'zoneQuiet' : 'zone',
        quiet: state.quiet,
        subject: `${a.ticker} เข้าโซนซื้อแล้ว`,
        text: `ราคา ${fmt(p)} อยู่ใน${a.zone_label || 'โซนซื้อ'} ${fmt(a.zone_low)}–${fmt(a.zone_high)}${isAuto ? '' : ' ที่คุณตั้งไว้'}${auto ? ` · ${auto.verdictLabel}${auto.chart ? ` · ${auto.chart.label}` : ''}` : ''}${trends[a.ticker] === 'down' ? ' · ⚠️ ยังเป็นขาลง แนวรับเสี่ยงหลุด แบ่งไม้และตั้งจุดตัดขาดทุน' : ''}`,
      });
    }
    if (state.belowSupport && !prev.belowSupport && plan) {
      triggers.push({ kind: 'support', subject: `${a.ticker} ถึงจุดตัดขาดทุนตามแผน`, text: `ราคา ${fmt(p)} ต่ำกว่า ${fmt(a.notify_support)} ที่ตั้งไว้ · แผนนี้จบแล้ว` });
    } else if (state.belowSupport && !prev.belowSupport) {
      const lvl = a.notify_support ? a.notify_support : a.zone_low;
      triggers.push({ kind: 'support', subject: `${a.ticker} หลุดแนวรับ ${fmt(lvl)}`, text: `ราคาตอนนี้ ${fmt(p)} — แนวรับไม่อยู่ ทบทวนแผนก่อนซื้อเพิ่ม` });
    }
    if (state.aboveTarget && !prev.aboveTarget) {
      triggers.push({ kind: 'target', subject: `${a.ticker} ถึงเป้า ${fmt(a.notify_target)}`, text: plan ? `ราคา ${fmt(p)} ถึงเป้าตามแผน · แผนนี้จบแล้ว` : `ราคาตอนนี้ ${fmt(p)} — พิจารณาขายทำกำไร` });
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
    if (plan ? plan.belowSupport || plan.aboveTarget : a.frequency === 'once' && fired.includes('zone')) patch.active = false;
    await db.update('sa_alerts', `id=eq.${a.id}`, patch);
    results.push({ id: a.id, ticker: a.ticker, price: p, fired });
  }

  return NextResponse.json({ ok: true, checked: alerts.length, results, at: new Date().toISOString() });
}
