'use client';
import { useState } from 'react';

const WORD = { yes: 'ดีกว่าสุ่มซื้อ', no: 'ไม่ต่างจากสุ่มซื้อ', opposite: 'แย่กว่าสุ่มซื้อ', few: 'ตัวอย่างน้อย' };
const BG = { yes: 'var(--lime)', no: '#edeaf5', opposite: 'var(--down-bg)', few: 'var(--yellow)' };

export default function PatternProof() {
  const [d, setD] = useState(null);
  const [msg, setMsg] = useState('');
  function load(e) {
    if (!e.currentTarget.open || d || msg === 'กำลังทดสอบย้อนหลัง…') return;
    setMsg('กำลังทดสอบย้อนหลัง…');
    fetch('/api/score/patterns')
      .then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error); setD(j); setMsg(''); })
      .catch((x) => setMsg(x.message || 'โหลดไม่ได้ ลองใหม่ภายหลัง'));
  }
  return (
    <details onToggle={load}>
      <summary style={{ fontSize: 14, fontWeight: 700, cursor: 'pointer', padding: '8px 0' }}>รูปแบบพวกนี้เชื่อได้แค่ไหน</summary>
      {msg && <p className="muted" role="status" style={{ margin: 0, fontSize: 13 }}>{msg}</p>}
      {d && (
        <div>
          <p style={{ margin: '4px 0', fontSize: 13, lineHeight: 1.55 }}>สุ่มวันซื้อ ชนะตลาดใน 1 เดือน <strong>{d.base.beatPct}%</strong> ของครั้ง เทียบกับซื้อวันที่แอพเห็นว่ารูปแบบยืนยัน:</p>
          {d.rows.filter((r) => r.n > 0).map((r) => (
            <div key={r.key} className="row-dash">
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 700 }}>{r.name}</div>
                <div className="num muted" style={{ fontSize: 12, lineHeight: 1.5 }}>
                  ชนะตลาด {r.beatPct}% จาก {r.n} ครั้ง{r.ended ? ` · ใน 3 เดือน ถึงเป้าก่อน ${Math.round((r.target / r.ended) * 100)}% หลุดก้นก่อน ${Math.round((r.stop / r.ended) * 100)}%` : ''}
                </div>
              </div>
              <span className="tag" style={{ background: BG[r.useful], fontWeight: 700 }}>{WORD[r.useful]}</span>
            </div>
          ))}
          <p className="source" style={{ margin: '6px 0 0' }}>ทดสอบหุ้นใหญ่สหรัฐฯ {d.stocks} ตัว ย้อนหลัง 5 ปี แต่ละวันแอพเห็นแค่ข้อมูลถึงวันนั้น · เป็นบริษัทที่ยังอยู่ถึงวันนี้ ผลจึงอาจดูดีกว่าจริงเล็กน้อย · ไม่รวมค่าธรรมเนียม</p>
        </div>
      )}
    </details>
  );
}
