'use client';
import { useLong } from './LongChart';
import { GROUPS } from '@/lib/answer';
import { thDate } from '@/lib/format';

const BG = { go: 'var(--lime)', wait: 'var(--yellow)', care: '#ffb3a7', calm: '#edeaf5' };

function Price({ ticker }) {
  const [d, err] = useLong(ticker);
  const w = d && d.weeks ? d.weeks.slice(-261) : [];
  if (!d || w.length < 8) return <p className="muted" role="status" style={{ margin: 0, fontSize: 13, minHeight: 130 }}>{err || (d ? 'ราคาย้อนหลังยังสั้นเกินไป' : 'กำลังโหลดกราฟ…')}</p>;
  const c = w.map((x) => x.close), lo = Math.min(...c), hi = Math.max(...c), now = c[c.length - 1];
  const fall = (1 - now / hi) * 100, years = Math.round((new Date(w[w.length - 1].date) - new Date(w[0].date)) / 31557600000);
  const pts = c.map((v, i) => `${((i / (c.length - 1)) * 322).toFixed(1)},${(100 - ((v - lo) / (hi - lo || 1)) * 94).toFixed(1)}`).join(' ');
  return (
    <>
      <div className="num" style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}><strong>ราคา {years >= 1 ? `${years} ปี` : 'ตั้งแต่เข้าตลาด'}</strong><span className="muted">{fall < 3 ? 'ใกล้จุดสูงสุด' : `ลง ${fall.toFixed(0)}% จากยอด`}</span></div>
      <svg viewBox="0 0 322 104" width="100%" role="img" aria-label={`กราฟราคา ${ticker}`} style={{ display: 'block', marginTop: 6 }}><polyline points={pts} fill="none" stroke="#4b2fd6" strokeWidth="2.4" strokeLinejoin="round" /></svg>
    </>
  );
}

// The whole story on one screen: the answer, three questions, the price, and when to look again.
export default function AnswerCard({ ticker, data, next }) {
  const g = GROUPS.find((x) => x.k === data.k);
  return (
    <>
      <section id="verdict" style={{ margin: '14px 16px 0', padding: '15px 18px', background: g.color, border: '2px solid var(--ink)', borderRadius: 22, boxShadow: 'var(--shadow)' }}>
        <h2 style={{ margin: 0, fontSize: 27, fontWeight: 800, lineHeight: 1.25 }}>{g.name}</h2>
        <p style={{ margin: 0, fontSize: 15, lineHeight: 1.5 }}>{data.why}</p>
      </section>
      {data.late && <p className="warn" style={{ margin: '12px 16px 0', fontSize: 13, lineHeight: 1.5 }}>บริษัทประกาศงบใหม่แล้วเมื่อ {thDate(data.late, { year: false })} ตัวเลขธุรกิจข้างล่างยังเป็นงบก่อนหน้านั้น</p>}
      {data.rows.length > 0 && (
        <section className="card-flat" style={{ margin: '16px 16px 0', borderRadius: 20, overflow: 'hidden' }}>
          {data.rows.map((r, n) => (
            <div key={r.q} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 14px', borderTop: n ? '1px solid #e9e5f5' : 'none' }}>
              <div style={{ flex: 1, minWidth: 0 }}><h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>{r.q}</h3><p className="num" style={{ margin: 0, fontSize: 14, lineHeight: 1.45 }}>{r.text}</p></div>
              <span style={{ flex: 'none', maxWidth: 140, textAlign: 'center', background: BG[r.tone], borderRadius: 20, padding: '4px 12px', fontSize: 13, fontWeight: 700, lineHeight: 1.35 }}>{r.a}</span>
            </div>
          ))}
        </section>
      )}
      <section className="card-flat" style={{ margin: '14px 16px 0', borderRadius: 20, padding: '12px 16px 10px' }}><Price ticker={ticker} /></section>
      {(next || data.next) && <p style={{ margin: '14px 20px 0', fontSize: 14, lineHeight: 1.55 }}><strong>ดูอีกที {next ? thDate(next, { year: false }) : 'งบรอบหน้า'}</strong>{next ? ' วันงบออก' : ''} {data.next || ''}</p>}
    </>
  );
}
