'use client';
import { useMemo, useState } from 'react';
import { useLong } from './LongChart';
import { pricePath } from '@/lib/story';
import { bigMoney, thDate } from '@/lib/format';

const pc = (v) => `${v < 0 ? '−' : ''}${Math.abs(v).toFixed(0)}%`;
const KINDS = [
  ['sales', 'ยอดขาย', bigMoney],
  ['eps', 'กำไรต่อหุ้น', (v) => `${v < 0 ? '−' : ''}$${Math.abs(v).toFixed(2)}`],
  ['margin', 'กำไรต่อยอดขาย', pc],
  ['fcf', 'เงินสดที่เหลือ', bigMoney],
  ['shares', 'จำนวนหุ้น', (v) => (v >= 1e9 ? `${(v / 1e9).toFixed(2)}B` : `${(v / 1e6).toFixed(1)}M`)],
];
const x1 = (v) => `${v >= 10 ? v.toFixed(0) : v.toFixed(1)} เท่า`;

function Bars({ years, kind }) {
  const [, name, show] = KINDS.find(([k]) => k === kind);
  const rows = years.filter((y) => y[kind] !== null);
  const [pick, setPick] = useState(null);
  if (rows.length < 2) return <p className="muted" style={{ margin: 0, fontSize: 13 }}>ไม่มีตัวเลขนี้ในงบย้อนหลังพอ</p>;
  const on = rows.find((r) => r.year === pick) || rows[rows.length - 1];
  const hi = Math.max(0, ...rows.map((r) => r[kind])), lo = Math.min(0, ...rows.map((r) => r[kind]));
  const H = 110, k = H / (hi - lo || 1);
  return (
    <div>
      <div className="num" aria-live="polite" style={{ fontSize: 14, marginBottom: 6 }}>{name} ปีงบ {on.year} <strong style={{ fontSize: 18 }}>{show(on[kind])}</strong></div>
      <div style={{ display: 'flex', gap: 2, position: 'relative' }}>
        {rows.map((r) => { const v = r[kind], sel = r === on; return (
          <button key={r.year} type="button" onClick={() => setPick(r.year)} onMouseEnter={() => setPick(r.year)} aria-pressed={sel} aria-label={`ปี ${r.year} ${name} ${show(v)}`} style={{ flex: 1, minWidth: 0, border: 0, padding: 0, background: 'transparent', cursor: 'pointer' }}>
            <span style={{ display: 'block', position: 'relative', height: H }}>
              <i style={{ position: 'absolute', left: '12%', right: '12%', top: (hi - Math.max(v, 0)) * k, height: Math.max(2, Math.abs(v) * k), borderRadius: v < 0 ? '0 0 4px 4px' : '4px 4px 0 0', background: v < 0 ? '#e5484d' : '#4b2fd6', opacity: sel ? 1 : 0.45 }} />
              <i style={{ position: 'absolute', left: 0, right: 0, top: hi * k, height: 1, background: '#c9c3dd' }} />
            </span>
            <span className="num" style={{ display: 'block', fontSize: 11, lineHeight: '22px', fontWeight: sel ? 700 : 400, color: sel ? 'var(--ink)' : 'var(--ink-2)' }}>{`’${String(r.year).slice(2)}`}</span>
          </button>
        ); })}
      </div>
    </div>
  );
}

function Path({ path }) {
  const [at, setAt] = useState(null);
  const W = 340, H = 170, R = 8, B = 20;
  const t = (d) => new Date(d).getTime();
  const dots = path.dots.filter((d) => d.v);
  const t0 = t(path.line[0].date), t1 = t(path.line[path.line.length - 1].date);
  const vals = [...path.line.map((p) => p.v), ...dots.map((d) => d.v)];
  const lo = Math.log(Math.min(...vals)), hi = Math.log(Math.max(...vals));
  const X = (d) => Math.max(4, ((t(d) - t0) / (t1 - t0)) * (W - R - 4) + 4);
  const Y = (v) => 16 + (1 - (Math.log(v) - lo) / (hi - lo || 1)) * (H - B - 22);
  const ticks = [0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 50, 100].filter((v) => Math.log(v) >= lo - 0.01 && Math.log(v) <= hi + 0.01);
  const biz = path.key === 'eps' ? 'กำไรต่อหุ้น' : 'ยอดขายต่อหุ้น';
  const move = (e) => { const b = e.currentTarget.getBoundingClientRect(); const d = t0 + ((e.clientX - b.left) / b.width) * (t1 - t0); setAt(path.line.reduce((m, p) => (Math.abs(t(p.date) - d) < Math.abs(t(m.date) - d) ? p : m))); };
  const on = at || path.line[path.line.length - 1];
  const bd = [...dots].reverse().find((d) => d.date <= on.date) || dots[0];
  return (
    <div>
      <div className="num" style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 14px', fontSize: 13 }}>
        <span><i style={{ display: 'inline-block', width: 14, height: 3, borderRadius: 2, background: '#f08c00', verticalAlign: 'middle', marginRight: 5 }} />ราคา <strong>{x1(on.v)}</strong></span>
        <span><i style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 5, background: '#4b2fd6', verticalAlign: 'middle', marginRight: 5 }} />{biz} <strong>{x1(bd.v)}</strong></span>
        <span className="muted">{at ? thDate(on.date) : 'ล่าสุด'}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`ราคาเทียบ${biz} ตั้งแต่ ${thDate(path.from)}`} style={{ display: 'block', touchAction: 'pan-y', marginTop: 4 }} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)}>
        {ticks.map((v) => <g key={v}><line x1="0" x2={W} y1={Y(v)} y2={Y(v)} stroke={v === 1 ? '#c9c3dd' : '#f0edf8'} /></g>)}
        <path d={path.line.map((p, i) => `${i ? 'L' : 'M'}${X(p.date).toFixed(1)} ${Y(p.v).toFixed(1)}`).join('')} fill="none" stroke="#f08c00" strokeWidth="2" strokeLinejoin="round" />
        <path d={dots.map((d, i) => `${i ? 'L' : 'M'}${X(d.date).toFixed(1)} ${Y(d.v).toFixed(1)}`).join('')} fill="none" stroke="#4b2fd6" strokeWidth="2" />
        {dots.map((d) => <circle key={d.date} cx={X(d.date)} cy={Y(d.v)} r="4" fill="#4b2fd6" stroke="#fff" strokeWidth="2" />)}
        {ticks.map((v) => <text key={v} x="2" y={Y(v) - (v === 1 && Y(v) > H - 40 ? -12 : 4)} fontSize="10" fill="#3a3452" stroke="#fff" strokeWidth="3" paintOrder="stroke">{v === 1 ? 'เท่าเดิม' : `${v} เท่า`}</text>)}
        {at && <line x1={X(on.date)} x2={X(on.date)} y1="4" y2={H - B} stroke="#1a1433" strokeWidth="1" strokeDasharray="3 3" />}
        <text x="4" y={H - 5} fontSize="11" fill="#5e5878">{path.line[0].date.slice(0, 4)}</text><text x={W - 4} y={H - 5} fontSize="11" textAnchor="end" fill="#5e5878">{path.line[path.line.length - 1].date.slice(0, 4)}</text>
      </svg>
    </div>
  );
}

// Ten years in one card: did the business really grow, and did the price follow it?
export default function BusinessStory({ ticker, story }) {
  const [d, err] = useLong(ticker);
  const [kind, setKind] = useState('sales');
  const path = useMemo(() => (d ? pricePath(story, d.weeks) : null), [d, story]);
  if (!story) return <section id="story" className="card section"><h2 className="h3">ธุรกิจในระยะยาว</h2><p className="muted" style={{ margin: 0, fontSize: 14 }}>บริษัทนี้มีงบรายปีใน SEC ไม่ถึง 3 ปี ยังดูภาพยาวไม่ได้</p></section>;
  const biz = path && (path.key === 'eps' ? 'กำไรต่อหุ้น' : 'ยอดขายต่อหุ้น');
  return (
    <section id="story" className="card section">
      <div className="section-head"><h2 className="h3">ธุรกิจในระยะยาว</h2><span className="tag tag-fact">{story.years.length} ปีงบ</span></div>
      <div style={{ display: 'flex', gap: 6, overflowX: 'auto', margin: '0 -18px', padding: '2px 18px' }}>
        {KINDS.map(([k, n]) => <button key={k} type="button" className={'chip' + (kind === k ? ' active' : '')} aria-pressed={kind === k} onClick={() => setKind(k)} style={{ flex: 'none' }}>{n}</button>)}
      </div>
      <Bars key={kind} years={story.years} kind={kind} />
      <div style={{ borderTop: '1px dashed var(--dash)', paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>ราคาขึ้นเพราะธุรกิจ หรือเพราะคนยอมจ่ายแพงขึ้น</h3>
        {path ? (
          <>
            <p className="num" style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>จาก {thDate(path.from)} ถึง {thDate(path.to)} ราคาเป็น <strong>{x1(path.price)}</strong> ของเดิม {biz}เป็น <strong>{x1(path.biz)}</strong> {path.mult > 1.15 ? `ส่วนที่เหลือมาจากคนยอมจ่ายแพงขึ้น ${x1(path.mult)}` : path.mult < 0.87 ? 'ธุรกิจโตเร็วกว่าราคา ตอนนี้คนจ่ายถูกลงกว่าเดิม' : 'ราคาเดินตามธุรกิจพอดีๆ'}</p>
            <Path path={path} />
          </>
        ) : <p className="muted" role="status" style={{ margin: 0, fontSize: 13 }}>{err || (d ? 'ประวัติราคาหรือกำไรยังสั้นเกินไปที่จะเทียบกัน' : 'กำลังเทียบกับราคา…')}</p>}
      </div>
      <p className="source" style={{ margin: 0 }}>ที่มา: งบรายปีจาก SEC และราคาย้อนหลัง · กำไรต่อยอดขายคิดจาก{story.marginOf} · ปรับการแตกหุ้นแล้ว · กราฟล่างเริ่มจากจุดเดียวกัน ระยะห่างเท่ากันคือโตเป็นเท่าตัวเท่ากัน ไม่รวมปันผล</p>
    </section>
  );
}
