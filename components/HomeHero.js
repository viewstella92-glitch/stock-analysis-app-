'use client';
import { useState } from 'react';
import Link from 'next/link';
import Bull from './Bull';
import { tone } from '@/lib/tone';

const CHEERS = ['อดทนคือกุญแจ 🔑', 'เข้าใจก่อน ค่อยซื้อ 📚', 'บูลเฝ้าราคาให้อยู่นะ 👀', 'ไม่รีบ ไม่พลาด 😎'];

// Greeting at the top of the home screen.
export default function HomeHero({ hello, today, count }) {
  const [line, setLine] = useState(today.length ? `หุ้นของเรามี ${today.length} ตัวที่ควรดูวันนี้` : count ? 'วันนี้ไม่มีอะไรด่วน พักได้เลย' : 'เพิ่มหุ้นตัวแรกที่อยากติดตามได้เลย');
  const [jump, setJump] = useState(0);
  function poke() {
    setJump((j) => j + 1);
    setLine(CHEERS[Math.floor(Math.random() * CHEERS.length)]);
  }
  return (
    <header style={{ padding: '20px 16px 0' }}>
      <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
        <Bull key={jump} mood="neutral" className={jump ? 'bull-jump-once' : ''} size={56} onClick={poke} label="น้องบูล แตะเพื่อทักทาย" />
        <div style={{ flex: 1, minWidth: 0 }}>
          <span className="muted" style={{ fontSize: 13, fontWeight: 600 }}>{hello}</span>
          <h1 aria-live="polite" style={{ margin: 0, fontSize: 20, fontWeight: 800, lineHeight: 1.3 }}>{line}</h1>
        </div>
      </div>
    </header>
  );
}

// Which of her stocks deserve a look today, and why.
export function TodayList({ today }) {
  if (!today.length) return null;
  return (
        <section className="card" aria-label="วันนี้ควรดู" style={{ margin: '12px 16px 0', overflow: 'hidden' }}>
          {today.map((i, k) => (
            <Link key={i.ticker} href={`/stock/${i.ticker}`} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px', textDecoration: 'none', borderTop: k ? '1px dashed var(--dash)' : 'none' }}>
              <span aria-hidden="true" style={{ width: 12, height: 40, flex: 'none', borderRadius: 6, border: '2px solid var(--ink)', background: tone(i.verdict).bg }} />
              <span style={{ flex: 1, minWidth: 0 }}>
                <strong style={{ fontSize: 17 }}>{i.ticker}</strong> <span className="muted" style={{ fontSize: 13 }}>{i.verdictLabel}</span>
                <span style={{ display: 'block', fontSize: 14, lineHeight: 1.45 }}>{i.focus.why}</span>
              </span>
              <span aria-hidden="true" style={{ fontSize: 20 }}>›</span>
            </Link>
          ))}
        </section>
  );
}
