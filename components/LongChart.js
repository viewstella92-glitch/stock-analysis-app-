'use client';
import { useEffect, useRef, useState } from 'react';
import { smaSeries, rsiSeries } from '@/lib/chart';

const RANGES = [['3M', 66], ['1Y', 252], ['2Y', 9999], ['5Y', 261], ['10Y', 9999]]; // 5Y and 10Y are weekly bars
const $ = (v) => `$${v >= 1000 ? Math.round(v).toLocaleString('en-US') : v.toFixed(2)}`;
const sign = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}%`;
const day = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('th-TH', { timeZone: 'UTC', day: 'numeric', month: 'short', year: '2-digit' });

function Chart({ history, weekly, levels, pattern, show, range, onHover }) {
  const box = useRef(null);
  const api = useRef(null);
  const [failed, setFailed] = useState(false);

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
        rightPriceScale: { borderVisible: false }, timeScale: { borderVisible: false, rightOffset: 3, minBarSpacing: 0.3 },
        localization: { locale: 'th-TH-u-ca-gregory' },
        handleScroll: { vertTouchDrag: false, mouseWheel: false }, handleScale: { mouseWheel: false },
        crosshair: { mode: L.CrosshairMode.Normal },
      });
      const closes = history.map((b) => b.close);
      const line = (vals, opt, pane = 0) => { const s = chart.addSeries(L.LineSeries, { lineWidth: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, ...opt }, pane); s.setData(vals.map((v, i) => (v == null ? { time: history[i].date } : { time: history[i].date, value: v }))); return s; };
      const price = chart.addSeries(L.CandlestickSeries, {
        upColor: '#12b76a', downColor: '#e5484d', wickUpColor: '#12b76a', wickDownColor: '#e5484d', borderVisible: false,
      });
      price.setData(history.map((b) => ({ time: b.date, open: b.open, high: b.high, low: b.low, close: b.close })));
      const vol = chart.addSeries(L.HistogramSeries, { priceScaleId: 'vol', priceFormat: { type: 'volume' }, priceLineVisible: false, lastValueVisible: false });
      vol.priceScale().applyOptions({ scaleMargins: { top: 0.86, bottom: 0 } });
      vol.setData(history.map((b) => ({ time: b.date, value: b.volume || 0, color: b.close >= b.open ? 'rgba(18,183,106,.3)' : 'rgba(229,72,77,.3)' })));
      const ma = [line(smaSeries(closes, weekly ? 10 : 50), { color: '#f08c00', autoscaleInfoProvider: () => null }), line(smaSeries(closes, weekly ? 40 : 200), { color: '#1971c2', autoscaleInfoProvider: () => null })];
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
      api.current = { chart, price, srOn, maOn: (on) => ma.forEach((s) => s.applyOptions({ visible: on })) };
      api.current.srOn(show.sr);
      api.current.maOn(show.ma);
      zoom();
    }
    // The tab is hidden at first; a chart built at zero width would lose its zoom.
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { io.disconnect(); start().catch((x) => { console.error(x); setFailed(true); }); } });
    io.observe(el);
    return () => { gone = true; io.disconnect(); api.current = null; if (chart) chart.remove(); };
  }, [history, levels, pattern]); // eslint-disable-line react-hooks/exhaustive-deps

  const zoom = () => { const a = api.current, n = RANGES.find(([k]) => k === range)[1]; if (a) a.chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, history.length - n) - 0.5, to: history.length + Math.min(8, n * 0.08) }); };
  useEffect(() => { zoom(); }, [range]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (api.current) { api.current.srOn(show.sr); api.current.maOn(show.ma); } }, [show.sr, show.ma]);
  return (
    <div style={{ position: 'relative', height: 360, touchAction: 'pan-y', userSelect: 'none', WebkitUserSelect: 'none' }}>
      <div ref={box} style={{ position: 'absolute', inset: 0 }} role="img" aria-label={`กราฟราคา ${day(history[0].date)} ถึง ${day(history[history.length - 1].date)}`} />
      {failed && <p className="warn" style={{ position: 'absolute', inset: 'auto 0 0 0', margin: 0 }}>เปิดกราฟไม่ได้ ลองรีเฟรชหน้า</p>}
    </div>
  );
}

// Shared by the chart and the holding card, so ten years of prices are fetched once.
const cache = {};
export function useLong(ticker) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let on = true;
    cache[ticker] ||= fetch(`/api/stocks/${encodeURIComponent(ticker)}/long`).then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error); return j; });
    cache[ticker].then((j) => on && setD(j), (e) => { delete cache[ticker]; if (on) setErr(e.message || 'โหลดไม่ได้'); });
    return () => { on = false; };
  }, [ticker]);
  return [d, err];
}

export default function LongChart({ ticker, history, source, levels, pattern }) {
  const [long, err] = useLong(ticker);
  const [range, setRange] = useState('2Y');
  const [show, setShow] = useState({ sr: true, ma: true });
  const [hover, setHover] = useState(null);
  if (!history || history.length < 2) return <section id="price" className="card section"><p className="source" style={{ margin: 0 }}>ยังดึงราคาย้อนหลังไม่ได้ ลองใหม่ภายหลัง</p></section>;
  const isLong = range === '5Y' || range === '10Y';
  const weekly = isLong && Boolean(long);
  const bars = weekly ? long.weeks : history;
  const b = bars[hover ?? bars.length - 1] || bars[bars.length - 1];
  const n = RANGES.find(([k]) => k === range)[1];
  const from = bars[Math.max(0, bars.length - n)];
  const last = bars[bars.length - 1];
  const moved = (last.close / from.close - 1) * 100;
  return (
    <section id="price" className="card" style={{ margin: '16px 16px 0', padding: '12px 12px 10px' }}>
      <div className="num" style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12, minHeight: 20 }}>
        <span>{weekly ? 'สัปดาห์ ' : ''}{day(b.date)} · ปิด <strong>{$(b.close)}</strong></span>
        <span style={{ color: moved >= 0 ? 'var(--up-text)' : 'var(--down-text)' }}>{(range === '10Y' && weekly && bars.length < 500) || (range === '2Y' && bars.length < 480) ? 'เท่าที่มี' : range} {sign(moved)}</span>
      </div>
      <Chart key={weekly ? 'w' : 'd'} history={bars} weekly={weekly} levels={levels} pattern={weekly ? null : pattern} show={show} range={range} onHover={setHover} />
      <div style={{ display: 'flex', gap: 5, marginTop: 8 }}>
        {RANGES.map(([k]) => <button key={k} type="button" onClick={() => { setHover(null); setRange(k); }} aria-pressed={range === k} style={{ flex: 1, height: 40, borderRadius: 10, fontSize: 12, fontWeight: 600, cursor: 'pointer', border: 0, background: range === k ? '#1a1433' : '#f5f3ff', color: range === k ? '#fff' : '#5e5878' }}>{k}</button>)}
      </div>
      <div style={{ display: 'flex', gap: 5, marginTop: 6 }}>
        {[['sr', 'รับ-ต้าน'], ['ma', 'เส้นเฉลี่ย']].map(([k, t]) => <button key={k} type="button" className={'chip' + (show[k] ? ' active' : '')} aria-pressed={show[k]} onClick={() => setShow({ ...show, [k]: !show[k] })} style={{ flex: 1, justifyContent: 'center', padding: '0 6px' }}>{t}</button>)}
      </div>
      {isLong && !long && <p className="muted" role="status" style={{ margin: '8px 0 0', fontSize: 13 }}>{err || 'กำลังโหลดราคา 10 ปี…'}</p>}
      <p className="source" style={{ margin: '8px 0 0' }}>ใช้สองนิ้วซูม ปัดเพื่อเลื่อน{show.ma && <> · <b style={{ color: '#b35c00' }}>ส้ม</b> เฉลี่ย 50 วัน <b style={{ color: '#1971c2' }}>น้ำเงิน</b> 200 วัน</>} · {source || 'ราคาย้อนหลัง'}</p>
    </section>
  );
}
