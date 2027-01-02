import Link from 'next/link';
import BottomNav from '@/components/BottomNav';
import ReplayCard from '@/components/ReplayCard';
import ValueProof from '@/components/ValueProof';
import { db, dbConfigured } from '@/lib/db';
import { getDailyBars } from '@/lib/ohlc';
import { episodes, measure, summarize, HORIZON, MIN_SAMPLE, NAMES } from '@/lib/score';
import { money, pct, thDate } from '@/lib/format';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const finished = (o) => (o ? (o.lastOpen ? o.bars.slice(0, -1) : o.bars) : null);

async function load() {
  const [snaps, events] = await Promise.all([
    db.select('sa_price_snapshots', 'select=ticker,day,verdict,created_at&order=day.asc&limit=10000'),
    db.select('sa_alert_events', 'select=ticker,message,created_at&kind=eq.verdict&order=created_at.asc&limit=5000'),
  ]);
  const eps = episodes(snaps, events);
  const scored = eps.filter((e) => NAMES[e.verdict]);
  const tickers = [...new Set(scored.map((e) => e.ticker))];
  const [spy, ...lists] = await Promise.all(['SPY', ...tickers].map((t) => getDailyBars(t)));
  const market = finished(spy);
  if (!market) throw new Error('ดึงราคาตลาด (SPY) ไม่ได้');
  const bars = Object.fromEntries(tickers.map((t, i) => [t, finished(lists[i])]));
  const results = scored.map((e) => measure(e, bars[e.ticker], market)).filter(Boolean).sort((a, b) => b.start.localeCompare(a.start) || a.ticker.localeCompare(b.ticker));
  return { results, sum: summarize(results), since: snaps.length ? snaps[0].day : null };
}

function Row({ r }) {
  const tone = r.held === 0 || r.right === null ? '#edeaf5' : r.right ? 'var(--up-bg)' : 'var(--down-bg)';
  const word = r.held === 0 ? 'เพิ่งเริ่ม' : r.right === null ? 'ไม่ตัดสิน' : r.done ? (r.right ? 'ถูก' : 'ผิด') : r.right ? 'กำลังถูก' : 'กำลังผิด';
  return (
    <Link href={`/stock/${r.ticker}`} className="row-dash" style={{ textDecoration: 'none', alignItems: 'flex-start' }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 700 }}>{r.ticker} <span style={{ fontWeight: 500 }}>· {NAMES[r.verdict]}</span></div>
        <div className="num muted" style={{ fontSize: 12, lineHeight: 1.5 }}>
          {thDate(r.start, { year: false })} {money(r.from)} → {money(r.to)}{r.done ? '' : ` · ผ่านไป ${r.held}/${HORIZON} วันทำการ`}
        </div>
        <div className="num" style={{ fontSize: 12 }}>หุ้น {pct(r.move)} · ตลาด {pct(r.market)}</div>
      </div>
      <span className="tag" style={{ background: tone, fontWeight: 700 }}>{word}</span>
    </Link>
  );
}

export default async function ScorePage() {
  let data = null;
  let error = null;
  if (!dbConfigured()) error = 'ยังไม่ได้เชื่อมฐานข้อมูล';
  else data = await load().catch((e) => { error = e.message; return null; });
  const sum = data && data.sum;
  const shown = data ? data.results.slice(0, 12) : [];
  const rest = data ? data.results.slice(12) : [];

  return (
    <main className="screen">
      <header style={{ padding: '26px 20px 8px' }}>
        <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800 }}>สมุดพกความแม่น</h1>
        <span className="muted" style={{ fontSize: 13 }}>แอพพูดอะไรไว้ แล้วจริงไหม</span>
      </header>
      {error && <p className="warn" style={{ margin: '12px 16px 0' }}>โหลดไม่ได้: {error}</p>}

      {sum && (
        <section className="card section">
          <div className="section-head">
            <h2 className="h3">คำตัดสินจริงของแอพ</h2>
            <span className="tag tag-fact">ตั้งแต่ {thDate(data.since, { year: false })}</span>
          </div>
          {sum.enough ? (
            <div className="sticker" style={{ textAlign: 'left', fontSize: 17 }}>ถูก {sum.right} จาก {sum.judged} ครั้ง ({Math.round((sum.right / sum.judged) * 100)}%)</div>
          ) : (
            <div className="sticker" style={{ textAlign: 'left', background: 'var(--yellow)', fontSize: 16 }}>
              ยังสรุปไม่ได้
              <div style={{ fontSize: 13, fontWeight: 500, marginTop: 4, lineHeight: 1.5 }}>ครบกำหนดแล้ว {sum.judged} ครั้ง ต้องมีอย่างน้อย {MIN_SAMPLE} ครั้งก่อนจึงจะให้คะแนน</div>
            </div>
          )}
          <div>
            {sum.groups.map((g) => (
              <div key={g.verdict} className="row-dash">
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 14, fontWeight: 700 }}>{g.name}</div>
                  <div className="muted" style={{ fontSize: 12 }}>{g.claim === 'up' ? 'ถูก ถ้าหุ้นชนะตลาด' : g.claim === 'down' ? 'ถูก ถ้าหุ้นแพ้ตลาด' : 'แอพบอกให้รอ จึงไม่นับถูกผิด'}</div>
                </div>
                <div className="num" style={{ textAlign: 'right', fontSize: 13 }}>
                  {g.done ? <><strong>{g.claim ? `ถูก ${g.right}/${g.done}` : `ครบ ${g.done}`}</strong><div className="muted" style={{ fontSize: 12 }}>เทียบตลาด {pct(g.avgEdge)}</div></> : <span className="muted">รอผล {g.total}</span>}
                </div>
              </div>
            ))}
          </div>
          <p className="source" style={{ margin: 0 }}>วัดผล {HORIZON} วันทำการ (ราว 1 เดือน) หลังวันที่คำตัดสินเริ่ม เทียบกับตลาดรวม (SPY) ในช่วงเดียวกัน · นับหุ้นที่ลบออกจากรายการแล้วด้วย · “ราคากลางๆ” และ “มูลค่ายังไม่ชัด” ไม่นับ</p>
        </section>
      )}

      <ValueProof />
      <ReplayCard />

      {shown.length > 0 && (
        <section className="card section">
          <h2 className="h3">ทีละครั้ง</h2>
          <div>{shown.map((r) => <Row key={r.ticker + r.start} r={r} />)}</div>
          {rest.length > 0 && (
            <details>
              <summary style={{ fontSize: 13, fontWeight: 600, cursor: 'pointer', padding: '8px 0' }}>ดูอีก {rest.length} ครั้ง</summary>
              {rest.map((r) => <Row key={r.ticker + r.start} r={r} />)}
            </details>
          )}
        </section>
      )}
      <p className="source" style={{ margin: '12px 20px 0' }}>ผลในอดีตไม่รับประกันอนาคต · ข้อมูลเพื่อประกอบการตัดสินใจ ไม่ใช่คำแนะนำการลงทุน</p>
      <BottomNav active="explore" />
    </main>
  );
}
