'use client';
import { useMemo, useState } from 'react';
import { smaSeries, rsiSeries } from '@/lib/chart';

const RANGES = [
  { k: '1M', n: 22 },
  { k: '3M', n: 66 },
  { k: '1Y', n: 252 },
  { k: '2Y', n: 9999 },
];
const W = 330;
const H = 170; // price
const VH = 28; // volume
const RH = 44; // RSI
const UP = '#12b76a';
const DOWN = '#e5484d';

export default function PriceChart({ history, zone, levels, source, pattern }) {
  // Open on a range that shows the whole pattern.
  const [range, setRange] = useState(() => {
    if (!pattern || pattern.state === 'done' || !history) return '3M';
    const back = history.length - history.findIndex((b) => b.date >= pattern.points[0].date);
    return back > 62 ? '1Y' : '3M';
  });
  const [candles, setCandles] = useState(true);
  const [mas, setMas] = useState(true);
  const ind = useMemo(() => {
    const c = (history || []).map((p) => p.close);
    return { ma50: smaSeries(c, 50), ma200: smaSeries(c, 200), rsi: rsiSeries(c) };
  }, [history]);

  if (!history || history.length < 2) {
    return (
      <p className="source" style={{ margin: 0 }}>
        ยังดึงราคาย้อนหลังไม่ได้ ลองใหม่ภายหลัง
      </p>
    );
  }
  const n = RANGES.find((r) => r.k === range).n;
  const from = Math.max(0, history.length - n);
  const pts = history.slice(from);
  const canCandle = pts.length <= 70; // thinner than that, candles are unreadable on a phone
  const asCandles = candles && canCandle && pts[0].open != null;
  let lo = Math.min(...pts.map((p) => (asCandles ? p.low : p.close)));
  let hi = Math.max(...pts.map((p) => (asCandles ? p.high : p.close)));
  // Draw the zone and support/resistance only when they fall near the visible range (don't squash the chart).
  const span0 = hi - lo;
  const showZone = zone && zone.high >= lo - span0 * 0.6 && zone.low <= hi + span0 * 0.25;
  if (showZone) {
    lo = Math.min(lo, zone.low);
    hi = Math.max(hi, zone.high);
  }
  const lines = levels
    ? [
        ...(levels.supports || []).slice(0, 3).map((l) => ({ v: l.level, kind: 'sup', strong: l.score >= 3 })),
        ...(levels.resistances || []).slice(0, 2).map((l) => ({ v: l.level, kind: 'res', strong: l.score >= 3 })),
      ].filter((l) => l.v >= lo - span0 * 0.25 && l.v <= hi + span0 * 0.25)
    : [];
  // The reversal pattern, if its lows are inside the visible range.
  const idx = new Map(pts.map((p, i) => [p.date, i]));
  const pat = pattern && pattern.state !== 'done' && pattern.points.every((p) => idx.has(p.date)) ? pattern : null;
  const showTarget = pat && pat.state === 'confirmed' && pat.target <= hi + span0 * 0.35;
  if (pat) {
    lo = Math.min(lo, ...pat.points.map((p) => p.price));
    hi = Math.max(hi, pat.neck, showTarget ? pat.target : 0);
  }
  for (const l of lines) {
    lo = Math.min(lo, l.v);
    hi = Math.max(hi, l.v);
  }
  const pad = (hi - lo) * 0.08 || 1;
  lo -= pad;
  hi += pad;
  const step = (W - 8) / pts.length;
  const x = (i) => 4 + step * (i + 0.5);
  const y = (v) => H - ((v - lo) / (hi - lo)) * H;
  const path = (vals, fy) => {
    let pen = false;
    return vals.map((v, i) => {
      if (v == null) { pen = false; return ''; }
      const c = `${pen ? 'L' : 'M'}${x(i).toFixed(1)} ${fy(v).toFixed(1)}`;
      pen = true;
      return c;
    }).join(' ');
  };
  const ma50 = ind.ma50.slice(from);
  const ma200 = ind.ma200.slice(from);
  const rsi = ind.rsi.slice(from);
  const vMax = Math.max(1, ...pts.map((p) => p.volume || 0));
  const vTop = H + 8;
  const rTop = vTop + VH + 10;
  const ry = (v) => rTop + RH - (v / 100) * RH;
  const total = rTop + RH;
  const first = pts[0];
  const last = pts[pts.length - 1];
  const lastRsi = rsi[rsi.length - 1];
  const chg = ((last.close - first.close) / first.close) * 100;
  const color = (i) => {
    const p = pts[i];
    const ref = p.open != null ? p.open : i ? pts[i - 1].close : p.close;
    return p.close >= ref ? UP : DOWN;
  };

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${total}`} width="100%" style={{ display: 'block' }} role="img" aria-label={`กราฟราคา ${pts.length} วัน เปลี่ยน ${chg.toFixed(1)}%${lastRsi != null ? ` RSI ${Math.round(lastRsi)}` : ''}`}>
        <defs><clipPath id="price-area"><rect x="0" y="0" width={W} height={H} /></clipPath></defs>
        {showZone && <rect x="0" y={y(zone.high)} width={W} height={Math.max(4, y(zone.low) - y(zone.high))} rx="4" fill="#d4ff4f" />}
        {lines.map((l) => (
          <line key={l.kind + l.v} x1="0" x2={W} y1={y(l.v)} y2={y(l.v)} stroke={l.kind === 'sup' ? '#05603a' : '#b42318'} strokeWidth={l.strong ? 1.6 : 1} strokeDasharray="5 4" opacity="0.7" />
        ))}
        {asCandles ? (
          pts.map((p, i) => (
            <g key={p.date}>
              <line x1={x(i)} x2={x(i)} y1={y(p.high)} y2={y(p.low)} stroke={color(i)} strokeWidth="1" />
              <rect x={x(i) - step * 0.34} width={step * 0.68} y={y(Math.max(p.open, p.close))} height={Math.max(1, Math.abs(y(p.open) - y(p.close)))} fill={color(i)} />
            </g>
          ))
        ) : (
          <path d={path(pts.map((p) => p.close), y)} fill="none" stroke="#6d4aff" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        )}
        {mas && (
          <g clipPath="url(#price-area)">
            <path d={path(ma50, y)} fill="none" stroke="#f08c00" strokeWidth="1.6" />
            <path d={path(ma200, y)} fill="none" stroke="#1971c2" strokeWidth="1.6" />
          </g>
        )}
        {lines.map((l) => (
          <text key={'t' + l.kind + l.v} x={W - 3} y={y(l.v) - 3} textAnchor="end" fill={l.kind === 'sup' ? '#05603a' : '#b42318'} stroke="#fff" strokeWidth="2.5" paintOrder="stroke" fontSize="9" fontWeight="700">
            {l.kind === 'sup' ? 'รับ' : 'ต้าน'} {l.v}
          </text>
        ))}
        {pat && (
          <g>
            <line x1={x(idx.get(pat.points[0].date))} x2={W} y1={y(pat.neck)} y2={y(pat.neck)} stroke="#4b2fd6" strokeWidth="2" />
            <text x={x(idx.get(pat.points[0].date))} y={y(pat.neck) - 4} fontSize="9" fontWeight="700" fill="#4b2fd6" stroke="#fff" strokeWidth="2.5" paintOrder="stroke">เส้นคอ {pat.neck}</text>
            {pat.points.map((p, k) => (
              <g key={p.date}>
                <circle cx={x(idx.get(p.date))} cy={y(p.price)} r="5" fill="none" stroke="#4b2fd6" strokeWidth="2" />
                <text x={x(idx.get(p.date))} y={Math.min(H - 2, y(p.price) + 15)} textAnchor="middle" fontSize="9" fontWeight="700" fill="#4b2fd6" stroke="#fff" strokeWidth="2.5" paintOrder="stroke">{pat.type === 'ihs' ? ['ไหล่', 'หัว', 'ไหล่'][k] : `ก้น ${k + 1}`}</text>
              </g>
            ))}
            {pat.breakout && idx.has(pat.breakout) && <text x={x(idx.get(pat.breakout))} y={y(pat.neck) - 12} textAnchor="middle" fontSize="12" fill={pat.state === 'failed' ? '#b42318' : '#05603a'} stroke="#fff" strokeWidth="2.5" paintOrder="stroke">{pat.state === 'failed' ? '✕' : '▲'}</text>}
            {showTarget && (
              <>
                <line x1={x(idx.get(pat.points[0].date))} x2={W} y1={y(pat.target)} y2={y(pat.target)} stroke="#4b2fd6" strokeWidth="1" strokeDasharray="2 3" />
                <text x={x(idx.get(pat.points[0].date))} y={y(pat.target) + 10} fontSize="9" fontWeight="700" fill="#4b2fd6" stroke="#fff" strokeWidth="2.5" paintOrder="stroke">เป้าตามรูปแบบ {pat.target}</text>
              </>
            )}
          </g>
        )}
        {showZone && (
          <text x="5" y={Math.min(H - 3, y(zone.low) + 10)} fill="#1a1433" stroke="#fff" strokeWidth="2.5" paintOrder="stroke" fontSize="9" fontWeight="700">โซนซื้อ ${zone.low}–{zone.high}</text>
        )}
        {pts.map((p, i) => {
          const h = ((p.volume || 0) / vMax) * VH;
          return <rect key={'v' + p.date} x={x(i) - step * 0.34} width={Math.max(0.5, step * 0.68)} y={vTop + VH - h} height={h} fill={color(i)} opacity="0.45" />;
        })}
        <rect x="0" y={ry(70)} width={W} height={ry(30) - ry(70)} fill="#ede9ff" />
        <path d={path(rsi, ry)} fill="none" stroke="#4b2fd6" strokeWidth="1.5" />
        <text x="3" y={rTop + 8} fontSize="9" fontWeight="700" fill="#4b2fd6" stroke="#fff" strokeWidth="2.5" paintOrder="stroke">RSI {lastRsi != null ? Math.round(lastRsi) : '—'}</text>
      </svg>
      <div style={{ display: 'flex', gap: 6, marginTop: 8, alignItems: 'center' }}>
        {RANGES.map((r) => (
          <button
            key={r.k}
            onClick={() => setRange(r.k)}
            aria-pressed={range === r.k}
            style={{
              flex: 1, height: 36, borderRadius: 10, fontSize: 12, fontWeight: 600, cursor: 'pointer',
              border: '2px solid ' + (range === r.k ? '#1a1433' : 'transparent'),
              background: range === r.k ? '#1a1433' : '#f5f3ff', color: range === r.k ? '#fff' : '#5e5878',
            }}
          >
            {r.k}
          </button>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
        <button className={'chip' + (asCandles ? ' active' : '')} aria-pressed={asCandles} disabled={!canCandle} onClick={() => setCandles(!candles)} style={{ flex: 1, height: 36, justifyContent: 'center', padding: '0 8px', opacity: canCandle ? 1 : 0.45 }}>แท่งเทียน</button>
        <button className={'chip' + (mas ? ' active' : '')} aria-pressed={mas} onClick={() => setMas(!mas)} style={{ flex: 1, height: 36, justifyContent: 'center', padding: '0 8px' }}>เส้นเฉลี่ย</button>
      </div>
      <p className="source" style={{ margin: '8px 0 0' }}>
        {first.date} ถึง {last.date} · {source || 'ราคาย้อนหลัง'} · ช่วงนี้ {chg >= 0 ? '+' : '−'}{Math.abs(chg).toFixed(1)}%
        {mas && <> · <b style={{ color: '#b35c00' }}>ส้ม</b> = เฉลี่ย 50 วัน <b style={{ color: '#1971c2' }}>น้ำเงิน</b> = เฉลี่ย 200 วัน</>} · เส้นประเขียว = แนวรับ แดง = แนวต้าน
      </p>
    </div>
  );
}
