import BottomNav from '@/components/BottomNav';
import WatchlistClient from '@/components/WatchlistClient';
import HomeHero, { TodayList } from '@/components/HomeHero';
import NewsStories from '@/components/NewsStories';
import RecapCard from '@/components/RecapCard';
import { getHomeItems, saveSnapshots, greetingTime } from '@/lib/home';
import { arrange } from '@/lib/focus';
import PicksCard from '@/components/PicksCard';
import { latestPicks } from '@/lib/picks';
import EarningsStrip from '@/components/EarningsStrip';
import { guessScore, openGuesses } from '@/lib/earnings';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export default async function Home() {
  const { stocks, items, error } = await getHomeItems({ upgrade: 4 });
  const [picks, , score, guesses] = await Promise.all([latestPicks(), saveSnapshots(items), guessScore().catch(() => null), openGuesses().catch(() => ({}))]);
  const { list, today } = arrange(items);

  return (
    <main className="screen">
      <HomeHero hello={greetingTime()} today={today} count={items.length} />
      {error && <p className="warn" style={{ margin: '12px 16px 0' }}>โหลดรายการหุ้นไม่ได้: {error}</p>}
      {!process.env.FINNHUB_API_KEY && (
        <p className="warn" style={{ margin: '12px 16px 0' }}>ยังไม่ได้ใส่ FINNHUB_API_KEY ราคาจะยังไม่ขึ้น</p>
      )}

      <h2 style={{ margin: '24px 16px 0', fontSize: 18, fontWeight: 800 }}>หุ้นที่ติดตาม</h2>
      <TodayList today={today} />
      <WatchlistClient items={list} canAdd={!stocks.some((s) => s.fallback)} />

      <PicksCard rec={picks} mine={items.map((i) => i.ticker)} />

      <h2 style={{ margin: '28px 16px 0', fontSize: 18, fontWeight: 800 }}>ข่าวและสรุป</h2>
      <NewsStories />
      <RecapCard />
      <EarningsStrip items={items} guesses={guesses} score={score} />
      <BottomNav active="stocks" />
    </main>
  );
}
