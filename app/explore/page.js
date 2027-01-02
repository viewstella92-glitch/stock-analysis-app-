import Link from 'next/link';
import BottomNav from '@/components/BottomNav';
import HomeHero from '@/components/HomeHero';
import NewsStories from '@/components/NewsStories';
import RecapCard from '@/components/RecapCard';
import PicksCard from '@/components/PicksCard';
import SpreadCard from '@/components/SpreadCard';
import EarningsStrip from '@/components/EarningsStrip';
import { getHomeItems, greetingTime } from '@/lib/home';
import { latestPicks } from '@/lib/picks';
import { guessScore, openGuesses } from '@/lib/earnings';

export const metadata = { title: 'สำรวจ' };
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const Go = ({ href, title, text }) => (
  <Link href={href} className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, margin: '14px 16px 0', padding: 16, textDecoration: 'none' }}>
    <span><strong style={{ fontSize: 18 }}>{title}</strong><span className="muted" style={{ display: 'block', fontSize: 13, lineHeight: 1.5 }}>{text}</span></span><span aria-hidden="true" style={{ fontSize: 20 }}>›</span>
  </Link>
);

// Everything that is nice to browse but not needed every day.
export default async function Explore() {
  const [{ items }, picks, score, guesses] = await Promise.all([getHomeItems(), latestPicks().catch(() => null), guessScore().catch(() => null), openGuesses().catch(() => ({}))]);
  return (
    <main className="screen">
      <HomeHero hello={greetingTime()} />
      <NewsStories />
      <RecapCard />
      <EarningsStrip items={items} guesses={guesses} score={score} />
      <Go href="/find" title="หาธุรกิจดีตัวใหม่" text="คัดจากงบบริษัทใหญ่ในสหรัฐ" />
      <PicksCard rec={picks} mine={items.map((i) => i.ticker)} />
      {items.length > 2 && <SpreadCard />}
      <Go href="/score" title="สมุดพกความแม่น" text="ที่แอพเคยบอกไว้ ถูกหรือผิด" />
      <BottomNav active="explore" />
    </main>
  );
}
