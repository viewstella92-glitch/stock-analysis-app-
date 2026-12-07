# แอพวิเคราะห์หุ้น

แอพส่วนตัวสำหรับวิเคราะห์หุ้นสหรัฐฯ: ดูคำตัดสิน โซนซื้อ ช่วงที่คาดว่าจะฟื้นตัว และตัวเลขจริงจากงบ พร้อมแจ้งเตือนเมื่อราคาเข้าโซน

## แหล่งข้อมูล

| ข้อมูล | แหล่ง | ป้ายในแอพ |
|---|---|---|
| ราคา, P/E เทียบ, วันประกาศงบ | Finnhub | ข้อเท็จจริง |
| รายได้, กำไร, Gross Margin, FCF, เงินสด, EPS | SEC EDGAR (งบที่บริษัทยื่นจริง) | ข้อเท็จจริง |
| กราฟราคาย้อนหลัง | Alpha Vantage | ข้อเท็จจริง |
| คำตัดสิน, โซน, ช่วงฟื้นตัว, เหตุผล | เขียนเองในแอพ (บันทึกวันที่และราคาตอนวิเคราะห์) | ความเห็น |

P/E คำนวณจาก EPS 4 ไตรมาสในงบ SEC แล้วเทียบกับ Finnhub ถ้าต่างกันเกิน 7% แอพจะขึ้นเตือน

## ตั้งค่าใน Vercel (Settings › Environment Variables)

ดูรายการทั้งหมดใน `.env.example`

1. `FINNHUB_API_KEY` — สมัครฟรีที่ https://finnhub.io/register
2. `ALPHAVANTAGE_API_KEY` — ขอฟรีที่ https://www.alphavantage.co/support/#api-key
3. `SEC_USER_AGENT` — ใส่ `ชื่อ อีเมล` ของคุณ (SEC ขอให้ระบุผู้ติดต่อ)
4. `SUPABASE_URL`, `SUPABASE_SECRET_KEY` — จาก Supabase › Project Settings › API Keys แล้วรัน `supabase/schema.sql` (ตารางขึ้นต้นด้วย `sa_` ใช้ร่วมกับโปรเจกต์อื่นได้)
5. `APP_PASSCODE` — รหัสเข้าแอพ
6. แจ้งเตือนบนมือถือ: `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (สร้างด้วย `npx web-push generate-vapid-keys`)

## เปิดแจ้งเตือนบนมือถือ

- Android (Chrome): เปิดแอพ › ตั้งค่า › กด "เปิดแจ้งเตือน"
- iPhone (iOS 16.4 ขึ้นไป): เปิดใน Safari › ปุ่มแชร์ › "เพิ่มไปยังหน้าจอโฮม" › เปิดแอพจากไอคอน › ตั้งค่า › "เปิดแจ้งเตือน"

แก้ env แล้วต้องกด Redeploy

## ตัวเช็คราคา

`/api/cron/check` เช็คราคาของการแจ้งเตือนทุกตัว และส่งแจ้งเตือนเมื่อราคา **เพิ่งเข้า** โซน (ไม่ส่งซ้ำภายใน 6 ชั่วโมง) ต้องส่ง header `Authorization: Bearer <CRON_SECRET>`

- Vercel Cron (แพ็กฟรี) เรียกได้วันละครั้ง ตั้งไว้ใน `vercel.json`
- ให้เช็คทุก 10 นาที ใช้ pg_cron ใน Supabase หรือบริการ cron ภายนอกเรียก URL นี้

ข้อมูลเพื่อประกอบการตัดสินใจ ไม่ใช่คำแนะนำการลงทุน
