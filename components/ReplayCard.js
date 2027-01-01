'use client';
import { useEffect, useState } from 'react';

const USEFUL = {
  yes: { t: 'ใช้ได้', bg: 'var(--lime)' },
  no: { t: 'ไม่ต่างจากเดา', bg: '#edeaf5' },
  opposite: { t: 'มักตรงข้าม', bg: 'var(--down-bg)' },
  few: { t: 'ตัวอย่างน้อย', bg: 'var(--yellow)' },
};
const sign = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}%`;

export default function ReplayCard() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    fetch('/api/score/replay')
      .then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error); setD(j); })
      .catch((e) => setErr(e.message || 'โหลดไม่ได้'));
  }, []);
  return (
    <section className="card section">
      <div className="section-head">
        <h2 className="h3">ย้อนทดสอบการอ่านกราฟ</h2>
        <span className="tag tag-fact">ไม่เกิน 2 ปี</span>
      </div>
      {err && <p className="warn" style={{ margin: 0 }}>{err}</p>}
      {!d && !err && <p className="muted" style={{ margin: 0, fontSize: 14 }}>กำลังย้อนทดสอบทีละวัน อาจใช้เวลาสักครู่…</p>}
      {d && d.base && (
        <>
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55 }}>ถ้าสุ่มวันซื้อหุ้นในรายการนี้ จะชนะตลาดใน 1 เดือน <strong>{d.base.beatPct}%</strong> ของครั้ง สัญญาณที่ใช้ได้ต้องต่างจากเลขนี้ชัดเจน</p>
          <div>
            {d.rows.filter((r) => r.n > 0).map((r) => {
              const u = USEFUL[r.useful];
              return (
                <div key={r.key} className="row-dash">
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 700 }}>{r.name}</div>
                    <div className="num muted" style={{ fontSize: 12, lineHeight: 1.5 }}>ชนะตลาด {r.beat}/{r.n} ครั้ง ({r.beatPct}%) · ค่ากลาง {sign(r.median)}</div>
                  </div>
                  <span className="tag" style={{ background: u.bg, fontWeight: 700 }}>{u.t}</span>
                </div>
              );
            })}
          </div>
          <p className="source" style={{ margin: 0 }}>
            ทดสอบ {d.stocks} ตัวในรายการ โดยแต่ละวันแอพเห็นแค่ข้อมูลถึงวันนั้น{d.skipped ? ` · ข้าม ${d.skipped} ตัวที่ประวัติราคาสั้นเกินไป` : ''} · สัญญาณเดิมของหุ้นเดิมนับไม่เกินเดือนละครั้ง · หุ้นในรายการเป็นตัวที่เลือกในวันนี้ ผลจึงอาจไม่เหมือนหุ้นทั่วไป · ไม่รวมค่าธรรมเนียม · คำตัดสินเรื่องถูกหรือแพงย้อนทดสอบแบบนี้ไม่ได้ เพราะไม่มีงบย้อนหลังทีละวัน
          </p>
        </>
      )}
    </section>
  );
}
