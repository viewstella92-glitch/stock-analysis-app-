'use client';
import { useState } from 'react';

const RANGES = [
  { k: '1M', n: 22 },
  { k: '3M', n: 66 },
  { k: 'ทั้งหมด', n: 9999 },
];

export default function PriceChart({ history, zone }) {
  const [range, setRange] = useState('3M');
  if (!history || history.length < 2) {
    return (
      <p className="source" style={{ margin: 0 }}>
        ยังไม่มีกราฟ — ใส่ ALPHAVANTAGE_API_KEY เพื่อดึงราคาย้อนหลัง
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
              โซนสะสม ${zone.low}–{zone.high}
            </text>
          </>
        )}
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
        ราคาปิดรายวัน {first.date} ถึง {last.date} · Alpha Vantage · ช่วงนี้ {chg >= 0 ? '+' : '−'}{Math.abs(chg).toFixed(1)}%
      </p>
    </div>
  );
}
