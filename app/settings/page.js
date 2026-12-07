import BottomNav from '@/components/BottomNav';
import PushToggle from '@/components/PushToggle';
import { dbConfigured } from '@/lib/db';
import { checkFinnhub } from '@/lib/health';

export const dynamic = 'force-dynamic';

function Row({ ok, name, what, help }) {
  return (
    <div className="row-dash" style={{ alignItems: 'flex-start' }}>
      <span className="tag" style={{ fontWeight: 700, marginTop: 2, background: ok ? 'var(--lime)' : 'var(--down-bg)', border: '1.5px solid var(--ink)' }}>{ok ? 'พร้อม' : 'ยังไม่ตั้ง'}</span>
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 14, fontWeight: 700 }}>{name}</div>
        <div style={{ fontSize: 13, color: 'var(--ink-2)', lineHeight: 1.45 }}>{what}</div>
        {!ok && help && <div className="source">{help}</div>}
      </div>
    </div>
  );
}

export default async function SettingsPage() {
  const env = process.env;
  const fh = await checkFinnhub();
  return (
    <main className="screen">
      <header style={{ padding: '26px 20px 8px' }}>
        <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800 }}>ตั้งค่า & แหล่งข้อมูล</h1>
        <span className="muted" style={{ fontSize: 13 }}>ตัวเลขทุกตัวในแอพมาจากแหล่งเหล่านี้</span>
      </header>

      <section className="card section">
        <h2 className="h3">แหล่งข้อมูล</h2>
        <div>
          <Row ok={fh.ok} name="Finnhub" what={`ราคาหุ้น, P/E เทียบ, วันประกาศงบ · ${fh.detail}`} help="ตรวจ FINNHUB_API_KEY ใน Vercel" />
          <Row ok={Boolean(env.SEC_USER_AGENT)} name="SEC EDGAR (งบทางการ)" what="รายได้, กำไร, Gross Margin, FCF, เงินสด, EPS — จากงบที่บริษัทยื่นต่อ ก.ล.ต. สหรัฐฯ" help="ใช้ได้แล้ว แต่ควรใส่ SEC_USER_AGENT เป็น ชื่อ + อีเมลของคุณ ตามที่ SEC ขอ" />
          <Row ok={Boolean(env.ALPHAVANTAGE_API_KEY)} name="Alpha Vantage" what="ราคาปิดย้อนหลังสำหรับกราฟ" help="ใส่ ALPHAVANTAGE_API_KEY ใน Vercel" />
          <Row ok={Boolean(env.GEMINI_API_KEY)} name="Google Gemini (ฟรี)" what="เขียนคำอธิบายภาษาไทยจากตัวเลขจริงและข่าวล่าสุด ตัดประโยคที่มีตัวเลขไม่ตรงข้อมูลทิ้งอัตโนมัติ" help="ไม่ใส่ก็ได้ แอพยังวิเคราะห์ด้วยสูตรได้ ถ้าจะใช้ ให้ใส่ GEMINI_API_KEY จาก aistudio.google.com" />
          <Row ok={dbConfigured()} name="Supabase" what="เก็บรายการหุ้น บทวิเคราะห์ และการแจ้งเตือน" help="ใส่ SUPABASE_URL และ SUPABASE_SECRET_KEY ใน Vercel" />
        </div>
      </section>

      <section className="card section">
        <h2 className="h3">ช่องทางแจ้งเตือน</h2>
        <div>
          <Row ok name="ในแอพ" what="ดูได้ที่หน้าแจ้งเตือน › ประวัติการแจ้งเตือน" />
          <Row ok={Boolean(env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY)} name="แจ้งเตือนบนมือถือ / คอม" what="เด้งแจ้งเตือนเหมือนแอพทั่วไป เปิดทีละเครื่อง" help="ใส่ NEXT_PUBLIC_VAPID_PUBLIC_KEY และ VAPID_PRIVATE_KEY ใน Vercel" />
          <Row ok={Boolean(env.CRON_SECRET)} name="ตัวเช็คราคาอัตโนมัติ" what="เช็คราคาทุก 10 นาทีช่วงตลาดสหรัฐฯ เปิด" />
        </div>
        <PushToggle />
      </section>

      <section className="card section">
        <h2 className="h3">หลักความน่าเชื่อถือ</h2>
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, lineHeight: 1.7 }}>
          <li>ตัวเลข (ป้าย “ข้อเท็จจริง”) ดึงจาก API อัตโนมัติ ไม่มีการพิมพ์เอง</li>
          <li>คำตัดสิน โซน และช่วงฟื้นตัวคำนวณใหม่จากสูตรทุกครั้งที่ข้อมูลเปลี่ยน และเช็คซ้ำทุกเช้า ถ้าคำตัดสินเปลี่ยนจะแจ้งเตือน</li>
          <li>P/E คำนวณจาก EPS ในงบ SEC แล้วเทียบกับ Finnhub ถ้าต่างเกิน 7% จะขึ้นเตือน</li>
          <li>คำตัดสิน โซน และช่วงฟื้นตัว (ป้าย “ความเห็น”) บันทึกวันที่และราคาตอนวิเคราะห์</li>
          <li>แอพเตือนเมื่อบทวิเคราะห์อาจล้าสมัย เช่น มีงบใหม่ หรือราคาเปลี่ยนเกิน 15%</li>
        </ul>
      </section>
      <BottomNav active="settings" />
    </main>
  );
}
