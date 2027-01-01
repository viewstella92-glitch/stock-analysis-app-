'use client';
import { useState } from 'react';
import { useLong } from './LongChart';
import { thDate } from '@/lib/format';
import { PAST } from '@/lib/hold';

const BG = { good: 'var(--up-bg)', warn: 'var(--yellow)', bad: '#ffb3a7', none: '#edeaf5' };
const MARK = { ok: ['✓', 'var(--lime)', 'ไม่เจอ'], warn: ['!', 'var(--yellow)', 'เริ่มเห็น'], bad: ['!', '#ffb3a7', 'เจอแล้ว'], none: ['?', '#fff', 'ไม่รู้'] };
const h = { margin: 0, fontSize: 16, fontWeight: 800 };
const pc = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(0)}%`;

// Buy a good business, hold for years. What to watch is the business, so there is no stop price here.
export default function HoldCard({ ticker, answer, signs, zone, price }) {
  const [d, err] = useLong(ticker);
  const [share, setShare] = useState(10);
  const j = d && d.journey;
  const away = zone && price ? (1 - zone.high / price) * 100 : null;
  return (
    <section id="hold" className="card section" style={{ gap: 16 }}>
      <div className="section-head"><h2 className="h3">แผนถือยาว</h2>{signs.period && <span className="tag tag-fact">งบถึง {thDate(signs.period)}</span>}</div>
      <div className="sticker" style={{ textAlign: 'left', fontSize: 17, background: BG[answer.k] }}>{answer.label}<div style={{ fontSize: 13, fontWeight: 500, marginTop: 3 }}>{answer.text}</div></div>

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
          {zone && <li>ถ้าอยากมีจุดทยอย แนวรับใกล้สุดคือ ${zone.low}–{zone.high}{away > 0.2 ? ` ต่ำกว่านี้อีก ${away.toFixed(1)}%` : ' ราคาอยู่แถวนี้แล้ว'}</li>}
        </ul>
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

      <p className="source" style={{ margin: 0 }}>“เข้าเกณฑ์” แปลว่างบผ่านข้อที่แอพเช็คได้ ไม่ได้แปลว่าจะชนะตลาด · สถิติถือ 5 ปีมาจาก {PAST.n.toLocaleString('en-US')} ครั้ง ปี 2006–2026 จากบริษัทที่ยังใหญ่อยู่วันนี้ ของจริงน่าจะแย่กว่านี้ เพราะไม่ได้นับบริษัทที่ล้มไปแล้ว</p>
    </section>
  );
}
