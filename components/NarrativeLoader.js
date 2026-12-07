'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

// Asks the server to write the AI explanation once, then refreshes the page to show it.
export default function NarrativeLoader({ ticker }) {
  const router = useRouter();
  const started = useRef(false);
  const [msg, setMsg] = useState('AI กำลังเขียนคำอธิบายจากข้อมูลล่าสุด…');

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    fetch(`/api/stocks/${ticker}/narrative`, { method: 'POST' })
      .then((r) => r.json().catch(() => ({})))
      .then((d) => {
        if (d.ok) router.refresh();
        else setMsg(d.error ? `ยังเขียนคำอธิบายไม่ได้: ${d.error}` : 'ยังเขียนคำอธิบายไม่ได้ ลองใหม่ภายหลัง');
      })
      .catch(() => setMsg('ยังเขียนคำอธิบายไม่ได้ ลองใหม่ภายหลัง'));
  }, [ticker, router]);

  return <p className="source" style={{ margin: 0, fontSize: 12 }}>{msg}</p>;
}
