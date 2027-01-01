'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

export default function CompanyLoader({ ticker, quiet }) {
  const router = useRouter();
  const started = useRef(false);
  const [msg, setMsg] = useState('กำลังอ่านรายงานประจำปีของบริษัท แล้วสรุปเป็นภาษาไทย ครั้งแรกอาจใช้เวลาถึง 1 นาที…');
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    fetch(`/api/stocks/${ticker}/company`, { method: 'POST' })
      .then((r) => r.json())
      .then((d) => (d.ok ? router.refresh() : setMsg(d.error || 'ยังสรุปไม่ได้ ลองใหม่ภายหลัง')))
      .catch(() => setMsg('ยังสรุปไม่ได้ ลองเปิดใหม่ภายหลัง'));
  }, [ticker, router]);
  return quiet ? null : <p className="muted" role="status" style={{ margin: 0, fontSize: 14, lineHeight: 1.55 }}>{msg}</p>;
}
