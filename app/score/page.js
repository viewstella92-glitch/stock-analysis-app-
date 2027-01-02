import Link from 'next/link';
import BottomNav from '@/components/BottomNav';
import ReplayCard from '@/components/ReplayCard';
import ValueProof from '@/components/ValueProof';
import { db, dbConfigured } from '@/lib/db';
import { getDailyBars } from '@/lib/ohlc';
import { episodes, measure, summarize, HORIZON, MIN_SAMPLE, NAMES } from '@/lib/score';
import { KINDS, outcome } from '@/lib/signals';
import { money, pct, thDate } from '@/lib/format';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const finished = (o) => (o ? (o.lastOpen ? o.bars.slice(0, -1) : o.bars) : null);

async function load() {
  const [snaps, events, signals] = await Promise.all([
    db.select('sa_price_snapshots', 'select=ticker,day,verdict,created_at&order=day.asc&limit=10000'),
    db.select('sa_alert_events', 'select=ticker,message,created_at&kind=eq.verdict&order=created_at.asc&limit=5000'),
    db.select('sa_signals', 'select=*&order=day.desc&limit=500'),
  ]);
  const eps = episodes(snaps, events);
  const scored = eps.filter((e) => NAMES[e.verdict]);
  const tickers = [...new Set(scored.concat(signals).map((e) => e.ticker))];
  const [spy, ...lists] = await Promise.all(['SPY', ...tickers].map((t) => getDailyBars(t)));
  const market = finished(spy);
  if (!market) throw new Error('ดึงราคาตลาด (SPY) ไม่ได้');
  const bars = Object.fromEntries(tickers.map((t, i) => [t, finished(lists[i])]));
  const results = scored.map((e) => measure(e, bars[e.ticker], market)).filter(Boolean).sort((a, b) => b.start.localeCompare(a.start) || a.ticker.localeCompare(b.ticker));
  return { diary: signals.map((x) => outcome(x, bars[x.ticker], market)), results, sum: summarize(results), since: snaps.length ? snaps[0].day : null };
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

// The rules in use now. No score until enough signals are a year old.
function Diary({ list }) {
  const buys = list.filter((x) => x.kind === 'buy'), m6 = buys.filter((x) => x.m6), y1 = buys.filter((x) => x.y1);
  const line = (name, l, ok) => <div className="row-dash"><span style={{ flex: 1, fontSize: 14 }}>{name}</span><strong className="num" style={{ fontSize: 14 }}>{l.length ? `${l.filter(ok).length} จาก ${l.length} ครั้ง` : 'รอผล'}</strong></div>;
  return (
    <section className="card section">
      <div className="section-head"><h2 className="h3">สัญญาณของกติกาปัจจุบัน</h2><span className="tag tag-fact">จดไว้ {list.length} ครั้ง</span></div>
      {y1.length < MIN_SAMPLE && <div className="sticker" style={{ textAlign: 'left', background: 'var(--yellow)', fontSize: 16 }}>ยังสรุปไม่ได้<div style={{ fontSize: 13, fontWeight: 500, marginTop: 4, lineHeight: 1.5 }}>ต้องมีสัญญาณซื้อที่ครบ 1 ปีอย่างน้อย {MIN_SAMPLE} ครั้ง ตอนนี้มี {y1.length}</div></div>}
      <div>
        {line('ซื้อแล้วได้กำไรใน 6 เดือน', m6, (x) => x.m6.move > 0)}
        {line('ซื้อแล้วได้กำไรใน 1 ปี', y1, (x) => x.y1.move > 0)}
        {line('ถึงเป้าแรกภายใน 1 ปี', y1, (x) => x.hit)}
      </div>
      <div>
        {list.slice(0, 20).map((x) => (
          <Link key={x.id} href={`/stock/${x.ticker}`} className="row-dash" style={{ textDecoration: 'none', alignItems: 'flex-start' }}>
            <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontSize: 14, fontWeight: 700 }}>{x.ticker} <span style={{ fontWeight: 500 }}>· {KINDS[x.kind] || x.kind}</span></div><div className="num muted" style={{ fontSize: 13 }}>{thDate(x.day, { year: false })} ที่ {money(Number(x.price))}</div></div>
            <span className="num" style={{ textAlign: 'right', fontSize: 13 }}>{x.held > 0 && x.now ? <><strong>{pct(x.now.move)}</strong><div className="muted">ผ่านไป {x.held} วันทำการ</div></> : <span className="muted">เพิ่งเริ่ม</span>}</span>
          </Link>
        ))}
      </div>
      <p className="source" style={{ margin: 0 }}>จดทุกคืนหลังตลาดปิด สัญญาณเดิมของหุ้นเดิมนับครั้งเดียวใน {90} วัน</p>
    </section>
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

      {data && <Diary list={data.diary} />}

      <details style={{ margin: '20px 0 0' }}>
        <summary style={{ margin: '0 20px', fontSize: 15, fontWeight: 700, cursor: 'pointer', padding: '10px 0' }}>ผลของกติกาเก่า</summary>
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
      </details>
      <p className="source" style={{ margin: '12px 20px 0' }}>ผลในอดีตไม่รับประกันอนาคต · ข้อมูลเพื่อประกอบการตัดสินใจ ไม่ใช่คำแนะนำการลงทุน</p>
      <BottomNav active="explore" />
    </main>
  );
}
