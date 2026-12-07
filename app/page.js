import BottomNav from '@/components/BottomNav';
import WatchlistClient from '@/components/WatchlistClient';
import HomeHero from '@/components/HomeHero';
import NewsStories from '@/components/NewsStories';
import RecapCard from '@/components/RecapCard';
import { getHomeItems, saveSnapshots, bullGreeting } from '@/lib/home';
import EarningsStrip from '@/components/EarningsStrip';
import { guessScore, openGuesses } from '@/lib/earnings';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export default async function Home() {
  const { stocks, items, error } = await getHomeItems({ upgrade: 4 });
  const [, score, guesses] = await Promise.all([saveSnapshots(items), guessScore().catch(() => null), openGuesses().catch(() => ({}))]);
  const inZoneList = items.filter((i) => i.status === 'in').map((i) => i.ticker);
  const celebrate = items.filter((i) => i.status === 'in' && i.trend !== 'down').map((i) => i.ticker);
  const opp = items.filter((i) => i.verdict === 'opportunity').length;
  const greeting = bullGreeting(items);

  return (
    <main className="screen">
      <HomeHero greeting={greeting} inZone={celebrate} />

      <NewsStories />

      <section style={{ margin: '12px 16px 0', padding: '14px 16px', borderRadius: 20, background: 'var(--ink)', color: '#fff' }} className="grid-3">
        <div><div style={{ fontSize: 26, fontWeight: 800, color: 'var(--lime)' }}>{inZoneList.length}</div><div style={{ fontSize: 12, color: '#d9d4ea' }}>เข้าโซนซื้อ</div></div>
        <div><div style={{ fontSize: 26, fontWeight: 800, color: 'var(--yellow)' }}>{opp}</div><div style={{ fontSize: 12, color: '#d9d4ea' }}>คำตัดสินโอกาส</div></div>
        <div><div style={{ fontSize: 26, fontWeight: 800 }}>{items.length}</div><div style={{ fontSize: 12, color: '#d9d4ea' }}>ติดตามทั้งหมด</div></div>
      </section>

      <RecapCard />

      <EarningsStrip items={items} guesses={guesses} score={score} />

      {error && <p className="warn" style={{ margin: '12px 16px 0' }}>โหลดรายการหุ้นไม่ได้: {error}</p>}
      {!process.env.FINNHUB_API_KEY && (
        <p className="warn" style={{ margin: '12px 16px 0' }}>ยังไม่ได้ใส่ FINNHUB_API_KEY ราคาจะยังไม่ขึ้น</p>
      )}

      <h2 style={{ margin: '18px 16px 0', fontSize: 17, fontWeight: 800 }}>หุ้นที่ติดตาม</h2>
      <WatchlistClient items={items} canAdd={!stocks.some((s) => s.fallback)} />
      <BottomNav active="stocks" />
    </main>
  );
}
