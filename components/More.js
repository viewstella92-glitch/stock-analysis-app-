'use client';
import { useEffect, useState } from 'react';

// Everything beyond the first screen waits behind one button. Links such as #review open it by themselves.
export default function More({ open, children }) {
  const [on, setOn] = useState(Boolean(open));
  useEffect(() => {
    const go = () => { if (window.location.hash.length > 1) setOn(true); };
    go();
    window.addEventListener('hashchange', go);
    return () => window.removeEventListener('hashchange', go);
  }, []);
  return (
    <>
      {!open && <div style={{ padding: '14px 16px 0' }}><button type="button" className="btn-ghost" style={{ width: '100%', height: 50, background: '#fff', fontSize: 15, fontWeight: 700 }} aria-expanded={on} onClick={() => setOn(!on)}>{on ? 'ซ่อนรายละเอียด' : 'ดูรายละเอียด ›'}</button></div>}
      <div hidden={!on}>{children}</div>
    </>
  );
}
