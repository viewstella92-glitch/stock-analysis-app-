'use client';
import { useState } from 'react';
import { useLong } from './LongChart';
import { thDate } from '@/lib/format';
import { PAST } from '@/lib/hold';
import { WHEN, ANY, REBOUND, whenOf, dropNow } from '@/lib/ready';

const MARK = { ok: ['✓', 'var(--lime)', 'ไม่เจอ'], warn: ['!', 'var(--yellow)', 'เริ่มเห็น'], bad: ['!', '#ffb3a7', 'เจอแล้ว'], none: ['?', '#fff', 'ไม่รู้'] };
const h = { margin: 0, fontSize: 16, fontWeight: 800 };
const row = { display: 'grid', gridTemplateColumns: '1fr 74px 62px', gap: 6, padding: '7px 8px', borderRadius: 8, borderBottom: '1px dashed var(--dash)' };
const pc = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(0)}%`;

// Buy a good business, hold for years. What to watch is the business, so there is no stop price here.
export default function HoldCard({ ticker, signs, top, price }) {
  const [d, err] = useLong(ticker);
  const [share, setShare] = useState(10);
  const j = d && d.journey;
  const drop = dropNow(top, price);
  const at = drop === null ? null : whenOf(drop);
  return (
    <section id="hold" className="card section" style={{ gap: 16 }}>
      <div className="section-head"><h2 className="h3">แผนถือยาว</h2>{signs.period && <span className="tag tag-fact">งบถึง {thDate(signs.period)}{signs.source ? ` · ${signs.source}` : ''}</span>}</div>
      <div>
        <h3 style={h}>เหตุผลที่ควรคิดขาย</h3>
        <p className="muted" style={{ margin: '2px 0 4px', fontSize: 13, lineHeight: 1.5 }}>ดูจากธุรกิจ ไม่ใช่ราคาที่ลง เช็คใหม่ทุกครั้งที่งบออก</p>
        {signs.signs.map((s) => { const [m, bg, w] = MARK[s.state]; return (
          <div key={s.key} className="row-dash" style={{ alignItems: 'flex-start' }}>
            <span aria-hidden="true" style={{ width: 26, height: 26, flex: 'none', borderRadius: 13, border: '2px solid var(--ink)', background: bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 800 }}>{m}</span>
            <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontSize: 14, fontWeight: 700 }}>{s.title}</div><div className="num" style={{ fontSize: 12, lineHeight: 1.45, color: 'var(--ink-2)' }}>{s.text}</div></div>
            <span className="tag" style={{ background: bg, fontWeight: 700 }}>{w}</span>
          </div>
        ); })}
      </div>

      <div>
        <h3 style={h}>ซื้อยังไง</h3>
        <ul className="num" style={{ margin: '4px 0 0', paddingLeft: 18, fontSize: 14, lineHeight: 1.6 }}>
          <li><strong>ซื้อเลยหรือแบ่ง 3 เดือน ต่างกันนิดเดียว</strong> แบ่งซื้อได้น้อยลงราว {PAST.splitCost}% แต่ใจสบายกว่าถ้าราคาลงต่อ</li>
          <li><strong>รอให้ลง 10% ก่อน ไม่ได้ช่วย</strong> มีแค่ {PAST.dipCame}% ที่ลงถึงใน 1 ปี และผลดีกว่าแค่ {PAST.dipBetter}% ของครั้ง</li>
        </ul>
      </div>

      <div id="when">
        <h3 style={h}>ซื้อตอนไหน</h3>
        <p className="num" style={{ margin: '4px 0 8px', fontSize: 14, lineHeight: 1.55 }}>{at ? <>ตอนนี้ {ticker} ต่ำกว่ายอดในรอบ 2 ปี <strong>{drop.toFixed(0)}%</strong> </> : null}นี่คือผลของหุ้นธุรกิจดีเมื่อซื้อแล้วถือ 3 ปี</p>
        <div role="table" className="num" style={{ fontSize: 13 }}>
          <div role="row" className="muted" style={{ ...row, fontSize: 12 }}><span role="columnheader">ราคาตอนซื้อ</span><span role="columnheader">ผลกลางๆ</span><span role="columnheader">ขาดทุน</span></div>
          {[...WHEN, { name: 'ร่วงเกิน 20% แล้วเด้งกลับ', ...REBOUND }, { name: 'เดือนไหนก็ได้', ...ANY }].map((w) => <div role="row" key={w.name} style={{ ...row, background: w === at ? 'var(--yellow)' : 'transparent', fontWeight: w === at ? 700 : 400 }}><span role="cell">{w.name}{w === at ? ' (ตอนนี้)' : ''}</span><span role="cell">+{w.med}%</span><span role="cell">{w.lost}%</span></div>)}
        </div>
        <p style={{ margin: '8px 0 0', fontSize: 14, lineHeight: 1.55 }}><strong>ไม่มีจังหวะไหนในกราฟที่ชนะชัดเจน</strong> และการรอให้เด้งก่อนไม่ได้ช่วย ให้ดูธุรกิจกับราคาเทียบกำไรก่อน</p>
      </div>

      <div>
        <h3 style={h}>ต้องทนอะไรบ้าง</h3>
        {j ? (
          <div className="num" style={{ fontSize: 14, lineHeight: 1.6, marginTop: 4 }}>
            {j.years >= 9.5 ? '10 ปีที่ผ่านมา' : `${j.years} ปีที่มีข้อมูล`} {j.yearly !== null && <>{ticker} ได้เฉลี่ยปีละ <strong>{pc(j.yearly)}</strong> แต่</>}เคยร่วงถึง <strong style={{ color: 'var(--down-text)' }}>{pc(j.drop)}</strong> ({thDate(j.from)} ถึง {thDate(j.to)}) {j.back ? `ใช้ ${j.months} เดือนกว่าจะกลับมาเท่าเดิม` : 'และตอนนี้ยังไม่กลับไปเท่าเดิม'}
          </div>
        ) : <p className="muted" role="status" style={{ margin: '4px 0 0', fontSize: 13 }}>{err || (d ? 'ประวัติราคาไม่ถึง 1 ปี' : 'กำลังดูราคาย้อนหลัง 10 ปี…')}</p>}
        <p style={{ margin: '6px 0 0', fontSize: 13, lineHeight: 1.6 }}>หุ้นใหญ่ {PAST.stocks} ตัวที่ถือ 5 ปี มี {PAST.under30}% ที่เคยติดลบเกิน 30% ระหว่างทาง ในกลุ่มนั้น {PAST.back}% กลับมากำไรตอนครบ 5 ปี ที่เหลือยังขาดทุน</p>
      </div>

      {j && (
        <div>
          <h3 style={h}>ใส่เงินแค่ไหนถึงทนไหว</h3>
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6, margin: '6px 0' }}>
            <span style={{ fontSize: 13 }}>ถ้าหุ้นนี้เป็น</span>
            {[5, 10, 20, 30].map((v) => <button key={v} type="button" className={'chip' + (share === v ? ' active' : '')} aria-pressed={share === v} onClick={() => setShare(v)} style={{ padding: '0 11px' }}>{v}%</button>)}
            <span style={{ fontSize: 13 }}>ของเงินลงทุน</span>
          </div>
          <div className="num" style={{ fontSize: 14, lineHeight: 1.55 }}>แล้วร่วงเท่าที่เคย เงินลงทุนทั้งหมดจะหายไปราว <strong style={{ fontSize: 19 }}>{Math.abs((j.drop * share) / 100).toFixed(1)}%</strong></div>
        </div>
      )}

      <p className="source" style={{ margin: 0 }}>“เข้าเกณฑ์” แปลว่างบผ่านข้อที่แอพเช็คได้ ไม่ได้แปลว่าจะชนะตลาด · สถิติถือ 5 ปีมาจาก {PAST.n.toLocaleString('en-US')} ครั้ง ปี 2006–2026 จากบริษัทที่ยังใหญ่อยู่วันนี้ ของจริงน่าจะแย่กว่านี้ เพราะไม่ได้นับบริษัทที่ล้มไปแล้ว · ตารางซื้อตอนไหนมาจาก 349 บริษัทที่ผ่านเกณฑ์ ปี 2013–2026 “เด้งกลับ” คือกลับขึ้นเหนือค่าเฉลี่ย 10 เดือน</p>
    </section>
  );
}
