import Link from 'next/link';
import EditAnalysis from '@/components/EditAnalysis';
import { getStock } from '@/lib/stocks';
import { getQuote } from '@/lib/finnhub';

export const dynamic = 'force-dynamic';

export default async function EditPage({ params }) {
  const ticker = params.ticker.toUpperCase();
  const [stock, quote] = await Promise.all([getStock(ticker).catch(() => null), getQuote(ticker)]);
  return (
    <main className="screen" style={{ paddingBottom: 40 }}>
      <header style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '20px 16px 4px' }}>
        <Link href={`/stock/${ticker}`} className="icon-btn" aria-label="กลับ">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
        </Link>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>บทวิเคราะห์ {ticker}</h1>
          <span className="muted" style={{ fontSize: 13 }}>ส่วนที่เป็นความเห็น — ตัวเลขจริงดึงอัตโนมัติ</span>
        </div>
      </header>
      <EditAnalysis ticker={ticker} name={stock ? stock.name : ''} initial={stock ? stock.analysis : null} currentPrice={quote ? quote.price : null} />
    </main>
  );
}
