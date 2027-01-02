import BottomNav from '@/components/BottomNav';
import WatchlistClient from '@/components/WatchlistClient';
import { getHomeItems, saveSnapshots } from '@/lib/home';
import { arrange } from '@/lib/focus';
import { thDate } from '@/lib/format';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// One question: which of my stocks are worth a look? Everything else lives in /explore.
export default async function Home() {
  const { stocks, items, error } = await getHomeItems({ upgrade: 4 });
  await saveSnapshots(items);
  const { list, today } = arrange(items);
  const soon = items.filter((i) => i.nextEarnings).sort((a, b) => a.daysToEarnings - b.daysToEarnings)[0];
  const note = today.length ? `${today[0].ticker}: ${today[0].focus.why}` : `วันนี้ไม่มีอะไรต้องรีบ${soon ? ` · งบถัดไป ${soon.ticker} ${thDate(soon.nextEarnings, { year: false })}` : ''}`;
  return (
    <main className="screen">
      {error && <p className="warn" style={{ margin: '12px 16px 0' }}>โหลดรายการหุ้นไม่ได้: {error}</p>}
      {!process.env.FINNHUB_API_KEY && <p className="warn" style={{ margin: '12px 16px 0' }}>ยังไม่ได้ใส่ FINNHUB_API_KEY ราคาจะยังไม่ขึ้น</p>}
      <WatchlistClient items={list} canAdd={!stocks.some((s) => s.fallback)} note={note} />
      {items.length > 0 && <p className="source" style={{ margin: '16px 20px 0' }}>“น่าสนใจ” คือธุรกิจดีและราคาไม่แพง ไม่ได้แปลว่าราคาจะขึ้น</p>}
      <BottomNav active="stocks" />
    </main>
  );
}
