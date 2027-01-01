'use client';
import Link from 'next/link';
import { useJson } from './Momentum';

const sign = (v, n = 1) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(n)}%`;
const date = (d) => new Date(`${d.slice(0, 10)}T12:00:00Z`).toLocaleDateString('th-TH', { timeZone: 'UTC', day: 'numeric', month: 'short' });
const month = (m) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString('th-TH-u-ca-gregory', { timeZone: 'UTC', month: 'long', year: 'numeric' });
const tint = (v) => ({ color: v >= 0 ? 'var(--up-text)' : 'var(--down-text)' });

function Pick({ p, n, now, fresh }) {
  return (
    <details className="row-dash" style={{ display: 'block' }}>
      <summary style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', listStyle: 'none' }}>
        <span className="num muted" style={{ width: 20, fontSize: 12 }}>{n}</span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <strong style={{ fontSize: 15 }}>{p.t}</strong>{fresh && <span className="tag tag-opinion" style={{ marginLeft: 6 }}>เข้าใหม่</span>}
          <span className="muted" style={{ display: 'block', fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</span>
        </span>
        <span className="num" style={{ fontSize: 13, textAlign: 'right' }}>{now !== undefined ? <strong style={tint(now)}>{sign(now)}</strong> : <span>รอบปี {sign(p.mom, 0)}</span>}</span>
        <span aria-hidden="true">▾</span>
      </summary>
      <div style={{ padding: '10px 0 4px 30px', display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13, lineHeight: 1.5 }}>
        <div className="num">รอบ 12 เดือนก่อนเข้ารายชื่อ {sign(p.mom, 0)}</div>
        {p.good.length > 0 && <div><strong>จุดแข็ง:</strong> {p.good.join(' · ')}</div>}
        {p.bad.length > 0 && <div style={{ background: 'var(--down-bg)', borderRadius: 10, padding: '6px 10px' }}><strong>จุดเสี่ยง:</strong> {p.bad.join(' · ')}</div>}
        {!p.known && <div className="muted">อ่านงบของบริษัทนี้ไม่ได้ จึงยังไม่รู้จุดแข็งจุดเสี่ยงครบ</div>}
        <Link href={`/stock/${p.t}`} style={{ fontWeight: 700 }}>ดูหุ้นตัวนี้ ›</Link>
      </div>
    </details>
  );
}

function Track({ d }) {
  const t = d.track;
  if (!t) return <section className="card section"><h2 className="h3">ผลจริง</h2><p className="muted" style={{ margin: 0, fontSize: 14 }}>ดึงราคามาวัดผลไม่ได้ ลองใหม่ภายหลัง</p></section>;
  return (
    <section id="track" className="card section">
      <div className="section-head"><h2 className="h3">ผลจริง เทียบตลาด</h2><span className="tag tag-fact">จบแล้ว {t.done} เดือน</span></div>
      {!t.total ? (
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>ยังไม่มีผล จะเริ่มนับจากราคาปิดวันทำการแรกหลังประกาศรายชื่อ และไม่ใช้ราคาก่อนหน้านั้น</p>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
          {[['รายชื่อนี้', t.total.ret], ['S&P 500', t.total.market], [`หุ้นทั้ง ${d.total} ตัว`, t.total.group]].map(([k, v]) => <div key={k} style={{ background: 'var(--bg)', borderRadius: 14, padding: 10 }}><div style={{ fontSize: 12 }}>{k}</div><div className="num" style={{ fontSize: 19, fontWeight: 800, ...tint(v) }}>{sign(v)}</div></div>)}
        </div>
      )}
      {t.total && <div className="num muted" style={{ fontSize: 12 }}>{date(t.total.from)} ถึง {date(t.total.to)} รวมปันผล หักค่าซื้อขายของรายชื่อแล้ว</div>}
      <div className="sticker" style={{ textAlign: 'left', fontSize: 15, background: t.enough ? '#edeaf5' : 'var(--yellow)' }}>{t.enough ? `ชนะตลาด ${t.won} จาก ${t.done} เดือน` : `ยังสรุปไม่ได้ ต้องมีอย่างน้อย 12 เดือน ตอนนี้ ${t.done}`}</div>
      {t.total && (
        <div>
          {[...t.months].reverse().filter((m) => m.ret !== undefined).slice(0, 12).map((m) => (
            <div key={m.month} className="row-dash">
              <span style={{ flex: 1, fontSize: 14, fontWeight: 600 }}>{month(m.month)}{m.state === 'running' ? ' (ยังไม่จบ)' : ''}</span>
              <span className="num" style={{ fontSize: 13 }}>{sign(m.ret)} · ตลาด {sign(m.market)}</span>
            </div>
          ))}
        </div>
      )}
      <p className="source" style={{ margin: 0 }}>ถือทุกตัวเท่ากัน เปลี่ยนตามรายชื่อใหม่เดือนละครั้ง · รายชื่อที่ประกาศแล้วแก้หรือลบย้อนหลังไม่ได้</p>
    </section>
  );
}

export function PicksPage() {
  const [d, err] = useJson('/api/picks');
  if (!d) return <section className="card section"><p className="muted" role="status" style={{ margin: 0, fontSize: 14 }}>{err || 'กำลังเปิดรายชื่อ…'}</p></section>;
  const cur = d.track && d.track.months.find((m) => m.month === d.month && m.each);
  const now = cur ? Object.fromEntries(cur.each.map((x) => [x.t, x.ret])) : {};
  return (
    <>
      <section className="card section">
        <div className="section-head"><h2 className="h3">{month(d.month)}</h2><span className="tag tag-fact">🔒 {d.picks.length} ตัว</span></div>
        <div className="warn" style={{ fontSize: 13, lineHeight: 1.55 }}><strong>เป็นรายชื่อน่าศึกษา ไม่ใช่คำสั่งซื้อ</strong><br />แนวนี้ได้ผลตอนกระจายทั้งกลุ่ม หยิบตัวเดียวแทบไม่ต่างจากสุ่ม</div>
        {d.gone && d.gone.length > 0 && <div style={{ fontSize: 13 }}><strong>ออกจากรายชื่อ:</strong> {d.gone.join(', ')}</div>}
        <div>{d.picks.map((p, i) => <Pick key={p.t} p={p} n={i + 1} now={now[p.t]} fresh={d.fresh && d.fresh.includes(p.t)} />)}</div>
        <p className="source" style={{ margin: 0 }}>20% บนของหุ้นใหญ่สหรัฐฯ {d.total} ตัว เรียงตามแรงส่ง 12 เดือน (ไม่นับเดือนล่าสุด) ราคาถึง {date(d.day)} · กดแต่ละตัวเพื่อดูจุดแข็งและจุดเสี่ยง ซึ่งไม่ได้ใช้คัดเลือก</p>
      </section>
      <Track d={d} />
    </>
  );
}
