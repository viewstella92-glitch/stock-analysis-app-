import BottomNav from '@/components/BottomNav';
import AlertsClient from '@/components/AlertsClient';
import { listStocks } from '@/lib/stocks';
import { answer } from '@/lib/answer';
import { getQuote } from '@/lib/finnhub';

export const dynamic = 'force-dynamic';

export default async function AlertsPage({ searchParams }) {
  const stocks = await listStocks().catch(() => []);
  const selected = (searchParams.ticker || (stocks[0] && stocks[0].ticker) || '').toUpperCase();
  const quote = selected ? await getQuote(selected) : null;
  const options = stocks.map((s) => ({
    ticker: s.ticker,
    verdictLabel: (s.auto && s.auto.verdictLabel) || (s.analysis && s.analysis.verdictLabel),
    verdict: (s.auto && s.auto.verdict) || null,
    zones: s.auto && s.auto.zones ? { ...s.auto.zones, accumulate: s.auto.swing && s.auto.swing.buy ? { low: s.auto.swing.low, high: s.auto.swing.high, note: 'แนวรับใหญ่จากกราฟรายสัปดาห์ 5 ปี ปรับเองอัตโนมัติ' } : s.auto.zones.accumulate } : (s.analysis && s.analysis.zones) || {},
    plan: (s.auto && s.auto.plan) || (s.analysis && s.analysis.plan) || null,
    swing: (s.auto && s.auto.swing) || null,
    pass: Boolean(s.auto && answer(s.ticker, s.auto, s.auto.analyzedPrice).pass),
    hasAuto: Boolean(s.auto && s.auto.zones),
  }));

  return (
    <main className="screen">
      <header style={{ padding: '26px 20px 8px', display: 'flex', alignItems: 'center', gap: 12 }}>
        <span style={{ width: 48, height: 48, flex: 'none', borderRadius: 16, background: 'var(--yellow)', border: '2px solid var(--ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', transform: 'rotate(-6deg)', boxShadow: '3px 3px 0 var(--ink)' }}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#1a1433" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M6 8a6 6 0 1112 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10 21h4" /></svg>
        </span>
        <div>
          <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, lineHeight: 1.15 }}>แจ้งเตือนราคา</h1>
          <span className="muted" style={{ fontSize: 13 }}>เตือนเมื่อถึงจุดซื้อ จุดถัว เป้าแรก และเมื่อไปต่อไม่ได้</span>
        </div>
      </header>
      <AlertsClient options={options} initialTicker={selected} price={quote ? quote.price : null} startOpen={Boolean(searchParams.ticker)} />
      <BottomNav active="alerts" />
    </main>
  );
}
