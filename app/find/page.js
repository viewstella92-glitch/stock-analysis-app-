import BottomNav from '@/components/BottomNav';
import Finds from '@/components/Finds';
import { listStocks } from '@/lib/stocks';

export const metadata = { title: 'หาธุรกิจดี' };
export const dynamic = 'force-dynamic';

export default async function FindPage() {
  const mine = (await listStocks().catch(() => [])).map((s) => s.ticker);
  return (
    <main className="screen">
      <header style={{ padding: '26px 20px 8px' }}>
        <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800 }}>หาธุรกิจดี</h1>
        <span className="muted" style={{ fontSize: 13 }}>คัดจากงบรายปีของบริษัทใหญ่ในสหรัฐ</span>
      </header>
      <Finds mine={mine} />
      <p className="source" style={{ margin: '16px 20px 0' }}>ข้อมูลเพื่อประกอบการตัดสินใจ ไม่ใช่คำแนะนำการลงทุน</p>
      <BottomNav active="explore" />
    </main>
  );
}
