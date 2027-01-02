'use client';
import { GROUPS } from '@/lib/answer';
import { thDate } from '@/lib/format';

const BG = { go: 'var(--lime)', wait: 'var(--yellow)', care: '#ffb3a7', calm: '#edeaf5' };

const lv = (v) => '$' + v.toLocaleString('en-US', { maximumFractionDigits: v >= 100 ? 0 : v >= 20 ? 1 : 2 });
const gap = (to, from) => { const x = (to / from - 1) * 100; return `${x < 0 ? '−' : '+'}${Math.abs(x).toFixed(0)}%`; };

// Recent daily prices with the levels of the plan.
function PlanChart({ ticker, closes, lines }) {
  if (!closes || closes.length < 10) return <p className="muted" style={{ margin: 0, fontSize: 13 }}>ยังดึงกราฟราคาไม่ได้</p>;
  const all = closes.concat(lines.map((l) => l.v)), lo = Math.min(...all), hi = Math.max(...all), H = 150;
  const y = (v) => H - 6 - ((v - lo) / (hi - lo || 1)) * (H - 14);
  const pts = closes.map((v, i) => `${((i / (closes.length - 1)) * 250).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const tags = [...lines].sort((a, b) => b.v - a.v).map((l) => ({ ...l, t: y(l.v) + 4 }));
  for (let i = 1; i < tags.length; i++) tags[i].t = Math.max(tags[i].t, tags[i - 1].t + 14); // labels never overlap
  const over = tags.length ? Math.max(0, tags[tags.length - 1].t - (H - 1)) : 0;
  return (
    <svg viewBox={`0 0 332 ${H}`} width="100%" role="img" aria-label={`กราฟราคา ${ticker} 4 เดือน ${lines.map((l) => `${l.name} ${lv(l.v)}`).join(' ')}`} style={{ display: 'block' }}>
      <polyline points={pts} fill="none" stroke="#4b2fd6" strokeWidth="2.2" strokeLinejoin="round" />
      {tags.map((l) => <g key={l.name}><line x1="0" x2="250" y1={y(l.v)} y2={y(l.v)} stroke={l.c} strokeWidth="2" strokeDasharray="5 4" /><text className="num" x="256" y={l.t - over} fontSize="12" fontWeight="700" fill={l.c}>{l.name} {lv(l.v)}</text></g>)}
    </svg>
  );
}

function Cell({ name, value, sub, bg, first }) {
  return <div style={{ flex: 1, minWidth: 0, padding: '10px 11px', borderLeft: first ? 'none' : '1px solid #e9e5f5', background: bg }}><div style={{ fontSize: 13 }}>{name}</div><div className="num" style={{ fontSize: value.length > 7 ? 18 : 21, fontWeight: 800, lineHeight: 1.3, whiteSpace: 'nowrap' }}>{value}</div><div className="num" style={{ fontSize: 13 }}>{sub}</div></div>;
}

// One screen: where the price is, where to buy, add and sell, how that went in the past, and when to stop adding.
export default function AnswerCard({ ticker, data, next, price, closes }) {
  const { plan: p, stage, pass, odds: o } = data;
  const lines = p ? [p.sell && { name: pass ? 'ขาย' : 'แนวต้าน', v: p.sell, c: '#05603a' }, p.buy && { name: pass ? 'ซื้อ' : 'แนวรับ', v: p.buy, c: '#b54708' }, pass && p.add && { name: 'ถัว', v: p.add, c: '#4b2fd6' }].filter(Boolean) : [];
  const g = GROUPS.find((x) => x.k === data.k);
  return (
    <>
      <section id="verdict" style={{ margin: '14px 16px 0', padding: '15px 18px', background: g.color, border: '2px solid var(--ink)', borderRadius: 22, boxShadow: 'var(--shadow)' }}>
        <h2 style={{ margin: 0, fontSize: 27, fontWeight: 800, lineHeight: 1.25 }}>{data.title || g.name}</h2>
        <p style={{ margin: 0, fontSize: 15, lineHeight: 1.5 }}>{data.why}</p>
      </section>
      {data.late && <p className="warn" style={{ margin: '12px 16px 0', fontSize: 13, lineHeight: 1.5 }}>บริษัทประกาศงบใหม่แล้วเมื่อ {thDate(data.late, { year: false })} ตัวเลขธุรกิจข้างล่างยังเป็นงบก่อนหน้านั้น</p>}
      <section className="card-flat" style={{ margin: '16px 16px 0', borderRadius: 20, padding: '12px 12px 8px' }}><PlanChart ticker={ticker} closes={closes} lines={lines} /></section>
      {p && price > 0 && (p.buy || p.sell) && (
        <section className="card-flat" aria-label="แผนราคา" style={{ margin: '14px 16px 0', borderRadius: 20, overflow: 'hidden', display: 'flex' }}>
          <Cell first name={pass ? 'ซื้อ' : 'แนวรับ'} value={p.buy ? (lv(p.low) === lv(p.high) || p.high >= 1000 ? lv(p.buy) : `${lv(p.low).replace(/\.\d+$/, p.low >= 20 ? '' : '$&')}–${lv(p.high).slice(1).replace(/\.\d+$/, p.high >= 20 ? '' : '$&')}`) : 'ยังไม่มี'} sub={!p.buy ? 'รอราคาสร้างฐาน' : stage === 'buy' ? 'ใกล้แล้ว' : `ห่าง ${gap(p.buy, price)}`} />
          {pass && <Cell name="ถัวถ้าลงถึง" value={p.add ? lv(p.add) : 'ยังไม่มี'} sub={p.add ? (stage === 'add' ? 'ถึงแล้ว' : `อีก ${gap(p.add, price)}`) : 'ไม่มีแนวรับชัด'} />}
          <Cell name={pass ? 'ขายทำกำไร' : 'แนวต้าน'} value={p.sell ? lv(p.sell) : 'ยังไม่มี'} sub={p.sell ? (stage === 'sell' ? 'ถึงแล้ว' : gap(p.sell, price)) : 'ไม่มีแนวต้านชัด'} bg={p.sell ? '#e4f8ec' : undefined} />
        </section>
      )}
      {o && (
        <section className="card-flat num" style={{ margin: '14px 16px 0', borderRadius: 20, padding: '11px 14px', fontSize: 14, lineHeight: 1.55 }}>
          <strong>ในอดีต ระยะเท่านี้</strong><br />ถึงแนวต้านใน 1 ปี <strong>{o.hit}</strong> มักใช้ราว {o.time}<br />แต่ระหว่างทางเคยลงเกิน 15% <strong>{o.dip}</strong>
        </section>
      )}
      <p style={{ margin: '12px 20px 0', fontSize: 14, lineHeight: 1.55 }}>
        {pass ? <><strong>ถัวได้เมื่อ</strong> พื้นฐานยังผ่าน ถ้างบแย่ลงให้หยุดถัว</> : <><strong>ยังไม่แนะนำให้ถัว</strong> เพราะพื้นฐานยังไม่ผ่าน</>}
        {(next || data.next) && <><br /><strong>{next ? `งบออก ${thDate(next, { year: false })}` : 'งบรอบหน้า'}</strong> {data.next || 'ดูงบก่อนค่อยซื้อเพิ่ม'}</>}
      </p>
    </>
  );
}

// The business check behind the answer.
export function Basics({ data }) {
  if (!data || !data.rows.length) return null;
  return (
    <section className="card-flat" aria-label="พื้นฐาน" style={{ margin: '16px 16px 0', borderRadius: 20, overflow: 'hidden' }}>
      {data.rows.map((r, n) => (
        <div key={r.q} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 14px', borderTop: n ? '1px solid #e9e5f5' : 'none' }}>
          <div style={{ flex: 1, minWidth: 0 }}><h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>{r.q}</h3><p className="num" style={{ margin: 0, fontSize: 14, lineHeight: 1.45 }}>{r.text}</p></div>
          <span style={{ flex: 'none', maxWidth: 140, textAlign: 'center', background: BG[r.tone], borderRadius: 20, padding: '4px 12px', fontSize: 13, fontWeight: 700, lineHeight: 1.35 }}>{r.a}</span>
        </div>
      ))}
    </section>
  );
}
