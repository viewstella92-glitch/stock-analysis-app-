'use client';
import { useEffect, useState } from 'react';

const WORD = { yes: 'ใช้ได้', no: 'ไม่ต่างจากสุ่ม', opposite: 'มักตรงข้าม', few: 'ตัวอย่างน้อย' };
const BG = { yes: 'var(--up-bg)', no: '#edeaf5', opposite: 'var(--down-bg)', few: 'var(--yellow)' };
const sign = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}%`;

export default function ValueProof({ brief = false }) {
  const [d, setD] = useState(null);
  const [msg, setMsg] = useState('กำลังทดสอบย้อนหลัง อาจใช้เวลา 1-2 นาทีในครั้งแรก…');
  useEffect(() => {
    fetch('/api/score/value')
      .then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error); setD(j); setMsg(''); })
      .catch((e) => setMsg(e.message || 'โหลดไม่ได้ ลองใหม่ภายหลัง'));
  }, []);
  const row = (k) => d && d.rows.find((r) => r.key === k && r.n > 0);
  if (brief) {
    const c = row('cheap');
    const e = row('dear');
    if (!c || !e) return null;
    const ok = c.useful === 'yes' || e.useful === 'yes';
    return (
      <p className="warn" style={{ margin: '14px 16px 0', fontSize: 13, lineHeight: 1.55 }}>
        <strong>{ok ? 'สูตรมูลค่าช่วยได้บ้าง แต่ไม่แม่นทุกครั้ง' : 'อย่าซื้อเพราะแอพบอกว่า “ถูก” อย่างเดียว'}</strong><br />
        ทดสอบย้อนหลัง {d.stocks} ตัว ผ่านไป 1 ปีชนะตลาด: ตอนบอกว่าถูก {c.beatPct}% ตอนบอกว่าแพง {e.beatPct}% สุ่มซื้อ {d.base.beatPct}% · <a href="/score">ดูทั้งหมด</a>
      </p>
    );
  }
  return (
    <section className="card section">
      <div className="section-head">
        <h2 className="h3">ทดสอบคำว่า “ถูก” กับ “แพง”</h2>
        <span className="tag tag-fact">ราว 10 ปี</span>
      </div>
      {msg && <p className="muted" role="status" style={{ margin: 0, fontSize: 14 }}>{msg}</p>}
      {d && d.base && (
        <>
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55 }}>ถ้าสุ่มซื้อหุ้นกลุ่มนี้ ผ่านไป 1 ปีชนะตลาด <strong>{d.base.beatPct}%</strong> ของครั้ง เทียบกับตอนที่แอพจะบอกว่า:</p>
          <div>
            {d.rows.filter((r) => r.n > 0).map((r) => (
              <div key={r.key} className="row-dash">
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 700 }}>{r.name}</div>
                  <div className="num muted" style={{ fontSize: 12, lineHeight: 1.5 }}>ชนะตลาด {r.beatPct}% จาก {r.n} ครั้ง · ค่ากลาง {sign(r.median)}</div>
                </div>
                {r.useful && <span className="tag" style={{ background: BG[r.useful], fontWeight: 700 }}>{WORD[r.useful]}</span>}
              </div>
            ))}
          </div>
          <p className="source" style={{ margin: 0 }}>หุ้นใหญ่สหรัฐฯ {d.stocks} ตัว เช็คไตรมาสละครั้ง ใช้เฉพาะงบที่ยื่นแล้วก่อนวันนั้น และสูตร P/E เดียวกับแอพ · ไม่รวมธนาคาร ชิป พลังงาน และรถยนต์ ที่แอพใช้สูตรอื่น · เป็นบริษัทที่ยังใหญ่อยู่ถึงวันนี้ ผลจึงดูดีกว่าความจริง โดยเฉพาะหุ้นที่เคยร่วงแล้วฟื้น · ไม่รวมปันผล</p>
        </>
      )}
    </section>
  );
}
