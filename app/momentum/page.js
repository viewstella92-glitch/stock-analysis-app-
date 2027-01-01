import BottomNav from '@/components/BottomNav';
import { MomentumToday, MomentumProof } from '@/components/Momentum';

export const metadata = { title: 'ตามแรงส่ง' };

export default function MomentumPage() {
  return (
    <main className="screen">
      <header style={{ padding: '26px 20px 8px' }}>
        <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800 }}>ตามแรงส่ง</h1>
        <span className="muted" style={{ fontSize: 13 }}>หุ้นที่ขึ้นนำในรอบปี และแนวนี้เชื่อได้แค่ไหน</span>
      </header>
      <MomentumToday />
      <MomentumProof />
      <p className="source" style={{ margin: '16px 20px 0' }}>ผลในอดีตไม่รับประกันอนาคต · ข้อมูลเพื่อประกอบการตัดสินใจ ไม่ใช่คำแนะนำการลงทุน</p>
      <BottomNav active="stocks" />
    </main>
  );
}
