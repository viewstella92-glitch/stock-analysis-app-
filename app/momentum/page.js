import BottomNav from '@/components/BottomNav';
import { MomentumToday, MomentumProof } from '@/components/Momentum';
import { PicksPage } from '@/components/Picks';

export const metadata = { title: 'รายชื่อน่าศึกษา' };

export default function MomentumPage() {
  return (
    <main className="screen">
      <header style={{ padding: '26px 20px 8px' }}>
        <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800 }}>รายชื่อน่าศึกษา</h1>
        <span className="muted" style={{ fontSize: 13 }}>หุ้นที่ขึ้นนำในรอบปี ออกใหม่เดือนละครั้ง</span>
      </header>
      <PicksPage />
      <MomentumProof />
      <MomentumToday />
      <p className="source" style={{ margin: '16px 20px 0' }}>ผลในอดีตไม่รับประกันอนาคต · ข้อมูลเพื่อประกอบการตัดสินใจ ไม่ใช่คำแนะนำการลงทุน</p>
      <BottomNav active="explore" />
    </main>
  );
}
