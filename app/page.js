import BottomNav from '@/components/BottomNav';
import WatchlistClient from '@/components/WatchlistClient';
import { listStocks } from '@/lib/stocks';
import { getQuote } from '@/lib/finnhub';
import { zoneStatus } from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function Home() {
  let stocks = [];
  let error = null;
  try {
    stocks = await listStocks();
  } catch (e) {
    error = e.message;
  }
  const quotes = await Promise.all(stocks.map((s) => getQuote(s.ticker)));
  const items = stocks.map((s, i) => {
    const q = quotes[i];
    const a = s.auto || s.analysis || null; // automatic analysis first
    return {
      ticker: s.ticker,
      name: s.name,
      price: q ? q.price : null,
      changePct: q ? q.changePct : null,
      verdict: a ? a.verdict : null,
      verdictLabel: a ? a.verdictLabel : null,
      zone: a && a.zones && a.zones.accumulate ? a.zones.accumulate : null,
      status: q && a ? zoneStatus(q.price, a.zones) : null,
      auto: Boolean(s.auto),
    };
  });
  const inZone = items.filter((i) => i.status === 'in' || (i.auto && i.status === 'below')).length;
  const opp = items.filter((i) => i.verdict === 'opportunity').length;
  const hour = Number(new Date().toLocaleString('en-US', { timeZone: 'Asia/Bangkok', hour: 'numeric', hour12: false }));
  const greet = hour < 12 ? 'สวัสดีตอนเช้า' : hour < 17 ? 'สวัสดีตอนบ่าย' : 'สวัสดีตอนเย็น';

  return (
    <main className="screen">
      <header style={{ padding: '26px 20px 10px' }}>
        <span className="muted" style={{ fontSize: 13 }}>{greet}</span>
        <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800 }}>หุ้นที่ติดตาม</h1>
      </header>

      <section style={{ margin: '4px 16px 0', padding: '14px 16px', borderRadius: 20, background: 'var(--ink)', color: '#fff' }} className="grid-3">
        <div><div style={{ fontSize: 26, fontWeight: 800, color: 'var(--lime)' }}>{inZone}</div><div style={{ fontSize: 12, color: '#d9d4ea' }}>เข้าโซนซื้อ</div></div>
        <div><div style={{ fontSize: 26, fontWeight: 800, color: 'var(--yellow)' }}>{opp}</div><div style={{ fontSize: 12, color: '#d9d4ea' }}>คำตัดสินโอกาส</div></div>
        <div><div style={{ fontSize: 26, fontWeight: 800 }}>{items.length}</div><div style={{ fontSize: 12, color: '#d9d4ea' }}>ติดตามทั้งหมด</div></div>
      </section>

      {error && <p className="warn" style={{ margin: '12px 16px 0' }}>โหลดรายการหุ้นไม่ได้: {error}</p>}
      {!process.env.FINNHUB_API_KEY && (
        <p className="warn" style={{ margin: '12px 16px 0' }}>ยังไม่ได้ใส่ FINNHUB_API_KEY ราคาจะยังไม่ขึ้น</p>
      )}

      <WatchlistClient items={items} canAdd={!stocks.some((s) => s.fallback)} />
      <BottomNav active="stocks" />
    </main>
  );
}
