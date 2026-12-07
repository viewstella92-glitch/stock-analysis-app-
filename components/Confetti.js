'use client';
import { useEffect, useState } from 'react';

const COLORS = ['#d4ff4f', '#6d4aff', '#ffe066', '#ff8a7a', '#8fc7ff', '#b9a6ff'];

// Bump `fire` (a number) to throw a burst of confetti.
export default function Confetti({ fire }) {
  const [pieces, setPieces] = useState([]);
  useEffect(() => {
    if (!fire) return;
    setPieces(
      Array.from({ length: 80 }, (_, i) => ({
        id: `${fire}-${i}`,
        left: Math.random() * 100,
        x: `${(Math.random() - 0.5) * 220}px`,
        r: `${(Math.random() - 0.5) * 1080}deg`,
        d: `${2.2 + Math.random() * 1.6}s`,
        delay: `${Math.random() * 0.5}s`,
        color: COLORS[i % COLORS.length],
        round: Math.random() < 0.3,
      }))
    );
    const t = setTimeout(() => setPieces([]), 4500);
    return () => clearTimeout(t);
  }, [fire]);
  if (!pieces.length) return null;
  return (
    <div className="confetti" aria-hidden="true">
      {pieces.map((p) => (
        <i
          key={p.id}
          style={{ left: `${p.left}%`, background: p.color, borderRadius: p.round ? '50%' : 2, '--x': p.x, '--r': p.r, '--d': p.d, '--delay': p.delay }}
        />
      ))}
    </div>
  );
}
