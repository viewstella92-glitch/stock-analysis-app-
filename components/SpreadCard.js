'use client';
import { useEffect, useState } from 'react';

// Home: are these really different companies, or one bet with many names?
export default function SpreadCard() {
  const [d, setD] = useState(null);
  useEffect(() => { fetch('/api/spread').then((r) => (r.ok ? r.json() : null)).then(setD).catch(() => {}); }, []);
  if (!d || !d.groups) return null;
  const g = d.groups[0], share = Math.round((g.list.length / d.n) * 100), heavy = share >= 50;
  return (
    <section className="card section" aria-label="หุ้นกระจุกไหม" style={{ marginTop: 14, gap: 10 }}>
      <h2 className="h3">หุ้นของเรากระจุกไหม</h2>
      <p style={{ margin: 0, fontSize: 15, lineHeight: 1.5 }}>{heavy ? <><strong>ค่อนข้างกระจุก</strong> {g.list.length} จาก {d.n} ตัวเป็น{g.name} ถ้าสายนี้แย่ มักลงด้วยกัน</> : <><strong>กระจายพอใช้</strong> สายที่เยอะสุดคือ{g.name} {g.list.length} จาก {d.n} ตัว</>}</p>
      <div>
        {d.groups.map((x) => (
          <div key={x.key} style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '2px 8px', padding: '5px 0', fontSize: 13 }}>
            <span style={{ fontWeight: 600 }}>{x.name}</span><span className="num" style={{ fontWeight: 700 }}>{x.list.length}</span>
            <span aria-hidden="true" style={{ gridColumn: '1 / -1', height: 8, borderRadius: 4, background: '#edeaf5' }}><i style={{ display: 'block', height: 8, width: `${(x.list.length / d.n) * 100}%`, borderRadius: 4, background: 'var(--violet)' }} /></span>
            <span className="muted" style={{ gridColumn: '1 / -1', fontSize: 12 }}>{x.list.join(' ')}</span>
          </div>
        ))}
      </div>
      {d.pairs.length > 0 && <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}><strong>ขึ้นลงด้วยกันบ่อย:</strong> {d.pairs.map((p) => `${p.a} กับ ${p.b}`).join(', ')}</p>}
      {d.apart.length > 0 && <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}><strong>เดินคนละทางกับตัวอื่น:</strong> {d.apart.map((p) => p.t).join(', ')}</p>}
      <p className="source" style={{ margin: 0 }}>นับจากทุกตัวที่ติดตาม ไม่ใช่จำนวนเงิน · การขึ้นลงดูจากราคารายสัปดาห์ 1 ปี เวลาตลาดตกหนัก หุ้นส่วนใหญ่มักลงพร้อมกันอยู่ดี</p>
    </section>
  );
}
