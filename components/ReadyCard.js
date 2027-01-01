import Link from 'next/link';
import { money } from '@/lib/format';

const Line = ({ k, bg, children }) => <div style={{ display: 'grid', gridTemplateColumns: '58px 1fr', gap: 8, fontSize: 13, lineHeight: 1.5 }}><span><span className="tag" style={{ display: 'inline-block', background: bg, color: 'var(--ink)', fontWeight: 700 }}>{k}</span></span><span className="num">{children}</span></div>;

const BG = { ok: 'var(--lime)', part: 'var(--yellow)', bad: '#ffb3a7', wait: '#fff' };
const MARK = { ok: '✓', part: '~', bad: '!' };
const NAME = { ok: 'ผ่าน', part: 'ผ่านบางส่วน', bad: 'ไม่ผ่าน', wait: 'ยังไม่ถึง' };

// Top of the home screen: passes on business and on price, with the risk and the next checkpoint beside it.
export default function ReadyCard({ data }) {
  const { pass, unsure, feared } = data;
  return (
    <section id="ready" className="card section" style={{ margin: '14px 16px 0', gap: 10 }}>
      <div className="section-head"><h2 className="h3">น่าศึกษาตอนนี้</h2><span className="muted num" style={{ fontSize: 13 }}>{pass.length} ตัว</span></div>
      {pass.length === 0 && <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55 }}>ยังไม่มีตัวที่ผ่านทั้งธุรกิจและราคา ไม่ต้องรีบซื้อก็ได้ หรือ <Link href="/find">หาธุรกิจดีตัวใหม่</Link></p>}
      {pass.map((x) => (
        <Link key={x.t} href={`/stock/${x.t}`} style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '12px 0', borderTop: '1px dashed var(--dash)', textDecoration: 'none' }}>
          <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}><strong style={{ fontSize: 18 }}>{x.t}</strong><span className="num" style={{ fontWeight: 700 }}>{money(x.price)} ›</span></span>
          <Line k="ผ่าน" bg="var(--lime)">{x.why}{x.need && <><br />{x.need}</>}</Line>
          <Line k="เสี่ยง" bg="#ffb3a7">{x.risk.length ? x.risk.map((r) => <span key={r} style={{ display: 'block' }}>{r}</span>) : 'ไม่เจอในตัวเลข แต่ยังต้องอ่านความเสี่ยงของธุรกิจ'}</Line>
          <span style={{ fontSize: 13, fontWeight: 700, marginTop: 4 }}>หลักฐาน {x.steps.filter((s) => s.s === 'ok').length} จาก 3 ขั้น</span>
          {x.steps.map((s, n) => <span key={n} style={{ display: 'grid', gridTemplateColumns: '24px 1fr', gap: 8, fontSize: 13, lineHeight: 1.5 }}><span aria-label={NAME[s.s]} style={{ width: 22, height: 22, borderRadius: 11, border: '2px solid var(--ink)', background: BG[s.s], display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 800 }}>{MARK[s.s] || n + 1}</span><span>{s.text}</span></span>)}
          {x.test && <Line k="ดูอะไร" bg="var(--sky)">{x.test}</Line>}
        </Link>
      ))}
      {feared.length > 0 && <p className="num" style={{ margin: 0, paddingTop: 10, borderTop: '1px dashed var(--dash)', fontSize: 13, lineHeight: 1.6 }}><strong>ตัวเลขผ่าน แต่ที่ตลาดกลัวเริ่มเป็นจริง:</strong> {feared.map((x, i) => <span key={x.t}>{i > 0 && ', '}<Link href={`/stock/${x.t}#fear`}>{x.t}</Link> ({x.head})</span>)}</p>}
      {unsure.length > 0 && <p className="num" style={{ margin: 0, paddingTop: 10, borderTop: '1px dashed var(--dash)', fontSize: 13, lineHeight: 1.6 }}><strong>ธุรกิจดี แต่ราคายังไม่ชัด:</strong> {unsure.map((t, i) => <span key={t}>{i > 0 && ', '}<Link href={`/stock/${t}#implied`}>{t}</Link></span>)}</p>}
      <p className="source" style={{ margin: 0 }}>หลักฐานไม่ใช่โอกาสได้กำไร ทดสอบแล้วว่านับข้อที่ผ่านทำนายผลไม่ได้ดี · ไม่ใช่คำแนะนำให้ซื้อ{pass[0] && <> · <Link href={`/stock/${pass[0].t}#when`}>ซื้อตอนไหนดี</Link></>}</p>
    </section>
  );
}
