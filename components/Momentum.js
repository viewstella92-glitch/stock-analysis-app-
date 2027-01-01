'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { edgeWord } from '@/lib/edge';

const sign = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}%`;
const big = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(0)}%`;
const date = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('th-TH', { timeZone: 'UTC', day: 'numeric', month: 'short' });
export const GROUP = { lead: { word: 'กลุ่มนำ', bg: 'var(--lime)' }, mid: { word: 'กลางๆ', bg: '#edeaf5' }, low: { word: 'กลุ่มท้าย', bg: '#ffb3a7' } };

function useJson(url) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let on = true;
    fetch(url).then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error); if (on) setD(j); }).catch((e) => on && setErr(e.message || 'โหลดไม่ได้'));
    return () => { on = false; };
  }, [url]);
  return [d, err];
}

// Stock page: where this stock stands today.
export function MomentumCard({ ticker }) {
  const [d, err] = useJson(`/api/momentum?t=${encodeURIComponent(ticker)}`);
  const m = d && d.mine[0];
  const g = m && m.group && GROUP[m.group];
  return (
    <section id="momentum" className="card section" style={{ gap: 10 }}>
      <div className="section-head">
        <h2 className="h3">แรงส่งเทียบกับตลาด</h2>
        {g && <span className="tag" style={{ background: g.bg, fontWeight: 700 }}>{g.word}</span>}
      </div>
      {!d && <p className="muted" role="status" style={{ margin: 0, fontSize: 14 }}>{err || 'กำลังเทียบกับหุ้นใหญ่ราว 110 ตัว…'}</p>}
      {m && m.mom === null && <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55 }}>{m.why === 'short' ? `ยังดูไม่ได้ ต้องมีราคาย้อนหลังครบ 1 ปี ตอนนี้มี ${m.days} วันทำการ` : 'ดึงราคาย้อนหลังไม่ได้'}</p>}
      {g && (
        <>
          <div className="num" style={{ fontSize: 15, lineHeight: 1.55 }}>12 เดือน (ไม่นับเดือนล่าสุด) <strong>{big(m.mom)}</strong> แรงกว่า <strong>{m.pct}%</strong> ของหุ้นใหญ่ {d.total} ตัว</div>
          <div aria-hidden="true" style={{ position: 'relative', height: 14, borderRadius: 7, border: '2px solid var(--ink)', background: 'linear-gradient(90deg,#ffb3a7 0 20%,#edeaf5 20% 80%,var(--lime) 80%)' }}>
            <span style={{ position: 'absolute', left: `clamp(0px, calc(${m.pct}% - 5px), calc(100% - 10px))`, top: -6, width: 10, height: 22, borderRadius: 5, background: 'var(--ink)' }} />
          </div>
          <div className="num muted" style={{ fontSize: 13, lineHeight: 1.5 }}>{m.group === 'lead' ? 'เข้าเกณฑ์แนวที่เคยมีแนวโน้มชนะตลาด แต่ไม่การันตี และกลับทิศได้แรง' : `จะเข้ากลุ่มนำต้องได้ราว ${big(d.cut)} ขึ้นไป`}</div>
        </>
      )}
      <Link href="/momentum" style={{ fontSize: 13, fontWeight: 700 }}>ดูว่าเชื่อได้แค่ไหน และตัวไหนนำอยู่ ›</Link>
    </section>
  );
}

// Home: one line that answers "which of mine fit the rule?"
export function MomentumStrip() {
  const [d] = useJson('/api/momentum');
  const lead = d ? d.mine.filter((m) => m.group === 'lead').map((m) => m.t) : [];
  return (
    <Link href="/momentum" className="card" style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '16px 16px 0', padding: '14px 16px', textDecoration: 'none' }}>
      <span aria-hidden="true" style={{ fontSize: 24 }}>🚀</span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <strong style={{ display: 'block', fontSize: 16 }}>ตามแรงส่ง</strong>
        <span style={{ fontSize: 14, lineHeight: 1.45 }}>{!d ? 'แนวที่เคยมีแนวโน้มชนะตลาด' : lead.length ? `ของเราอยู่กลุ่มนำ: ${lead.slice(0, 5).join(', ')}${lead.length > 5 ? ` +${lead.length - 5}` : ''}` : 'ตอนนี้ไม่มีหุ้นของเราอยู่กลุ่มนำ ดูว่าตัวไหนนำ'}</span>
      </span>
      <span aria-hidden="true" style={{ fontSize: 20 }}>›</span>
    </Link>
  );
}

export function MomentumToday() {
  const [d, err] = useJson('/api/momentum');
  if (!d) return <section className="card section"><p className="muted" role="status" style={{ margin: 0, fontSize: 14 }}>{err || 'กำลังจัดอันดับหุ้นใหญ่ราว 110 ตัว…'}</p></section>;
  const mine = [...d.mine].sort((a, b) => (b.mom ?? -1e9) - (a.mom ?? -1e9));
  const own = new Set(d.mine.map((m) => m.t));
  return (
    <>
      <section className="card section">
        <div className="section-head"><h2 className="h3">หุ้นของเรา</h2><span className="tag tag-fact">ถึง {date(d.day)}</span></div>
        <div>
          {mine.map((m) => (
            <Link key={m.t} href={`/stock/${m.t}`} className="row-dash" style={{ textDecoration: 'none' }}>
              <strong style={{ width: 62, fontSize: 15 }}>{m.t}</strong>
              <span className="num muted" style={{ flex: 1, fontSize: 13 }}>{m.mom === null ? 'ข้อมูลไม่ถึง 1 ปี' : `${big(m.mom)} · แรงกว่า ${m.pct}%`}</span>
              {m.group && <span className="tag" style={{ background: GROUP[m.group].bg, fontWeight: 700 }}>{GROUP[m.group].word}</span>}
            </Link>
          ))}
        </div>
      </section>
      <section className="card section">
        <div className="section-head"><h2 className="h3">กลุ่มนำตอนนี้</h2><span className="tag tag-fact">{d.lead.length} จาก {d.total} ตัว</span></div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {d.lead.map((x) => <Link key={x.t} href={`/stock/${x.t}`} className="num" style={{ textDecoration: 'none', border: '2px solid var(--ink)', borderRadius: 12, padding: '8px 10px', fontSize: 13, background: own.has(x.t) ? 'var(--lime)' : '#fff' }}><strong>{x.t}</strong> {big(x.mom)}</Link>)}
        </div>
        <p className="source" style={{ margin: 0 }}>20% บนของหุ้นใหญ่สหรัฐฯ ที่แอพใช้ทดสอบ เรียงจากผลตอบแทน 12 เดือน ไม่นับเดือนล่าสุด · เป็นผลจากสูตร ไม่ใช่คำแนะนำให้ซื้อ</p>
      </section>
    </>
  );
}

const NAME = { mom: 'แรงส่ง: ขึ้นนำในรอบ 12 เดือน', high: 'ราคาใกล้จุดสูงสุดของปี', calm: 'ราคานิ่ง แกว่งน้อย', quality: 'ทำกำไรเก่งเทียบสินทรัพย์', earn: 'กำไรไตรมาสล่าสุดโตแรง', combo: 'รวมแรงส่ง + กำไรเก่ง + กำไรโต', cheap: 'หุ้นถูก' };
const WORD = { good: ['หลักฐานดี', 'var(--up-bg)'], maybe: ['มีแวว ยังไม่ชัด', 'var(--yellow)'], no: ['ไม่ต่าง', '#edeaf5'], bad: ['แพ้กลุ่ม', 'var(--down-bg)'] };

export function MomentumProof() {
  const [d, err] = useJson('/api/score/edge');
  if (!d) return <section className="card section"><h2 className="h3">เชื่อได้แค่ไหน</h2><p className="muted" role="status" style={{ margin: 0, fontSize: 14 }}>{err || 'กำลังทดสอบย้อนหลัง อาจใช้เวลา 1-2 นาทีในครั้งแรก…'}</p></section>;
  const mom = d.rows.find((r) => r.key === 'mom');
  const w = edgeWord(mom);
  const funds = d.funds.filter((f) => f.rule === 'mom');
  const years = Math.round(d.months / 12);
  const s = d.single;
  return (
    <>
      <section className="card section">
        <h2 className="h3">เชื่อได้แค่ไหน</h2>
        <div className="sticker" style={{ textAlign: 'left', fontSize: 16, background: WORD[w][1] }}>{w === 'good' ? 'เคยชนะค่อนข้างชัด แต่ไม่การันตี' : w === 'maybe' ? 'มีแววที่สุดที่ทดสอบ แต่ยังไม่ชัดพอจะการันตี' : 'ตอนนี้หลักฐานอ่อนลงแล้ว อย่าเพิ่งใช้'}</div>
        <div style={{ fontSize: 14, lineHeight: 1.6 }}>
          <strong>ซื้อทั้งกลุ่มนำ ปรับทุกเดือน {years} ปี</strong><br />
          ได้ปีละ <strong className="num">{sign(mom.yearly)}</strong> เทียบกับถือหุ้นทุกตัวในกลุ่มเท่ากัน {sign(d.group)} ต่างกัน <strong className="num">{sign(mom.vsGroup)}</strong> ต่อปี
        </div>
        <div style={{ fontSize: 14, lineHeight: 1.6 }}>
          <strong>กองทุนจริงที่ใช้แนวนี้ หลังหักค่าธรรมเนียม</strong>
          {funds.map((f) => <div key={f.t} className="num">{f.t} ตั้งแต่ปี {f.from.slice(0, 4)}: ปีละ {sign(f.fund)} ตลาด {sign(f.market)} ({sign(f.gap)}) · ช่วง 1 ปีที่แย่สุด {f.worst < 0 ? `แพ้ตลาด ${Math.abs(f.worst).toFixed(0)}%` : 'ไม่แพ้ตลาด'}</div>)}
        </div>
        {s && (
          <div className="warn" style={{ fontSize: 13, lineHeight: 1.6 }}>
            <strong>ซื้อตัวเดียวไม่เหมือนซื้อทั้งกลุ่ม</strong><br />
            สุ่มหยิบ 1 ตัวจากกลุ่มนำแล้วถือ 1 ปี ชนะตลาด {s.mom.win}% ของครั้ง หยิบจากหุ้นทั้งหมด {s.any.win}% และมี {s.mom.bad}% ที่แพ้ตลาดเกิน 20%
          </div>
        )}
      </section>
      <section className="card section">
        <h2 className="h3">ถ้าจะทำตามแนวนี้</h2>
        <ol style={{ margin: 0, paddingLeft: 20, fontSize: 14, lineHeight: 1.65 }}>
          <li>ที่ทดสอบคือกระจายซื้อทั้งกลุ่มนำเท่าๆ กัน ไม่ใช่เลือกตัวเดียว</li>
          <li>ดูเดือนละครั้ง ตัวที่หลุดกลุ่มนำถูกเปลี่ยนออก เปลี่ยนเฉลี่ย {mom.turnover}% ต่อเดือน</li>
          <li>ต้องทนช่วงแพ้ได้ ช่วง 1 ปีที่แย่สุดในการทดสอบแพ้ตลาด {Math.abs(mom.market12.worst).toFixed(0)}%</li>
          <li>กองทุนดัชนีที่ใช้แนวนี้ทำข้อ 1 กับ 2 ให้อยู่แล้ว</li>
        </ol>
      </section>
      <section className="card section">
        <div className="section-head"><h2 className="h3">แนวอื่นที่ทดสอบ</h2><span className="tag tag-fact">{years} ปี</span></div>
        <div>
          {d.rows.map((r) => {
            const k = edgeWord(r);
            return (
              <div key={r.key} className="row-dash">
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 700 }}>{NAME[r.key]}</div>
                  <div className="num muted" style={{ fontSize: 12, lineHeight: 1.5 }}>เทียบกลุ่ม {sign(r.vsGroup)} ต่อปี · ครึ่งแรก {sign(r.first)} ครึ่งหลัง {sign(r.second)}</div>
                </div>
                <span className="tag" style={{ background: WORD[k][1], fontWeight: 700 }}>{WORD[k][0]}</span>
              </div>
            );
          })}
        </div>
        <div className="num" style={{ fontSize: 13, lineHeight: 1.6 }}>
          <strong>กองทุนจริงแนวอื่น เทียบตลาดต่อปี</strong><br />
          {d.funds.filter((f) => f.rule !== 'mom').map((f) => `${NAME[f.rule]} (${f.t}) ${sign(f.gap)}`).join(' · ')}
        </div>
        <p className="source" style={{ margin: 0 }}>หุ้นใหญ่สหรัฐฯ {d.stocks} ตัว ตั้งแต่ปี {d.from.slice(0, 4)} ซื้อ 20% บนของแต่ละแนว ปรับทุกเดือน รวมปันผล หักค่าซื้อขาย 0.1% ต่อครั้ง ยังไม่หักภาษี · ใช้เฉพาะข้อมูลที่รู้แล้วในวันนั้น · รายชื่อมาจากบริษัทที่ใหญ่อยู่วันนี้ ผลจึงสวยกว่าจริง เลยเทียบกับกลุ่มเดียวกัน ไม่ใช่เทียบ S&P 500 (ปีละ {sign(d.market)}) · ทดสอบหลายแนวพร้อมกัน แนวที่ดีที่สุดอาจดีเพราะบังเอิญได้</p>
      </section>
    </>
  );
}
