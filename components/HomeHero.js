'use client';
import { useState } from 'react';
import Bull from './Bull';

const CHEERS = ['อดทนคือกุญแจ 🔑', 'เข้าใจก่อน ค่อยซื้อ 📚', 'บูลเฝ้าราคาให้อยู่นะ 👀', 'ไม่รีบ ไม่พลาด 😎'];

// Greeting at the top of the explore screen.
export default function HomeHero({ hello }) {
  const [line, setLine] = useState('วันนี้อยากดูอะไรดี');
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

