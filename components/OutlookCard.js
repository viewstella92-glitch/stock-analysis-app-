'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { thDate } from '@/lib/format';

const ST = { real: ['เริ่มเป็นจริง', '#ffb3a7'], no: ['ตัวเลขยังไม่เป็น', 'var(--up-bg)'], wait: ['ยังบอกไม่ได้', '#edeaf5'] };
const DIR = { up: ['เพิ่มเป้า', 'var(--up-bg)'], down: ['ลดเป้า', '#ffb3a7'], same: ['คงเป้าเดิม', '#edeaf5'] };

const asked = {}; // one request per stock, however many loaders are on the page
export function Loader({ ticker, quiet }) {
  const router = useRouter(), started = useRef(false);
  const [msg, setMsg] = useState('กำลังอ่านใบประกาศผลประกอบการและข่าว ครั้งแรกใช้เวลาราวครึ่งนาที…');
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (asked[ticker] ||= fetch(`/api/stocks/${ticker}/outlook`, { method: 'POST' }).then((r) => r.json())).then((d) => (d.ok ? router.refresh() : setMsg(d.error || 'ยังสรุปไม่ได้ จะลองใหม่ให้คืนนี้'))).catch(() => setMsg('ยังสรุปไม่ได้ จะลองใหม่ให้คืนนี้'));
  }, [ticker, router]);
  return quiet ? null : <p className="muted" role="status" style={{ margin: 0, fontSize: 14, lineHeight: 1.55 }}>{msg}</p>;
}

const Quote = ({ q, news }) => <details><summary className="source" style={{ cursor: 'pointer', padding: '4px 0' }}>{news ? 'ดูข้อความจากข่าว' : 'ดูหลักฐานจากเอกสาร'}</summary><span className="source" lang="en">“{q}”</span></details>;

// Written by the app itself for every stock: the company's own target, what the market fears, and what the release says about it.
export default function OutlookCard({ ticker, data, old, canLoad }) {
  const has = data && (data.guide || (data.fears && data.fears.length));
  if (!has && !canLoad) return null;
  return (
    <section id="fear" className="card section" style={{ gap: 12 }}>
      <div className="section-head"><h2 className="h3">ตลาดกลัวอะไรอยู่</h2>{has && <span className="tag tag-opinion">AI อ่านจากเอกสารจริง</span>}</div>
      {!has && (data && data.none && !old ? <p className="muted" style={{ margin: 0, fontSize: 14 }}>ใบประกาศล่าสุดของบริษัทนี้ยังสรุปให้ไม่ได้ เพราะหาข้อความที่ใช้เป็นหลักฐานไม่พอ แอพจะลองใหม่ให้เองทุก 3 วัน</p> : <Loader ticker={ticker} />)}
      {has && <>
        {data.guide && (
          <div style={{ background: '#edeaf5', borderRadius: 14, padding: '10px 12px', lineHeight: 1.5 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' }}><strong style={{ fontSize: 15 }}>เป้าของบริษัทเอง</strong>{DIR[data.guide.dir] && <span className="tag" style={{ flex: 'none', background: DIR[data.guide.dir][1], color: 'var(--ink)', fontWeight: 700, border: '1.5px solid var(--ink)' }}>{DIR[data.guide.dir][0]}</span>}</div>
            <div className="num" style={{ fontSize: 14 }}>{data.guide.text}</div>
            <Quote q={data.guide.before ? `${data.guide.quote}” ครั้งก่อน “${data.guide.before}` : data.guide.quote} />
          </div>
        )}
        <div>
          {data.fears.map((f) => (
            <div key={f.t} style={{ padding: '10px 0', borderBottom: '1px dashed var(--dash)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}><strong style={{ fontSize: 15 }}>{f.t}</strong><span className="tag" style={{ flex: 'none', background: ST[f.st][1], color: 'var(--ink)', fontWeight: 700 }}>{ST[f.st][0]}</span></div>
              <div className="num" style={{ fontSize: 14, lineHeight: 1.55, color: 'var(--ink-2)' }}>{f.text}</div>
              <Quote q={f.quote} news={f.onlyNews} />
            </div>
          ))}
        </div>
        {data.watch && <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55 }}><strong>งบรอบหน้าให้ดู:</strong> {data.watch}</p>}
        <p className="source" style={{ margin: 0 }}>สรุปจาก <a href={data.url} target="_blank" rel="noreferrer">ใบประกาศเมื่อ {thDate(data.filed)}</a>{data.update && <> · <a href={data.update.url} target="_blank" rel="noreferrer">ประกาศเพิ่มเติม {thDate(data.update.filed, { year: false })}</a></>}{(data.news || []).map((n) => <span key={n.i}> · <a href={n.url} target="_blank" rel="noreferrer">ข่าว {n.i}</a></span>)} ทุกข้อต้องมีข้อความในเอกสารรองรับ แต่ AI อาจตีความคลาดเคลื่อนได้</p>
        {old && canLoad && <Loader ticker={ticker} quiet />}
      </>}
    </section>
  );
}
