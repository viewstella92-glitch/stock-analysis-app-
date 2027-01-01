'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

// Row in the stock menu: asks once, then removes the stock (and its alerts) and goes home.
export default function RemoveStock({ ticker }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function remove() {
    setBusy(true);
    setErr('');
    try {
      const r = await fetch(`/api/stocks/${ticker}`, { method: 'DELETE' });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.ok) throw new Error(d.error || 'ลบไม่สำเร็จ');
      router.push('/');
      router.refresh();
    } catch (e) {
      setErr(e.message);
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} style={{ color: 'var(--down-text)' }}>
        ลบออกจากรายการ
      </button>
      {open && (
        <div role="dialog" aria-modal="true" aria-label="ยืนยันการลบ" onClick={() => !busy && setOpen(false)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(20,16,40,.45)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 50 }}>
          <div onClick={(e) => e.stopPropagation()}
            style={{ background: '#fff', width: '100%', maxWidth: 480, borderRadius: '22px 22px 0 0', border: '2px solid var(--ink)', padding: '20px 20px 28px' }}>
            <div style={{ fontSize: 18, fontWeight: 800 }}>ลบ {ticker} ออกจากรายการติดตาม?</div>
            <p className="muted" style={{ fontSize: 14, margin: '8px 0 16px' }}>
              บทวิเคราะห์ของหุ้นตัวนี้และการแจ้งเตือนที่ตั้งไว้จะถูกลบด้วย ถ้าเปลี่ยนใจ ค้นหาแล้วเพิ่มกลับได้ แอพจะวิเคราะห์ใหม่ให้ แต่บทวิเคราะห์ที่เขียนเองจะไม่กลับมา
            </p>
            {err && <p style={{ color: '#d92d20', fontSize: 14, margin: '0 0 12px' }}>{err}</p>}
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" className="chip" onClick={() => setOpen(false)} disabled={busy} style={{ flex: 1, height: 46, justifyContent: 'center' }}>ยกเลิก</button>
              <button type="button" onClick={remove} disabled={busy}
                style={{ flex: 1, height: 46, borderRadius: 14, border: '2px solid var(--ink)', background: '#f04438', color: '#fff', fontWeight: 700, fontSize: 15 }}>
                {busy ? 'กำลังลบ…' : 'ลบเลย'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
