'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { bigMoney } from '@/lib/format';

const P = { lost: 20, lostAll: 25, worst: 28, worstAll: 46, beat: 40 }; // research/finder
const pc = (v) => `${v < 0 ? '−' : ''}${Math.abs(v).toFixed(0)}%`;
const FIRST = 15;

export default function Finds({ mine }) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [g, setG] = useState('all');
  const [all, setAll] = useState(false);
  useEffect(() => { fetch('/api/finds').then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error); setD(j); }).catch((e) => setErr(e.message || 'โหลดไม่ได้')); }, []);
  const weak = (x) => x.now !== null && x.now < 0;
  const list = d ? d.list.filter((x) => !weak(x)) : [];
  const groups = d ? [...new Map(list.map((x) => [x.group.key, x.group])).values()].map((x) => ({ ...x, n: list.filter((y) => y.group.key === x.key).length })).sort((a, b) => b.n - a.n) : [];
  const shown = list.filter((x) => g === 'all' || x.group.key === g);
  return (
    <>
      <section className="card section" style={{ gap: 8 }}>
        <h2 className="h3">ใช้ลิสต์นี้ยังไง</h2>
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>ใช้<strong>เลี่ยงหุ้นพัง</strong> ไม่ใช่ใช้ชนะตลาด ทดสอบถือ 5 ปี กลุ่มที่ผ่านขาดทุน {P.lost}% ของครั้ง บริษัททั่วไป {P.lostAll}% และ 1 ใน 10 ครั้งที่แย่สุดลงเกิน {P.worst}% เทียบกับ {P.worstAll}%</p>
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>แต่มีแค่ <strong>{P.beat}%</strong> ที่ชนะกองทุนตามตลาด (SPY)</p>
        <details>
          <summary style={{ cursor: 'pointer', fontSize: 14, fontWeight: 700, padding: '4px 0' }}>เกณฑ์ที่ใช้คัด</summary>
          <ul style={{ margin: '4px 0 0', paddingLeft: 18, fontSize: 13, lineHeight: 1.65 }}>
            <li>ยอดขายเกิน $1B โตปีละ 5% ขึ้นไป 3 ปี และปีล่าสุดไม่ลด</li>
            <li>กำไรจากการดำเนินงาน 10% ของยอดขายขึ้นไป และไม่ได้บางลงมาก</li>
            <li>มีเงินสดเหลือทุกปีใน 3 ปี และใกล้เคียงกำไรที่รายงาน</li>
            <li>หนี้จ่ายคืนได้ใน 3 ปี</li>
            <li>ไม่ออกหุ้นเพิ่มเกินปีละ 1%</li>
            <li>ยอดขายไตรมาสล่าสุดไม่หดตัว (ข้อนี้เพิ่มทีหลัง ไม่ได้อยู่ในผลทดสอบ)</li>
          </ul>
          <p className="source" style={{ margin: '6px 0 0' }}>ทดสอบปี 2013–2026 กับบริษัทที่ยังอยู่ในตลาดวันนี้ ตัวที่หายไปไม่มีราคาให้นับ ของจริงน่าจะแย่กว่านี้ทั้งสองกลุ่ม · ยังไม่ได้ดูว่าราคาแพงหรือถูก</p>
        </details>
      </section>

      {!d && <p className={err ? 'warn' : 'muted'} role="status" style={{ margin: '20px 16px', textAlign: 'center', fontSize: 14 }}>{err || 'กำลังอ่านงบบริษัททั้งตลาด ราว 10 วินาที…'}</p>}
      {d && (
        <>
          <div style={{ display: 'flex', gap: 8, padding: '16px 16px 4px', overflowX: 'auto' }}>
            {[{ key: 'all', name: 'ทั้งหมด', n: list.length }, ...groups].map((x) => <button key={x.key} type="button" className={'chip' + (g === x.key ? ' active' : '')} aria-pressed={g === x.key} onClick={() => { setG(x.key); setAll(false); }} style={{ flex: 'none' }}>{x.name} {x.n}</button>)}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '8px 16px 0' }}>
            {(all ? shown : shown.slice(0, FIRST)).map((x) => (
              <Link key={x.t} href={`/stock/${x.t}`} className="card-flat" style={{ textDecoration: 'none', padding: '12px 14px' }}>
                <span style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                  <strong style={{ fontSize: 17 }}>{x.t}</strong>
                  <span className="muted" style={{ flex: 1, minWidth: 0, fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{x.name}</span>
                  {mine.includes(x.t) && <span className="tag" style={{ background: 'var(--lime)', fontWeight: 700 }}>ติดตามอยู่</span>}
                </span>
                <span className="num" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, marginTop: 8, fontSize: 12 }}>
                  {[['ยอดขายต่อปี', bigMoney(x.rev).replace(/\.\d+B/, 'B')], ['โตปีละ', pc(x.g)], ['กำไรต่อยอดขาย', pc(x.m)]].map(([a, b]) => <span key={a}><span className="muted" style={{ display: 'block' }}>{a}</span><strong style={{ fontSize: 16 }}>{b}</strong></span>)}
                </span>
              </Link>
            ))}
            {!all && shown.length > FIRST && <button type="button" className="btn-ghost" onClick={() => setAll(true)}>ดูทั้งหมด {shown.length} ตัว</button>}
          </div>
          <p className="source" style={{ margin: '12px 20px 0' }}>ผ่าน {list.length} จาก {d.checked.toLocaleString('en-US')} บริษัท เรียงตามขนาด ไม่ใช่ตามความน่าซื้อ · งบปี {d.year} และยอดขายไตรมาส {d.quarter} จาก SEC · ตัดออก {d.list.length - list.length} ตัวที่ยอดขายไตรมาสล่าสุดหดตัว: {d.list.filter(weak).map((x) => x.t).join(' ') || '—'}</p>
        </>
      )}
    </>
  );
}
