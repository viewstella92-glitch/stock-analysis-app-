import { thDate } from '@/lib/format';

const ST = { real: ['เริ่มเป็นจริง', '#ffb3a7'], no: ['ตัวเลขยังไม่เป็น', 'var(--up-bg)'], wait: ['ยังไม่เกิด', '#edeaf5'] };
const V = { real: ['ตัวเลขของบริษัทเองเริ่มเป็นอย่างที่ตลาดกลัว', 'var(--down-bg)'], part: ['จริงบางส่วน ยังไม่ลามไปทั้งธุรกิจ', '#fff6cc'], no: ['ตัวเลขยังไม่เป็นอย่างที่กลัว', 'var(--up-bg)'] };

// Why the price fell, and whether the reported numbers agree with the fear.
export default function FearCard({ data, old }) {
  if (!data) return null;
  const [v, bg] = V[data.verdict];
  return (
    <section id="fear" className="card section" style={{ gap: 12 }}>
      <div className="section-head"><h2 className="h3">ตลาดกลัวอะไรอยู่</h2><span className="tag tag-fact">ค้นเมื่อ {thDate(data.asOf)}</span></div>
      <div style={{ background: bg, borderRadius: 14, padding: '10px 12px', lineHeight: 1.45 }}><strong style={{ fontSize: 16 }}>{data.head}</strong><div style={{ fontSize: 14 }}>{v}</div></div>
      {old && <p className="warn" style={{ margin: 0, fontSize: 13 }}>มีงบใหม่ออกหลังจากที่ค้นไว้ ข้อมูลส่วนนี้อาจเก่าแล้ว</p>}
      <div>
        {data.fears.map((f) => { const [w, c] = ST[f.st]; return (
          <div key={f.t} style={{ padding: '10px 0', borderBottom: '1px dashed var(--dash)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}><strong style={{ fontSize: 15 }}>{f.t}</strong><span className="tag" style={{ flex: 'none', background: c, color: 'var(--ink)', fontWeight: 700, fontSize: 12, padding: '3px 9px' }}>{w}</span></div>
            <div className="num" style={{ fontSize: 14, lineHeight: 1.55, color: 'var(--ink-2)' }}>{f.text}</div>
          </div>
        ); })}
      </div>
      <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55 }}><strong>งบรอบหน้าให้ดู:</strong> {data.test}</p>
      <p className="source" style={{ margin: 0 }}>AI ค้นและสรุป อาจตีความคลาดเคลื่อน ตัวเลขมาจากเอกสารบริษัท: {data.links.map(([t, u], i) => <span key={u}>{i > 0 && ' · '}<a href={u} target="_blank" rel="noreferrer">{t}</a></span>)}</p>
    </section>
  );
}
