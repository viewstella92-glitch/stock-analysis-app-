import BottomNav from '@/components/BottomNav';
import WatchlistClient from '@/components/WatchlistClient';
import HomeHero, { TodayList } from '@/components/HomeHero';
import NewsStories from '@/components/NewsStories';
import RecapCard from '@/components/RecapCard';
import { getHomeItems, saveSnapshots, greetingTime } from '@/lib/home';
import { arrange } from '@/lib/focus';
import PicksCard from '@/components/PicksCard';
import ReadyCard from '@/components/ReadyCard';
import { readyList } from '@/lib/ready';
import SpreadCard from '@/components/SpreadCard';
import Link from 'next/link';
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

      <TodayList today={today} />
      {items.length > 0 && <ReadyCard data={readyList(items)} />}

      <h2 style={{ margin: '24px 16px 0', fontSize: 18, fontWeight: 800 }}>หุ้นที่ติดตาม</h2>
      <WatchlistClient items={list} canAdd={!stocks.some((s) => s.fallback)} />

      {items.length > 2 && <SpreadCard />}
      <Link href="/find" className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, margin: '14px 16px 0', padding: 16, textDecoration: 'none' }}>
        <span><strong style={{ fontSize: 18 }}>หาธุรกิจดีตัวใหม่</strong><span className="muted" style={{ display: 'block', fontSize: 13, lineHeight: 1.5 }}>คัดจากงบบริษัทใหญ่ในสหรัฐทั้งหมด</span></span><span aria-hidden="true" style={{ fontSize: 20 }}>›</span>
      </Link>

      <PicksCard rec={picks} mine={items.map((i) => i.ticker)} />

      <h2 style={{ margin: '28px 16px 0', fontSize: 18, fontWeight: 800 }}>ข่าวและสรุป</h2>
      <NewsStories />
      <RecapCard />
      <EarningsStrip items={items} guesses={guesses} score={score} />
      <BottomNav active="stocks" />
    </main>
  );
}
