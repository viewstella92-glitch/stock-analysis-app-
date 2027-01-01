import PatternProof from './PatternProof';
import { thDate } from '@/lib/format';

const BG = { confirmed: 'var(--up-bg)', breakout: 'var(--yellow)', base: 'var(--yellow)', pause: '#edeaf5', falling: 'var(--down-bg)', failed: '#ffb3a7', up: 'var(--up-bg)' };
const STATE = { forming: 'ยังไม่ยืนยัน', confirmed: 'ยืนยันแล้ว', failed: 'ทะลุหลอก', done: 'ถึงเป้าแล้ว' };

// "Is it turning up yet?" — five steps in order, the pattern's key prices, and how often such patterns worked.
export default function ReversalCard({ rev }) {
  const p = rev.pattern;
  return (
    <section id="reversal" className="card section">
      <div className="section-head">
        <h2 className="h3">กลับตัวขึ้นหรือยัง</h2>
        {rev.key !== 'up' && <span className="num" style={{ fontSize: 13, fontWeight: 700 }}>ผ่าน {rev.passed}/5</span>}
      </div>
      <div className="sticker" style={{ textAlign: 'left', fontSize: 17, background: BG[rev.key] }}>{rev.label}</div>
      {rev.key !== 'up' && (
        <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {rev.steps.map((s, i) => (
            <li key={s.label} className="row-dash" style={{ alignItems: 'flex-start' }}>
              <span aria-hidden="true" style={{ width: 28, height: 28, flex: 'none', borderRadius: 14, border: '2px solid var(--ink)', background: s.ok ? 'var(--lime)' : '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 800 }}>{s.ok ? '✓' : i + 1}</span>
              <div>
                <div style={{ fontSize: 14, fontWeight: 700 }}>{s.label}<span className="sr-only">{s.ok ? ' ผ่านแล้ว' : ' ยังไม่ผ่าน'}</span></div>
                <div className="num" style={{ fontSize: 13, lineHeight: 1.45, color: 'var(--ink-2)' }}>{s.note}</div>
              </div>
            </li>
          ))}
        </ol>
      )}
      {p && (
        <div style={{ background: 'var(--violet-soft)', borderRadius: 16, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <strong style={{ fontSize: 15 }}>{p.name} · {STATE[p.state]}</strong>
          <div className="grid-3 num" style={{ fontSize: 12 }}>
            <div>เส้นคอ<div style={{ fontSize: 17, fontWeight: 800 }}>${p.neck}</div></div>
            <div>ผิดทางถ้าปิดต่ำกว่า<div style={{ fontSize: 17, fontWeight: 800 }}>${p.stop}</div></div>
            <div>เป้าตามรูปแบบ<div style={{ fontSize: 17, fontWeight: 800 }}>${p.target}</div></div>
          </div>
          <span style={{ fontSize: 12, lineHeight: 1.5, color: 'var(--ink-2)' }}>
            จุดต่ำ: {p.points.map((x) => `${thDate(x.date, { year: false })} $${x.price}`).join(', ')}
            {p.breakout ? ` · ทะลุเมื่อ ${thDate(p.breakout, { year: false })} วอลุ่ม ${p.volume} เท่า` : ''} · เป้าคือเส้นคอบวกความลึกของฐาน เป็นแค่ค่าประมาณ ไม่ใช่ราคาที่ต้องไปถึง
          </span>
        </div>
      )}
      <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55 }}>ถ้าซื้อเพื่อถือยาว ไม่จำเป็นต้องรอให้ผ่านครบ หุ้นธุรกิจดีที่ร่วงแล้วเด้งกลับ ถือ 3 ปีได้ผลแย่กว่าซื้อเดือนไหนก็ได้ <a href="#when">ดูตัวเลข</a></p>
      <PatternProof />
    </section>
  );
}
