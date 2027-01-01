'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import RemoveStock from './RemoveStock';

// Rarely used actions live here, so "remove" can't be tapped by accident.
export default function StockMenu({ ticker, canRemove }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return;
    const away = (e) => { if (!box.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <div ref={box} style={{ position: 'relative' }}>
      <button type="button" className="icon-btn" aria-label="เมนูของหุ้นตัวนี้" aria-expanded={open} onClick={() => setOpen(!open)}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2.2" /><circle cx="12" cy="12" r="2.2" /><circle cx="19" cy="12" r="2.2" /></svg>
      </button>
      {open && (
        <div className="card stock-menu">
          <Link href={`/stock/${ticker}/edit`}>เขียนบทวิเคราะห์ของฉัน</Link>
          <Link href={`/alerts?ticker=${ticker}`}>ตั้งแจ้งเตือน</Link>
          {canRemove && <RemoveStock ticker={ticker} />}
        </div>
      )}
    </div>
  );
}
