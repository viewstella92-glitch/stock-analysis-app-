'use client';
import { useEffect, useState } from 'react';
import Bull from './Bull';
import Confetti from './Confetti';

const ZONE_KEY = 'sa_inzone_seen';
const CHEERS = ['ลุยกันต่อ! 💪', 'อดทนคือกุญแจ 🔑', 'ซื้อของดีตอนลดราคา 🛒', 'บูลเฝ้าราคาให้อยู่นะ 👀', 'ไม่รีบ ไม่พลาด 😎'];

// Greeting from the bull + confetti the first time a stock enters its buy zone.
export default function HomeHero({ greeting, inZone }) {
  const [mood, setMood] = useState(greeting.mood);
  const [fire, setFire] = useState(0);
  const [line, setLine] = useState(greeting.line);
  const [jump, setJump] = useState(0);
  const [fresh, setFresh] = useState([]);

  useEffect(() => {
    let before = [];
    try {
      before = JSON.parse(localStorage.getItem(ZONE_KEY) || '[]');
    } catch {}
    const newOnes = inZone.filter((t) => !before.includes(t));
    if (newOnes.length) {
      setFresh(newOnes);
      setMood('party');
      setLine(`เย้! ${newOnes.join(', ')} เพิ่งเข้าโซนซื้อ 🎉`);
      const t = setTimeout(() => setFire(Date.now()), 400);
      try {
        localStorage.setItem(ZONE_KEY, JSON.stringify(inZone));
      } catch {}
      return () => clearTimeout(t);
    }
    try {
      localStorage.setItem(ZONE_KEY, JSON.stringify(inZone));
    } catch {}
  }, [inZone]);

  function poke() {
    setJump((j) => j + 1);
    if (inZone.length) setFire(Date.now());
    else setLine(CHEERS[Math.floor(Math.random() * CHEERS.length)]);
  }

  return (
    <header style={{ padding: '22px 16px 6px', display: 'flex', gap: 14, alignItems: 'center' }}>
      <Bull key={jump} mood={jump ? 'neutral' : mood} className={jump ? 'bull-jump-once' : ''} size={68} onClick={poke} label="น้องบูล แตะเพื่อทักทาย" />
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span className="muted" style={{ fontSize: 13, fontWeight: 600 }}>{greeting.hello}</span>
        <div className="bubble" aria-live="polite">
          {line}
          {fresh.length > 0 && (
            <a href={`/stock/${fresh[0]}`} style={{ display: 'block', fontSize: 12, marginTop: 4, color: 'var(--violet-text)' }}>
              ดู {fresh[0]} →
            </a>
          )}
        </div>
      </div>
      <Confetti fire={fire} />
    </header>
  );
}
