'use client';
import { GROUPS } from '@/lib/answer';
import { thDate } from '@/lib/format';
import { TYPES } from '@/lib/swing';

const BG = { go: 'var(--lime)', wait: 'var(--yellow)', care: '#ffb3a7', calm: '#edeaf5' };

const lv = (v) => '$' + v.toLocaleString('en-US', { maximumFractionDigits: v >= 100 ? 0 : v >= 20 ? 1 : 2 });
const gap = (to, from) => { const x = (to / from - 1) * 100; return `${x < 0 ? '−' : '+'}${Math.abs(x).toFixed(0)}%`; };

// Weekly prices with the levels of the plan.
function PlanChart({ ticker, closes, lines, years }) {
  if (!closes || closes.length < 10) return <p className="muted" style={{ margin: 0, fontSize: 13 }}>ยังดึงกราฟราคาไม่ได้</p>;
  const all = closes.concat(lines.map((l) => l.v)), lo = Math.min(...all), hi = Math.max(...all), H = 150;
  const y = (v) => H - 6 - ((v - lo) / (hi - lo || 1)) * (H - 14);
  const pts = closes.map((v, i) => `${((i / (closes.length - 1)) * 250).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const tags = [...lines].sort((a, b) => b.v - a.v).map((l) => ({ ...l, t: y(l.v) + 4 }));
  for (let i = 1; i < tags.length; i++) tags[i].t = Math.max(tags[i].t, tags[i - 1].t + 14); // labels never overlap
  const over = tags.length ? Math.max(0, tags[tags.length - 1].t - (H - 1)) : 0;
  return (<>
    <div className="muted" style={{ fontSize: 13 }}>กราฟ {years} ปี</div>
    <svg viewBox={`0 0 332 ${H}`} width="100%" role="img" aria-label={`กราฟราคา ${ticker} ${years} ปี ${lines.map((l) => `${l.name} ${lv(l.v)}`).join(' ')}`} style={{ display: 'block' }}>
      <polyline points={pts} fill="none" stroke="#4b2fd6" strokeWidth="2.2" strokeLinejoin="round" />
      {tags.map((l) => <g key={l.name}><line x1="0" x2="250" y1={y(l.v)} y2={y(l.v)} stroke={l.c} strokeWidth="2" strokeDasharray="5 4" /><text className="num" x="256" y={l.t - over} fontSize="12" fontWeight="700" fill={l.c}>{l.name} {lv(l.v)}</text></g>)}
    </svg>
  </>);
}

function Cell({ name, value, sub, bg, first }) {
  return <div style={{ flex: 1, minWidth: 0, padding: '10px 11px', borderLeft: first ? 'none' : '1px solid #e9e5f5', background: bg }}><div style={{ fontSize: 13 }}>{name}</div><div className="num" style={{ fontSize: value.length > 7 ? 18 : 21, fontWeight: 800, lineHeight: 1.3, whiteSpace: 'nowrap' }}>{value}</div><div className="num" style={{ fontSize: 13 }}>{sub}</div></div>;
}

const Pill = ({ t, c }) => <span style={{ flex: 'none', background: c, borderRadius: 20, padding: '4px 12px', fontSize: 13, fontWeight: 700 }}>{t}</span>;
const ALL = { keep: 'ถือต่อ', watch: 'เฝ้าดูใกล้ชิด', sell: 'เข้าเงื่อนไขขาย', none: 'งบยังน้อย ตัดสินไม่ได้' };

// For someone who already owns it: is the business still good, and is the price still going?
const AIM = { up: 'บริษัทเพิ่มเป้าของตัวเอง', down: 'บริษัทลดเป้าของตัวเอง', same: 'บริษัทคงเป้าเดิม' };
function Holding({ exit, pass, biz, guide }) {
  if (!exit) return null;
  const type = TYPES[exit.type] || TYPES.steady;
  const rows = [
    [`งบ${type.name ? ` · ${type.name}` : ''}`, (exit.type === 'cycle' && exit.note && exit.note.length ? exit.note : [biz].concat(exit.note || [])).concat((guide && AIM[guide.dir]) || []), exit.k === 'none' ? ['ยังไม่รู้', BG.calm] : exit.weak ? ['แย่ลง', BG.care] : pass && exit.k === 'keep' ? ['ยังดี', BG.go] : ['ต้องดู', BG.wait]],
    ['กราฟ', exit.below == null ? 'ราคาย้อนหลังยังไม่ถึง 200 วัน' : exit.below === 0 ? (exit.tired ? 'เพิ่งกลับขึ้นเหนือค่าเฉลี่ย 200 วัน' : 'ราคาสูงกว่าค่าเฉลี่ย 200 วัน') : `ต่ำกว่าค่าเฉลี่ย 200 วัน มา ${exit.below >= 250 ? 'เกินปี' : `${exit.below} วันทำการ`}`, exit.below == null ? ['ยังไม่รู้', BG.calm] : exit.tired ? [exit.below === 0 ? 'รอยืนยัน' : 'หมดแรง', BG.wait] : exit.below ? ['เริ่มอ่อน', BG.wait] : ['แข็งแรง', BG.go]],
  ];
  return (
    <section aria-label="ถ้าถืออยู่">
      <h2 style={{ margin: '16px 20px 6px', fontSize: 17, fontWeight: 800 }}>ถ้าถืออยู่: {ALL[exit.k === 'keep' && !pass ? 'watch' : exit.k]}</h2>
      <div className="card-flat" style={{ margin: '0 16px', borderRadius: 20, overflow: 'hidden' }}>
        {rows.map(([q, text, [t, c]], n) => <div key={q} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 14px', borderTop: n ? '1px solid #e9e5f5' : 'none' }}><div style={{ flex: 1, minWidth: 0 }}><strong style={{ fontSize: 15 }}>{q}</strong><div className="num" style={{ fontSize: 14, lineHeight: 1.45 }}>{[].concat(text).filter(Boolean).map((x) => <div key={x}>{x}</div>)}</div></div><Pill t={t} c={c} /></div>)}
      </div>
    </section>
  );
}

// One screen: where the price is, where to buy, add and sell, how that went in the past, and when to stop adding.
export default function AnswerCard({ ticker, data, next, price, closes, years }) {
  const { plan: p, stage, pass, exit, biz, guide } = data;
  const lines = p ? [p.sell && { name: 'ต้าน', v: p.sell, c: '#05603a' }, p.buy && { name: pass ? 'ซื้อ' : 'รับ', v: p.buy, c: '#b54708' }, pass && p.add && { name: 'ถัว', v: p.add, c: '#4b2fd6' }].filter(Boolean) : [];
  const g = GROUPS.find((x) => x.k === data.k);
  return (
    <>
      <section id="verdict" style={{ margin: '14px 16px 0', padding: '15px 18px', background: g.color, border: '2px solid var(--ink)', borderRadius: 22, boxShadow: 'var(--shadow)' }}>
        <h2 style={{ margin: 0, fontSize: 27, fontWeight: 800, lineHeight: 1.25 }}>{data.title || g.name}</h2>
        <p style={{ margin: 0, fontSize: 15, lineHeight: 1.5 }}>{data.why}</p>
      </section>
      {data.late && <p className="warn" style={{ margin: '12px 16px 0', fontSize: 13, lineHeight: 1.5 }}>บริษัทประกาศงบใหม่แล้วเมื่อ {thDate(data.late, { year: false })} ตัวเลขธุรกิจข้างล่างยังเป็นงบก่อนหน้านั้น</p>}
      <section className="card-flat" style={{ margin: '16px 16px 0', borderRadius: 20, padding: '12px 12px 8px' }}><PlanChart ticker={ticker} closes={closes} lines={lines} years={years} /></section>
      {p && price > 0 && (p.buy || p.sell) && (
        <section className="card-flat" aria-label="แผนราคา" style={{ margin: '14px 16px 0', borderRadius: 20, overflow: 'hidden', display: 'flex' }}>
          <Cell first name={pass ? 'ซื้อแถว' : 'แนวรับใหญ่'} value={p.buy ? lv(p.buy) : 'ยังไม่มี'} sub={!p.buy ? 'รอราคาสร้างฐาน' : stage === 'buy' ? 'ใกล้แล้ว' : `ห่าง ${gap(p.buy, price)}`} />
          {pass && <Cell name="ถัวถ้าลงถึง" value={p.add ? lv(p.add) : 'ยังไม่มี'} sub={p.add ? (stage === 'add' ? 'ถึงแล้ว' : `อีก ${gap(p.add, price)}`) : 'ไม่มีแนวรับชัด'} />}
          <Cell name={p.flat ? 'เป้าแรก' : 'แนวต้านใหญ่'} value={p.sell ? lv(p.sell) : 'ยังไม่มี'} sub={p.sell ? (stage === 'sell' ? 'ถึงแล้ว' : gap(p.sell, price)) : 'ไม่มีแนวต้านชัด'} bg={p.sell ? '#e4f8ec' : undefined} />
        </section>
      )}
      <Holding exit={exit} pass={pass} biz={biz} guide={guide} />
      <p style={{ margin: '12px 20px 0', fontSize: 14, lineHeight: 1.55 }}>
        <strong>ขายเมื่อ</strong> {(TYPES[exit && exit.type] || TYPES.steady).when}
        {pass && exit && ['steady', 'fast'].includes(exit.type) && <><br /><strong>ในอดีต</strong> ถือแบบนี้ได้กำไรเกิน 10% ราว 8 ใน 10 ครั้ง</>}
        {(next || data.next) && <><br /><strong>{next ? `${new Date(next) - Date.now() > 21 * 86400000 ? 'คาดว่างบออกราว' : 'งบออก'} ${thDate(next, { year: false })}` : 'งบรอบหน้า'}</strong> {data.next || 'ดูงบก่อนค่อยซื้อเพิ่ม'}</>}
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
