'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

// Full-screen stories, Instagram style.
// groups: [{ id, title, subtitle, avatar: node, slides: [{ id, className, node, duration? }] }]
// Tap right = next, tap left = back, hold = pause, swipe down or ✕ = close.
export default function StoryViewer({ groups, start = 0, onClose, onSeen, duration = 7000 }) {
  const [gi, setGi] = useState(start);
  const [si, setSi] = useState(0);
  const [paused, setPaused] = useState(false);
  const press = useRef(null);
  const group = groups[gi];
  const slide = group && group.slides[si];

  const next = useCallback(() => {
    if (!group) return;
    if (si < group.slides.length - 1) setSi(si + 1);
    else if (gi < groups.length - 1) {
      setGi(gi + 1);
      setSi(0);
    } else onClose();
  }, [gi, si, group, groups.length, onClose]);

  const prev = useCallback(() => {
    if (si > 0) setSi(si - 1);
    else if (gi > 0) {
      setGi(gi - 1);
      setSi(groups[gi - 1].slides.length - 1);
    } else setSi(0);
  }, [gi, si, groups]);

  useEffect(() => {
    if (slide && onSeen) onSeen(slide.id);
  }, [slide, onSeen]);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') next();
      if (e.key === 'ArrowLeft') prev();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [next, prev, onClose]);

  if (!group || !slide) return null;

  function down(e) {
    if (e.target.closest('a,button')) return;
    press.current = { x: e.clientX, y: e.clientY, t: Date.now() };
    setPaused(true);
  }
  function up(e) {
    const p = press.current;
    press.current = null;
    setPaused(false);
    if (!p) return;
    const dy = e.clientY - p.y;
    if (dy > 90) return onClose(); // swipe down
    if (Date.now() - p.t > 350 || Math.abs(e.clientX - p.x) > 30) return; // long press or drag
    const rect = e.currentTarget.getBoundingClientRect();
    if (e.clientX - rect.left < rect.width * 0.3) prev();
    else next();
  }

  return (
    <div className="sv" role="dialog" aria-modal="true" aria-label={group.title}>
      <div className="sv-frame" onPointerDown={down} onPointerUp={up} onPointerCancel={() => { press.current = null; setPaused(false); }}>
        <div className="sv-bars" aria-hidden="true">
          {group.slides.map((s, i) => (
            <span key={s.id} className={'sv-bar' + (i < si ? ' done' : i === si ? ' now' : '')}>
              <i
                key={i === si ? `${gi}-${si}` : undefined}
                style={i === si ? { animationDuration: `${slide.duration || duration}ms`, animationPlayState: paused ? 'paused' : 'running' } : undefined}
                onAnimationEnd={i === si ? next : undefined}
              />
            </span>
          ))}
        </div>
        <div className="sv-head">
          {group.avatar}
          <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
            <strong style={{ fontSize: 15 }}>{group.title}</strong>
            {group.subtitle && <span style={{ fontSize: 12, opacity: 0.75 }}>{group.subtitle}</span>}
          </div>
          <button className="sv-close" onClick={onClose} aria-label="ปิด">✕</button>
        </div>
        <div key={`${gi}-${si}`} className={`sv-body ${slide.className || 'mood-neutral'}`}>
          {slide.node}
        </div>
        <span className="sr-only" aria-live="polite">{`${group.title} ${si + 1} จาก ${group.slides.length}`}</span>
      </div>
    </div>
  );
}
