'use client';
import { useCallback, useState } from 'react';
import Bull from './Bull';
import StoryViewer from './StoryViewer';
import Confetti from './Confetti';

const pct = (v) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}%`;

function Slide({ kicker, big, bigColor, children, bull = 'happy', badge }) {
  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', textAlign: 'center', padding: 24, gap: 14 }}>
      <Bull mood={bull} badge={badge} size={92} />
      {kicker && <p style={{ margin: 0, fontSize: 15, fontWeight: 700, opacity: 0.85 }}>{kicker}</p>}
      {big && <p className="num" style={{ margin: 0, fontSize: 52, fontWeight: 800, lineHeight: 1.05, color: bigColor }}>{big}</p>}
      <div style={{ fontSize: 16, lineHeight: 1.55, fontWeight: 500, maxWidth: 340 }}>{children}</div>
    </div>
  );
}

function buildSlides(d) {
  const s = [];
  s.push({
    id: 'intro',
    className: 'mood-ink',
    node: (
      <Slide kicker="สรุปสัปดาห์ของคุณ" big={`${d.count} ตัว`} bigColor="var(--lime)" bull="party">
        หุ้นที่บูลเฝ้าให้สัปดาห์นี้ มาดูกันว่าเกิดอะไรขึ้นบ้าง 👀
      </Slide>
    ),
  });

  if (d.best) {
    s.push({
      id: 'best',
      className: 'mood-good',
      node: (
        <Slide kicker="🚀 พุ่งแรงที่สุด" big={d.best.ticker} bull="happy">
          <span className="num" style={{ fontSize: 30, fontWeight: 800, color: 'var(--up-text)' }}>{pct(d.best.pct)}</span>
          <br />${d.best.from.toFixed(2)} → ${d.best.to.toFixed(2)} ในช่วง {d.days} วัน
        </Slide>
      ),
    });
  } else {
    s.push({
      id: 'collect',
      className: 'mood-neutral',
      node: (
        <Slide kicker="📸 เริ่มจดราคาแล้ว" bull="neutral" badge="📝">
          บูลเริ่มจดราคาปิดของหุ้นทุกตัวให้ทุกวันแล้ว อีกไม่กี่วันจะเห็นว่าตัวไหนพุ่ง ตัวไหนร่วงในรอบสัปดาห์
        </Slide>
      ),
    });
  }

  if (d.worst && d.worst.pct < 0) {
    s.push({
      id: 'worst',
      className: 'mood-bad',
      node: (
        <Slide kicker="📉 ร่วงหนักที่สุด" big={d.worst.ticker} bull="worried">
          <span className="num" style={{ fontSize: 30, fontWeight: 800, color: 'var(--down-text)' }}>{pct(d.worst.pct)}</span>
          <br />ร่วงแบบนี้อาจกลายเป็นโอกาส ถ้าพื้นฐานยังดี
        </Slide>
      ),
    });
  }

  if (d.closest) {
    s.push({
      id: 'closest',
      className: 'mood-good',
      node: (
        <Slide kicker="🎯 ขยับเข้าใกล้โซนซื้อที่สุด" big={d.closest.ticker} bull="happy">
          จากห่างโซน {d.closest.zoneThen.toFixed(1)}% เหลือ{' '}
          <strong>{d.closest.zoneNow === 0 ? 'อยู่ในโซนแล้ว!' : `${d.closest.zoneNow.toFixed(1)}%`}</strong>
        </Slide>
      ),
    });
  }

  if (d.inZone.length) {
    s.push({
      id: 'inzone',
      className: 'mood-good',
      node: (
        <Slide kicker="🎉 อยู่ในโซนซื้อตอนนี้" big={d.inZone.slice(0, 3).join(' ')} bull="party">
          ถึงราคาที่ตั้งใจรอแล้ว ลองเปิดดูบทวิเคราะห์ก่อนตัดสินใจนะ
        </Slide>
      ),
    });
  }

  if (d.verdictChanges.length) {
    s.push({
      id: 'verdicts',
      className: 'mood-neutral',
      node: (
        <Slide kicker="🔄 คำตัดสินที่เปลี่ยนไป" bull="neutral" badge="🧐">
          {d.verdictChanges.slice(0, 4).map((v) => (
            <div key={v.ticker} className="card-flat" style={{ padding: '8px 12px', margin: '6px 0', fontSize: 15 }}>
              <strong>{v.ticker}</strong> {v.from || '—'} → <strong>{v.to || '—'}</strong>
            </div>
          ))}
        </Slide>
      ),
    });
  }

  if (d.earnings.length) {
    s.push({
      id: 'earnings',
      className: 'mood-neutral',
      node: (
        <Slide kicker="📅 งบที่กำลังจะมา" bull="neutral" badge="⏳">
          {d.earnings.slice(0, 4).map((e) => (
            <div key={e.ticker} className="card-flat" style={{ padding: '8px 12px', margin: '6px 0', fontSize: 15, display: 'flex', justifyContent: 'space-between' }}>
              <strong>{e.ticker}</strong>
              <span>{e.days === 0 ? 'วันนี้!' : `อีก ${e.days} วัน`}</span>
            </div>
          ))}
        </Slide>
      ),
    });
  }

  if (d.mood && d.mood.good + d.mood.bad + d.mood.neutral > 0) {
    const total = d.mood.good + d.mood.bad + d.mood.neutral;
    const bar = (n, color, label) => (
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '6px 0', fontSize: 14 }}>
        <span style={{ width: 70, textAlign: 'left' }}>{label}</span>
        <span style={{ flex: 1, height: 14, borderRadius: 999, background: 'rgba(255,255,255,0.6)', border: '1.5px solid var(--ink)', overflow: 'hidden' }}>
          <i style={{ display: 'block', height: '100%', width: `${(n / total) * 100}%`, background: color }} />
        </span>
        <strong className="num" style={{ width: 24 }}>{n}</strong>
      </div>
    );
    const vibe = d.mood.good > d.mood.bad ? 'happy' : d.mood.bad > d.mood.good ? 'worried' : 'neutral';
    s.push({
      id: 'mood',
      className: 'mood-neutral',
      node: (
        <Slide kicker="📰 อารมณ์ข่าวล่าสุด" bull={vibe}>
          <div style={{ width: 300 }}>
            {bar(d.mood.good, 'var(--lime)', '🟢 ดี')}
            {bar(d.mood.bad, '#ff8a7a', '🔴 ร้าย')}
            {bar(d.mood.neutral, '#b9a6ff', '⚪ กลางๆ')}
          </div>
        </Slide>
      ),
    });
  }

  s.push({
    id: 'outro',
    className: 'mood-ink',
    node: (
      <Slide kicker="เจอกันสัปดาห์หน้า!" bull="happy" badge="👋">
        บูลจะเฝ้าราคาและข่าวให้ต่อ
        <p className="source" style={{ color: '#c9c3dd', marginTop: 14 }}>ข้อมูลเพื่อประกอบการตัดสินใจ ไม่ใช่คำแนะนำการลงทุน</p>
      </Slide>
    ),
  });
  return s;
}

export default function RecapCard() {
  const [loading, setLoading] = useState(false);
  const [groups, setGroups] = useState(null);
  const [err, setErr] = useState('');
  const [fire, setFire] = useState(0);
  const onSeen = useCallback((id) => {
    if (id === 'inzone') setFire(Date.now());
  }, []);

  async function open() {
    setLoading(true);
    setErr('');
    try {
      const res = await fetch('/api/recap');
      if (!res.ok) throw new Error();
      const d = await res.json();
      const slides = buildSlides(d);
      setGroups([{ id: 'recap', title: 'สรุปสัปดาห์', subtitle: 'โดยน้องบูล', avatar: <Bull size={38} badge={null} />, slides }]);
    } catch {
      setErr('โหลดสรุปไม่ได้ ลองใหม่อีกครั้ง');
    }
    setLoading(false);
  }

  return (
    <>
      <button className="recap-card" onClick={open} disabled={loading}>
        <span style={{ fontSize: 30 }} aria-hidden="true">🎁</span>
        <span style={{ flex: 1 }}>
          <strong style={{ fontSize: 16, display: 'block' }}>สรุปสัปดาห์ของบูล</strong>
          <span style={{ fontSize: 12, color: 'var(--ink-2)' }}>{loading ? 'กำลังเตรียมสรุป…' : 'พุ่งแรงสุด ร่วงหนักสุด ใกล้โซนสุด'}</span>
        </span>
        <span style={{ fontSize: 20 }} aria-hidden="true">▶</span>
      </button>
      {err && <p className="warn" style={{ margin: '8px 16px 0' }}>{err}</p>}
      {groups && (
        <StoryViewer
          groups={groups}
          duration={5500}
          onClose={() => setGroups(null)}
          onSeen={onSeen}
        />
      )}
      <Confetti fire={fire} />
    </>
  );
}
