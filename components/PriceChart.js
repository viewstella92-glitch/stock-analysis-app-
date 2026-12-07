'use client';
import { useState } from 'react';

const RANGES = [
  { k: '1M', n: 22 },
  { k: '3M', n: 66 },
  { k: '1Y', n: 252 },
  { k: '2Y', n: 9999 },
];

export default function PriceChart({ history, zone, levels, source }) {
  const [range, setRange] = useState('3M');
  if (!history || history.length < 2) {
    return (
      <p className="source" style={{ margin: 0 }}>
        ยังดึงราคาย้อนหลังไม่ได้ ลองใหม่ภายหลัง
      </p>
    );
  }
  const n = RANGES.find((r) => r.k === range).n;
  const pts = history.slice(-n);
  const W = 330;
  const H = 130;
  const closes = pts.map((p) => p.close);
  let lo = Math.min(...closes);
  let hi = Math.max(...closes);
  if (zone) {
    lo = Math.min(lo, zone.low);
    hi = Math.max(hi, zone.high);
  }
  // Support/resistance lines that fall near the visible range (don't stretch the chart for far-away levels).
  const span0 = hi - lo;
  const lines = levels
    ? [
        ...(levels.supports || []).slice(0, 3).map((l) => ({ v: l.level, kind: 'sup', strong: l.score >= 3 })),
        ...(levels.resistances || []).slice(0, 2).map((l) => ({ v: l.level, kind: 'res', strong: l.score >= 3 })),
      ].filter((l) => l.v >= lo - span0 * 0.25 && l.v <= hi + span0 * 0.25)
    : [];
  for (const l of lines) {
    lo = Math.min(lo, l.v);
    hi = Math.max(hi, l.v);
  }
  const pad = (hi - lo) * 0.08 || 1;
  lo -= pad;
  hi += pad;
  const x = (i) => (i / (pts.length - 1)) * (W - 8) + 2;
  const y = (v) => H - ((v - lo) / (hi - lo)) * H;
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.close).toFixed(1)}`).join(' ');
  const first = pts[0];
  const last = pts[pts.length - 1];
  const chg = ((last.close - first.close) / first.close) * 100;

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} role="img" aria-label={`กราฟราคาปิด ${pts.length} วัน เปลี่ยน ${chg.toFixed(1)}%`}>
        {zone && (
          <>
            <rect x="0" y={y(zone.high)} width={W} height={Math.max(4, y(zone.low) - y(zone.high))} rx="6" fill="#d4ff4f" />
            <text x="6" y={y(zone.low) - 4} fill="#1a1433" fontSize="10" fontWeight="600">
              โซนซื้อ (แนวรับ) ${zone.low}–{zone.high}
            </text>
          </>
        )}
        {lines.map((l) => (
          <g key={l.kind + l.v}>
            <line x1="0" x2={W} y1={y(l.v)} y2={y(l.v)} stroke={l.kind === 'sup' ? '#05603a' : '#b42318'} strokeWidth={l.strong ? 1.8 : 1} strokeDasharray="5 4" opacity="0.8" />
            <text x={W - 4} y={y(l.v) - 3} textAnchor="end" fill={l.kind === 'sup' ? '#05603a' : '#b42318'} fontSize="9" fontWeight="700">
              {l.kind === 'sup' ? 'รับ' : 'ต้าน'} {l.v}
            </text>
          </g>
        ))}
        <path d={d} fill="none" stroke="#6d4aff" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={x(pts.length - 1)} cy={y(last.close)} r="5" fill="#6d4aff" stroke="#fff" strokeWidth="2" />
      </svg>
      <div style={{ display: 'flex', gap: 6, marginTop: 8, alignItems: 'center' }}>
        {RANGES.map((r) => (
          <button
            key={r.k}
            onClick={() => setRange(r.k)}
            style={{
              flex: 1, height: 34, borderRadius: 10, fontSize: 12, fontWeight: 600, cursor: 'pointer',
              border: '2px solid ' + (range === r.k ? '#1a1433' : 'transparent'),
              background: range === r.k ? '#1a1433' : '#f5f3ff', color: range === r.k ? '#fff' : '#5e5878',
            }}
          >
            {r.k}
          </button>
        ))}
      </div>
      <p className="source" style={{ margin: '8px 0 0' }}>
        ราคาปิดรายวัน {first.date} ถึง {last.date} · {source || 'ราคาย้อนหลัง'} · เส้นประเขียว = แนวรับ แดง = แนวต้าน · ช่วงนี้ {chg >= 0 ? '+' : '−'}{Math.abs(chg).toFixed(1)}%
      </p>
    </div>
  );
}
