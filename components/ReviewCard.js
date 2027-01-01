import { thDate, bigMoney } from '@/lib/format';

const ST = { up: ['▲', 'ดีขึ้น', 'var(--up-bg)', 'var(--up-text)'], down: ['▼', 'แย่ลง', 'var(--down-bg)', 'var(--down-text)'], same: ['=', 'เท่าเดิม', '#edeaf5', 'var(--ink)'] };
const BG = { good: 'var(--up-bg)', mid: '#fff6cc', bad: 'var(--down-bg)', none: 'var(--bg)' };

// One page after each report: better, worse, and is the reason to own it still there.
export default function ReviewCard({ data }) {
  if (!data) return <section id="review" className="card section"><h2 className="h3">งบล่าสุดบอกอะไร</h2><p className="muted" style={{ margin: 0, fontSize: 14 }}>ยังไม่มีงบไตรมาสล่าสุดพอให้เทียบกับปีก่อน</p></section>;
  return (
    <section id="review" className="card section" style={{ gap: 10 }}>
      <div className="section-head"><h2 className="h3">งบล่าสุดบอกอะไร</h2><span className="tag tag-fact">ไตรมาสถึง {thDate(data.period)}</span></div>
      {data.newer && <p className="warn" style={{ margin: 0, fontSize: 13, lineHeight: 1.5 }}>บริษัทประกาศงบรอบใหม่แล้วเมื่อ {thDate(data.newer)} แต่ตัวเลขละเอียดยังไม่เข้าระบบ SEC ด้านล่างจึงเป็นงบรอบก่อน</p>}
      <div style={{ background: BG[data.tone], borderRadius: 14, padding: '10px 12px', fontSize: 15, fontWeight: 700, lineHeight: 1.45 }}>{data.verdict}</div>
      <div>
        {data.rows.map((r) => { const [m, w, bg, c] = ST[r.st]; return (
          <div key={r.key} className="row-dash" style={{ alignItems: 'flex-start' }}>
            <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontSize: 15, fontWeight: 700 }}>{r.title}</div><div className="num" style={{ fontSize: 13, lineHeight: 1.5, color: 'var(--ink-2)' }}>{r.text}</div></div>
            <span className="tag" style={{ flex: 'none', fontSize: 12, fontWeight: 700, padding: '3px 10px', background: bg, color: c }}>{m} {w}</span>
          </div>
        ); })}
      </div>
      {data.oneOff > 0 && <p className="warn" style={{ margin: 0, fontSize: 13, lineHeight: 1.5 }}>กำไร 4 ไตรมาสล่าสุดมีรายการพิเศษราว {bigMoney(data.oneOff)} ที่ไม่ได้มาจากธุรกิจปกติ แอพตัดออกตอนคิด P/E แล้ว แต่เงินสดที่เหลืออาจยังรวมอยู่</p>}
      {data.watch.length > 0 && <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55 }}><strong>งบรอบหน้าให้ดู:</strong> {data.watch.join(' · ')}</p>}
      <p className="source" style={{ margin: 0 }}>ที่มา: {data.source} · เทียบกับช่วงเดียวกันของปีก่อน ไตรมาสเดียวอาจแกว่งได้ ดูหลายไตรมาสติดกันจะชัดกว่า</p>
    </section>
  );
}
