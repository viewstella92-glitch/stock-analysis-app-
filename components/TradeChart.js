'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { smaSeries, rsiSeries } from '@/lib/chart';
import { makePlans, pickPlan, checkPlan, odds, riskReward, valid, maxShare, planKind, PLAN_LABEL, NO_FILL, SAMPLE } from '@/lib/plan';

const RANGES = [['1M', 22], ['3M', 66], ['6M', 126], ['1Y', 252], ['2Y', 9999]];
const LINES = [['target', 'เป้า', '#05603a', '#e4f8ec'], ['entry', 'เข้า', '#4b2fd6', '#ede9ff'], ['stop', 'ตัดขาดทุน', '#b42318', '#ffe4e0']];
const r2 = (v) => (v >= 100 ? Math.round(v * 10) / 10 : Math.round(v * 100) / 100);
const $ = (v) => `$${v >= 1000 ? Math.round(v).toLocaleString('en-US') : v.toFixed(2)}`;
const sign = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}%`;
const day = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('th-TH', { timeZone: 'UTC', day: 'numeric', month: 'short', year: '2-digit' });
const store = (t) => `plan:${t}`;

// Keeps stop < entry < target with a little air between them.
function move(p, k, v, gap) {
  const q = { ...p, [k]: v };
  if (k === 'stop') q.stop = Math.min(v, p.entry - gap);
  if (k === 'target') q.target = Math.max(v, p.entry + gap);
  if (k === 'entry') q.entry = Math.min(p.target - gap, Math.max(p.stop + gap, v));
  q[k] = r2(Math.max(0.01, q[k]));
  return { ...q, key: 'mine', name: 'แผนของเรา', why: {}, at: new Date().toISOString().slice(0, 10) };
}

function Chart({ history, levels, pattern, plan, show, range, onDrag, onHover }) {
  const box = useRef(null);
  const api = useRef(null);
  const planRef = useRef(plan);
  const drag = useRef(null);
  const [ys, setYs] = useState(null);
  const [failed, setFailed] = useState(false);

  const place = () => requestAnimationFrame(() => requestAnimationFrame(() => {
    const a = api.current, p = planRef.current;
    if (!a) return;
    setYs(p ? { target: a.price.priceToCoordinate(p.target), entry: a.price.priceToCoordinate(p.entry), stop: a.price.priceToCoordinate(p.stop), right: a.chart.priceScale('right').width() } : null);
  }));

  useEffect(() => {
    let chart = null, gone = false;
    const el = box.current;
    async function start() {
      const L = await import('lightweight-charts');
      if (gone) return;
      const font = getComputedStyle(document.body).fontFamily;
      chart = L.createChart(el, {
        autoSize: true,
        layout: { background: { color: 'transparent' }, textColor: '#3a3452', fontFamily: font, fontSize: 11, attributionLogo: true, panes: { separatorColor: '#e2deee', enableResize: false } },
        grid: { vertLines: { visible: false }, horzLines: { color: '#f0edf8' } },
        rightPriceScale: { borderVisible: false }, timeScale: { borderVisible: false, rightOffset: 3, minBarSpacing: 0.6 },
        localization: { locale: 'th-TH-u-ca-gregory' },
        handleScroll: { vertTouchDrag: false, mouseWheel: false }, handleScale: { mouseWheel: false },
        crosshair: { mode: L.CrosshairMode.Normal },
      });
      const closes = history.map((b) => b.close);
      const line = (vals, opt, pane = 0) => { const s = chart.addSeries(L.LineSeries, { lineWidth: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, ...opt }, pane); s.setData(vals.map((v, i) => (v == null ? { time: history[i].date } : { time: history[i].date, value: v }))); return s; };
      const price = chart.addSeries(L.CandlestickSeries, {
        upColor: '#12b76a', downColor: '#e5484d', wickUpColor: '#12b76a', wickDownColor: '#e5484d', borderVisible: false,
        // keep the plan's lines on screen, unless they are so far away that the candles would be squashed
        autoscaleInfoProvider: (base) => {
          const r = base(), p = drag.current ? drag.current.from : planRef.current;
          if (!r || !r.priceRange || !p) return r;
          const { minValue: lo, maxValue: hi } = r.priceRange, room = Math.max(hi - lo, hi * 0.08);
          return { ...r, priceRange: { minValue: Math.min(lo, Math.max(p.stop, lo - room)), maxValue: Math.max(hi, Math.min(p.target, hi + room)) } };
        },
      });
      price.setData(history.map((b) => ({ time: b.date, open: b.open, high: b.high, low: b.low, close: b.close })));
      const vol = chart.addSeries(L.HistogramSeries, { priceScaleId: 'vol', priceFormat: { type: 'volume' }, priceLineVisible: false, lastValueVisible: false });
      vol.priceScale().applyOptions({ scaleMargins: { top: 0.86, bottom: 0 } });
      vol.setData(history.map((b) => ({ time: b.date, value: b.volume || 0, color: b.close >= b.open ? 'rgba(18,183,106,.3)' : 'rgba(229,72,77,.3)' })));
      const ma = [line(smaSeries(closes, 50), { color: '#f08c00', autoscaleInfoProvider: () => null }), line(smaSeries(closes, 200), { color: '#1971c2', autoscaleInfoProvider: () => null })];
      const rsi = line(rsiSeries(closes), { color: '#4b2fd6', lastValueVisible: true, title: 'RSI', autoscaleInfoProvider: () => ({ priceRange: { minValue: 10, maxValue: 90 } }) }, 1);
      for (const v of [30, 70]) rsi.createPriceLine({ price: v, color: '#c9c3dd', lineWidth: 1, lineStyle: L.LineStyle.Dashed, axisLabelVisible: false });
      chart.panes()[0].setStretchFactor(5);
      chart.panes()[1].setStretchFactor(1);
      // supports and resistances
      const sr = [];
      const srOn = (on) => {
        sr.splice(0).forEach((x) => price.removePriceLine(x));
        if (!on || !levels) return;
        for (const [list, color, title] of [[(levels.supports || []).slice(0, 3), '#05603a', 'รับ'], [(levels.resistances || []).slice(0, 3), '#b42318', 'ต้าน']]) for (const x of list) sr.push(price.createPriceLine({ price: x.level, color, lineWidth: x.score >= 3 ? 2 : 1, lineStyle: L.LineStyle.Dotted, axisLabelVisible: false, title }));
      };
      // the reversal pattern: its lows and neckline
      const first = pattern && pattern.state !== 'done' && history.findIndex((b) => b.date === pattern.points[0].date);
      if (pattern && first >= 0) {
        const neck = line(history.map((b, i) => (i >= first ? pattern.neck : null)), { color: '#4b2fd6', lineStyle: L.LineStyle.LargeDashed, title: 'เส้นคอ' });
        neck.applyOptions({ autoscaleInfoProvider: () => null });
        L.createSeriesMarkers(price, pattern.points.map((p, i) => ({ time: p.date, position: 'belowBar', shape: 'circle', color: '#4b2fd6', text: pattern.type === 'ihs' ? ['ไหล่', 'หัว', 'ไหล่'][i] : `ก้น ${i + 1}` })));
      }
      chart.subscribeCrosshairMove((e) => { const b = e.time && e.seriesData.get(price); const i = b ? history.findIndex((x) => x.date === e.time) : -1; onHover(i >= 0 ? i : null); });
      chart.timeScale().subscribeVisibleLogicalRangeChange(place);
      chart.timeScale().subscribeSizeChange(place);
      api.current = { chart, price, srOn, maOn: (on) => ma.forEach((s) => s.applyOptions({ visible: on })) };
      api.current.srOn(show.sr);
      api.current.maOn(show.ma);
      zoom();
      place();
    }
    // The tab is hidden at first; a chart built at zero width would lose its zoom.
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { io.disconnect(); start().catch((x) => { console.error(x); setFailed(true); }); } });
    io.observe(el);
    return () => { gone = true; io.disconnect(); api.current = null; if (chart) chart.remove(); };
  }, [history, levels, pattern]); // eslint-disable-line react-hooks/exhaustive-deps

  const zoom = () => { const a = api.current, n = RANGES.find(([k]) => k === range)[1]; if (a) a.chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, history.length - n) - 0.5, to: history.length + Math.min(8, n * 0.08) }); };
  useEffect(() => { zoom(); place(); }, [range]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (api.current) { api.current.srOn(show.sr); api.current.maOn(show.ma); place(); } }, [show.sr, show.ma]);
  useEffect(() => { planRef.current = plan; if (api.current) { api.current.price.applyOptions({}); place(); } }, [plan]);

  function down(k, e) {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { k, y: e.clientY, at: ys[k], from: planRef.current };
  }
  function moving(e) {
    const d = drag.current;
    if (!d || !api.current) return;
    const v = api.current.price.coordinateToPrice(d.at + e.clientY - d.y);
    if (v > 0) onDrag(d.k, v);
  }
  const up = () => { if (drag.current) { drag.current = null; api.current && api.current.price.applyOptions({}); place(); } };

  // Pills that would overlap are nudged apart; each still drags its own line.
  const pills = {};
  if (ys && plan && show.plan) {
    let last = -99;
    for (const [k] of LINES) if (ys[k] != null) { pills[k] = Math.max(ys[k], last + 27); last = pills[k]; }
  }
  const H = 400;
  const band = (a, b) => ({ position: 'absolute', left: 0, right: ys ? ys.right : 0, top: Math.max(0, Math.min(a, b)), height: Math.max(0, Math.min(H * 0.8, Math.max(a, b)) - Math.max(0, Math.min(a, b))), pointerEvents: 'none' });
  return (
    <div style={{ position: 'relative', height: H, touchAction: 'pan-y', userSelect: 'none', WebkitUserSelect: 'none' }} onPointerMove={place}>
      <div ref={box} style={{ position: 'absolute', inset: 0 }} role="img" aria-label={`กราฟราคา ${history.length} วัน ถึง ${history[history.length - 1].date}`} />
      {failed && <p className="warn" style={{ position: 'absolute', inset: 'auto 0 0 0', margin: 0 }}>เปิดกราฟไม่ได้ ลองรีเฟรชหน้า ตัวเลขแผนด้านล่างยังใช้ได้</p>}
      {ys && plan && show.plan && ys.entry != null && (
        <>
          {ys.target != null && <div style={{ ...band(ys.target, ys.entry), background: 'rgba(18,183,106,.1)', zIndex: 2 }} />}
          {ys.stop != null && <div style={{ ...band(ys.entry, ys.stop), background: 'rgba(229,72,77,.12)', zIndex: 2 }} />}
          {LINES.map(([k, label, color, bg]) => pills[k] != null && ys[k] > -10 && ys[k] < H * 0.82 && (
            <div key={k}>
              <div style={{ position: 'absolute', left: 0, right: ys.right, top: ys[k] - 1, height: 2, background: color, pointerEvents: 'none', zIndex: 3 }} />
              <div role="slider" tabIndex={0} aria-label={label} aria-valuenow={plan[k]} aria-valuetext={$(plan[k])} aria-orientation="vertical"
                onPointerDown={(e) => down(k, e)} onPointerMove={moving} onPointerUp={up} onPointerCancel={up}
                onKeyDown={(e) => { const s = { ArrowUp: 1, ArrowDown: -1 }[e.key]; if (s) { e.preventDefault(); onDrag(k, plan[k] * (1 + s * 0.005)); } }}
                style={{ position: 'absolute', left: 2, top: pills[k] - 22, height: 44, display: 'flex', alignItems: 'center', cursor: 'ns-resize', touchAction: 'none', zIndex: 4 }}>
                <span className="num" style={{ background: bg, color, border: `2px solid ${color}`, borderRadius: 999, padding: '1px 7px', fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap' }}>⇅ {k === 'stop' ? 'ตัด' : label} {$(plan[k])}</span>
              </div>
            </div>
          ))}
        </>
      )}
    </div>
  );
}

function Price({ k, label, color, bg, value, sub, step, onStep }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: bg, borderRadius: 14, padding: '6px 6px 6px 12px' }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, color, fontWeight: 700 }}>{label} <span className="num" style={{ fontSize: 18, fontWeight: 800 }}>{$(value)}</span></div>
        {sub && <div className="num" style={{ fontSize: 12, lineHeight: 1.4, color: 'var(--ink-2)' }}>{sub}</div>}
      </div>
      {[-1, 1].map((s) => <button key={s} type="button" onClick={() => onStep(k, value + s * step)} aria-label={`${s < 0 ? 'ลด' : 'เพิ่ม'}${label}`} style={{ width: 44, height: 44, borderRadius: 12, border: '2px solid var(--ink)', background: '#fff', fontSize: 20, fontWeight: 700, cursor: 'pointer' }}>{s < 0 ? '−' : '+'}</button>)}
    </div>
  );
}

export default function TradeChart({ ticker, history, source, price, levels, pattern, earnings }) {
  const atr = levels ? levels.atr : null;
  const ready = useMemo(() => makePlans({ price, atr, levels, pattern }), [price, atr, levels, pattern]);
  // Rough on purpose: whole days from now, worked out after mount so server and phone agree.
  const [earningsDays, setEarningsDays] = useState(null);
  const ctx = { atr, earningsDays };
  const best = useMemo(() => pickPlan(ready, { atr, earningsDays }), [ready, atr, earningsDays]);
  const [mine, setMine] = useState(null);
  const [key, setKey] = useState(null);
  const [range, setRange] = useState('3M');
  const [show, setShow] = useState({ plan: true, sr: true, ma: true });
  const [hover, setHover] = useState(null);
  const [risk, setRisk] = useState(1);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (earnings) setEarningsDays(Math.ceil((new Date(`${earnings}T21:00:00Z`) - Date.now()) / 86400000));
    try { const p = JSON.parse(localStorage.getItem(store(ticker))); if (valid(p)) { setMine(p); setKey('mine'); } } catch {}
  }, [ticker, earnings]);

  const plans = mine ? [...ready, mine] : ready;
  const plan = plans.find((p) => p.key === key) || best || ready[0] || null;

  if (!history || history.length < 2) return <section id="plan" className="card section"><p className="source" style={{ margin: 0 }}>ยังดึงราคาย้อนหลังไม่ได้ ลองใหม่ภายหลัง</p></section>;

  function change(k, v) {
    if (!plan || !atr) return;
    const q = move(plan, k, v, atr * 0.25);
    setMine(q);
    setKey('mine');
    setMsg('');
    try { localStorage.setItem(store(ticker), JSON.stringify(q)); } catch {}
  }
  function forget() { setMine(null); setKey(null); setMsg(''); try { localStorage.removeItem(store(ticker)); } catch {} }

  async function watch() {
    setBusy(true);
    setMsg('');
    const kind = planKind(plan, price);
    const zone = kind === 'break' ? [plan.entry, plan.target] : [plan.stop, plan.entry];
    const res = await fetch('/api/alerts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ticker, zone_low: zone[0], zone_high: zone[1], zone_label: PLAN_LABEL[kind], notify_support: plan.stop, notify_target: plan.target, channels: ['app', 'push'], frequency: 'every', zone_mode: 'fixed' }) }).catch(() => null);
    const d = res ? await res.json().catch(() => ({})) : {};
    setBusy(false);
    setMsg(res && res.ok ? 'ok' : d.error || 'ตั้งเตือนไม่สำเร็จ ลองใหม่');
  }

  const i = hover ?? history.length - 1;
  const b = history[i], before = history[i - 1];
  const checks = plan && atr ? checkPlan(plan, ctx) : [];
  const passed = checks.filter((c) => c.ok).length;
  const o = plan && atr ? odds(plan, atr) : null;
  const rr = plan ? riskReward(plan) : 0;
  const loss = plan ? (1 - plan.stop / plan.entry) * 100 : 0, gain = plan ? (plan.target / plan.entry - 1) * 100 : 0;
  const kind = plan ? planKind(plan, price) : null;
  const away = plan ? Math.abs(plan.entry / price - 1) * 100 : 0;
  const share = plan ? maxShare(plan, risk) : 0;
  const step = atr ? (atr * 0.1 >= 1 ? Math.round(atr * 0.1) : Math.max(0.01, Math.round(atr * 10) / 100)) : 0.1;

  return (
    <>
      <section id="price" className="card" style={{ margin: '16px 16px 0', padding: '12px 12px 10px' }}>
        <div className="num" style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12, minHeight: 20 }}>
          <span>{day(b.date)} · ปิด <strong>{$(b.close)}</strong>{before && <span style={{ color: b.close >= before.close ? 'var(--up-text)' : 'var(--down-text)' }}> {sign((b.close / before.close - 1) * 100)}</span>}</span>
          <span className="muted">{$(b.low)}–{$(b.high)}</span>
        </div>
        <Chart history={history} levels={levels} pattern={pattern} plan={plan} show={show} range={range} onDrag={change} onHover={setHover} />
        <div style={{ display: 'flex', gap: 5, marginTop: 8 }}>
          {RANGES.map(([k]) => <button key={k} type="button" onClick={() => setRange(k)} aria-pressed={range === k} style={{ flex: 1, height: 38, borderRadius: 10, fontSize: 12, fontWeight: 600, cursor: 'pointer', border: 0, background: range === k ? '#1a1433' : '#f5f3ff', color: range === k ? '#fff' : '#5e5878' }}>{k}</button>)}
        </div>
        <div style={{ display: 'flex', gap: 5, marginTop: 6 }}>
          {[['plan', 'แผน'], ['sr', 'รับ-ต้าน'], ['ma', 'เส้นเฉลี่ย']].map(([k, t]) => <button key={k} type="button" className={'chip' + (show[k] ? ' active' : '')} aria-pressed={show[k]} onClick={() => setShow({ ...show, [k]: !show[k] })} style={{ flex: 1, justifyContent: 'center', padding: '0 6px' }}>{t}</button>)}
        </div>
        <p className="source" style={{ margin: '8px 0 0' }}>ใช้สองนิ้วซูม ปัดเพื่อเลื่อน ลากป้าย ⇅ เพื่อปรับแผน{show.ma && <> · <b style={{ color: '#b35c00' }}>ส้ม</b> เฉลี่ย 50 วัน <b style={{ color: '#1971c2' }}>น้ำเงิน</b> 200 วัน</>} · {source || 'ราคาย้อนหลัง'}</p>
      </section>

      <section id="plan" className="card section">
        <div className="section-head"><h2 className="h3">วางแผนซื้อขาย</h2>{plan && <span className="num" style={{ fontSize: 13, fontWeight: 700 }}>ผ่าน {passed}/{checks.length}</span>}</div>
        {!plan ? <p className="warn" style={{ margin: 0 }}>ข้อมูลราคาไม่พอจะวางแผน ต้องมีอย่างน้อยราว 60 วันทำการ</p> : (
          <>
            {!best && <div className="sticker" style={{ textAlign: 'left', fontSize: 15, background: 'var(--yellow)' }}>ตอนนี้ยังไม่มีแผนที่คุ้มเสี่ยง<div style={{ fontSize: 13, fontWeight: 500, marginTop: 4 }}>ทุกแผนเสี่ยงเสียมากกว่าที่จะได้ รอราคาเปลี่ยนก่อนก็เป็นแผนอย่างหนึ่ง</div></div>}
            <div role="group" aria-label="เลือกแผน" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {plans.map((p) => <button key={p.key} type="button" aria-pressed={plan.key === p.key} className={'chip' + (plan.key === p.key ? ' active' : '')} onClick={() => { setKey(p.key); setMsg(''); }} style={{ padding: '0 12px' }}>{p.name}{best && best.key === p.key ? ' ★' : ''}</button>)}
            </div>
            {best && <p className="muted" style={{ margin: 0, fontSize: 12 }}>★ คือแผนที่ความเสี่ยงสมดุลที่สุด ไม่ได้แปลว่าจะกำไร</p>}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {LINES.map(([k, label, color, bg]) => <Price key={k} k={k} label={label} color={color} bg={bg} value={plan[k]} step={step} onStep={change} sub={k === 'entry' ? `${plan.why.entry || (kind === 'dip' ? 'รอราคาย่อ' : kind === 'break' ? 'รอราคาขึ้นผ่าน' : 'ใกล้ราคาตอนนี้')}${away >= 0.2 ? ` · อีก ${away.toFixed(1)}%` : ''}` : `${k === 'stop' ? `เสีย ${loss.toFixed(1)}%` : `ได้ ${gain.toFixed(1)}%`}${plan.why[k] ? ` · ${plan.why[k]}` : ''}`} />)}
            </div>
            {plan.key === 'mine' && <button type="button" className="btn-ghost" onClick={forget}>ลบแผนของเรา{plan.at ? ` (ปรับไว้ ${day(plan.at)})` : ''}</button>}

            {o && (
              <div>
                <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 6 }}>ระยะแบบนี้ ที่ผ่านมาจบยังไงใน 60 วัน</div>
                <div aria-hidden="true" style={{ display: 'flex', height: 18, borderRadius: 9, overflow: 'hidden', border: '2px solid var(--ink)' }}>
                  <span style={{ width: `${o.target}%`, background: '#12b76a' }} /><span style={{ width: `${o.time}%`, background: '#edeaf5' }} /><span style={{ flex: 1, background: '#e5484d' }} />
                </div>
                <div className="num" style={{ display: 'flex', justifyContent: 'space-between', gap: 6, fontSize: 13, marginTop: 5 }}><span><strong>{o.target}%</strong> ถึงเป้าก่อน</span>{o.time > 0 && <span className="muted">{o.time}% ไม่ถึงไหน</span>}<span><strong>{o.stop}%</strong> โดนตัดก่อน</span></div>
                <p className="source" style={{ margin: '6px 0 0' }}>นับจากหุ้นใหญ่ {SAMPLE.stocks} ตัว {SAMPLE.years} ปี {SAMPLE.n.toLocaleString('en-US')} ครั้ง ไม่ใช่ของ {ticker} โดยเฉพาะ{o.rough ? ' · ระยะนี้สุดขอบที่ทดสอบ ตัวเลขจึงหยาบ' : ''}</p>
              </div>
            )}

            <div>
              {checks.map((c) => (
                <div key={c.k} className="row-dash">
                  <span aria-hidden="true" style={{ width: 26, height: 26, flex: 'none', borderRadius: 13, border: '2px solid var(--ink)', background: c.ok ? 'var(--lime)' : c.unknown ? '#fff' : 'var(--down-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 800 }}>{c.ok ? '✓' : c.unknown ? '?' : '!'}</span>
                  <div><div style={{ fontSize: 14, fontWeight: 700 }}>{c.text}<span className="sr-only">{c.ok ? ' ผ่าน' : ' ยังไม่ผ่าน'}</span></div><div className="num" style={{ fontSize: 12, color: 'var(--ink-2)' }}>{c.more}</div></div>
                </div>
              ))}
            </div>

            <div style={{ background: 'var(--violet-soft)', borderRadius: 16, padding: '12px 14px' }}>
              <strong style={{ fontSize: 15 }}>ถ้าจะทำตามแผนนี้</strong>
              <ol className="num" style={{ margin: '6px 0 0', paddingLeft: 20, fontSize: 14, lineHeight: 1.6 }}>
                <li>{kind === 'dip' ? `รอราคาลงมาที่ ${$(plan.entry)} ไม่ไล่ซื้อก่อน` : kind === 'break' ? `รอราคาปิดเหนือ ${$(plan.entry)} ก่อน ระหว่างวันทะลุยังไม่นับ` : `เข้าแถว ${$(plan.entry)}`}</li>
                <li>ถ้าลงถึง {$(plan.stop)} ให้ออก เพราะกราฟผิดจากที่คิดแล้ว</li>
                <li>ถ้าขึ้นถึง {$(plan.target)} แผนนี้จบ ได้ {rr.toFixed(1)} เท่าของที่เสี่ยง</li>
                {kind !== 'held' && <li>ถ้าไม่ถึงจุดเข้าใน 20 วันทำการ ให้วางแผนใหม่ ที่ผ่านมาราว {NO_FILL[kind]}% ไม่ได้ซื้อ</li>}
              </ol>
            </div>

            <div>
              <div style={{ fontSize: 14, fontWeight: 700 }}>ใส่เงินได้แค่ไหน</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '6px 0', flexWrap: 'wrap' }}>
                <span style={{ fontSize: 13 }}>ถ้าผิด ยอมเสีย</span>
                {[0.5, 1, 2].map((v) => <button key={v} type="button" aria-pressed={risk === v} className={'chip' + (risk === v ? ' active' : '')} onClick={() => setRisk(v)} style={{ padding: '0 12px' }}>{v}%</button>)}
                <span style={{ fontSize: 13 }}>ของเงินลงทุน</span>
              </div>
              <div className="num" style={{ fontSize: 15, lineHeight: 1.5 }}>ใส่หุ้นนี้ได้ไม่เกิน <strong style={{ fontSize: 20 }}>{share < 10 ? share.toFixed(1) : Math.floor(share)}%</strong> ของเงินลงทุน</div>
              <p className="source" style={{ margin: '4px 0 0' }}>ไม่ต้องใส่จำนวนเงินจริง · ถ้าราคาเปิดกระโดดลงข้ามจุดตัดขาดทุน จะเสียมากกว่านี้</p>
            </div>

            <button type="button" className="btn-primary" disabled={busy} onClick={watch}>{busy ? 'กำลังตั้ง…' : kind === 'held' ? 'เตือนเมื่อถึงเป้าหรือจุดตัดขาดทุน' : 'เฝ้าแผนนี้ให้'}</button>
            {msg === 'ok' ? <p role="status" style={{ margin: 0, fontSize: 13, lineHeight: 1.5 }}>ตั้งแล้ว เช็คราคาทุก 10 นาทีช่วงตลาดเปิด <Link href="/alerts" style={{ fontWeight: 700 }}>ดูแผนที่เฝ้าอยู่ ›</Link></p> : msg && <p className="warn" role="status" style={{ margin: 0 }}>{msg}</p>}

            <details>
              <summary style={{ fontSize: 14, fontWeight: 700, cursor: 'pointer', padding: '6px 0' }}>แผนพวกนี้ชนะตลาดไหม</summary>
              <p style={{ margin: '4px 0 0', fontSize: 13, lineHeight: 1.6 }}>ไม่เห็นว่าชนะ ทดสอบราว 32,000 แผน ทั้งรอย่อ รอทะลุ และซื้อเลย ผลต่อครั้งต่างจากซื้อวันสุ่มไม่ถึง 0.3% และไม่ชัดพอ แผนช่วยให้รู้ก่อนว่าจะเสียเท่าไรและออกตรงไหน ไม่ได้ช่วยให้ทายถูกขึ้น</p>
            </details>
          </>
        )}
      </section>
    </>
  );
}
