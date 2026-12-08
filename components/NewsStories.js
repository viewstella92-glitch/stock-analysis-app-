'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Bull from './Bull';
import StoryViewer from './StoryViewer';
import { quoteDay } from '@/lib/format';

const SEEN_KEY = 'sa_seen_news';
const MOOD = {
  good: { emoji: '🟢', bull: 'happy', label: 'ข่าวดี', badge: '👍' },
  bad: { emoji: '🔴', bull: 'worried', label: 'ข่าวร้าย', badge: '😰' },
  neutral: { emoji: '⚪', bull: 'neutral', label: 'ข่าวกลางๆ', badge: '🤔' },
};

function loadSeen() {
  try {
    return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) || '[]'));
  } catch {
    return new Set();
  }
}

function ago(iso) {
  const m = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 60) return `${m} นาทีที่แล้ว`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} ชม.ที่แล้ว`;
  return `${Math.round(h / 24)} วันที่แล้ว`;
}

function groupMood(items) {
  const g = items.filter((n) => n.mood === 'good').length;
  const b = items.filter((n) => n.mood === 'bad').length;
  return g > b ? 'good' : b > g ? 'bad' : 'neutral';
}

function NewsSlide({ n, group }) {
  const mood = MOOD[n.mood] || MOOD.neutral;
  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: 16, gap: 12, overflowY: 'auto' }}>
      {n.image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={n.image}
          alt=""
          referrerPolicy="no-referrer"
          onError={(e) => { e.currentTarget.style.display = 'none'; }}
          style={{ width: '100%', height: 170, objectFit: 'cover', borderRadius: 18, border: '2px solid var(--ink)', background: '#fff' }}
        />
      )}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        <span className="tag" style={{ background: 'var(--ink)', color: 'var(--lime)', fontSize: 12 }}>{mood.emoji} {mood.label}</span>
        {group.ticker && group.changePct !== null && group.changePct !== undefined && (
          <span className="tag num" style={{ background: '#fff', border: '1.5px solid var(--ink)', fontSize: 12, color: group.changePct >= 0 ? 'var(--up-text)' : 'var(--down-text)' }}>
            {group.ticker} {group.changePct >= 0 ? '+' : '−'}{Math.abs(group.changePct).toFixed(2)}% {quoteDay(group.quoteTime)}
          </span>
        )}
        {group.broken && (
          <span className="tag" style={{ background: '#ffb3a7', border: '1.5px solid var(--ink)', fontSize: 12 }}>⚠️ หลุดแนวรับ</span>
        )}
        {group.nearZone && (
          <span className="tag" style={{ background: 'var(--yellow)', border: '1.5px solid var(--ink)', fontSize: 12 }}>
            {group.inZone ? (group.downtrend ? '🎯 ที่แนวรับ · ขาลง' : '🎯 อยู่ที่แนวรับ') : `🎯 ใกล้แนวรับ (อีก ${group.zoneDist.toFixed(1)}%)`}
          </span>
        )}
      </div>

      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', marginTop: 4 }}>
        <Bull mood={mood.bull} badge={mood.badge} size={58} />
        <div className="bubble" style={{ flex: 1, fontSize: 17, lineHeight: 1.5 }}>
          {n.th || n.headline}
          {!n.th && <span style={{ display: 'block', marginTop: 6, fontSize: 12, color: 'var(--ink-2)' }}>ยังสรุปเป็นภาษาไทยไม่ได้ (AI ฟรีไม่ว่างชั่วคราว) · นี่คือหัวข่าวต้นฉบับ ลองเปิดใหม่อีกสักครู่</span>}
        </div>
      </div>

      {group.nearZone && n.mood !== 'neutral' && (
        <p className="sticker" style={{ margin: 0, textAlign: 'left', background: '#fff' }}>
          {n.mood === 'bad' ? '⚠️ ข่าวนี้อาจกดราคาให้เข้าใกล้โซนซื้อมากขึ้น' : '💡 ข่าวดีอาจทำให้ราคาขยับหนีโซนซื้อ'}
        </p>
      )}

      <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {n.th && <p style={{ margin: 0, fontSize: 13, color: 'var(--ink-2)', lineHeight: 1.4 }}>“{n.headline}”</p>}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'space-between' }}>
          <span className="source" style={{ color: 'var(--ink-2)' }}>
            {n.source} · {ago(n.time)}{n.ai ? ' · สรุปไทยโดย AI' : ''}
          </span>
          <a href={n.url} target="_blank" rel="noopener noreferrer" className="btn-ghost" style={{ height: 40, background: '#fff', fontSize: 13, flex: 'none' }}>
            อ่านข่าวเต็ม ↗
          </a>
        </div>
        {group.ticker && (
          <Link href={`/stock/${group.ticker}`} className="btn-primary" style={{ height: 46, fontSize: 15 }}>
            ดูบทวิเคราะห์ {group.ticker}
          </Link>
        )}
      </div>
    </div>
  );
}

export default function NewsStories() {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(null);
  const [seen, setSeen] = useState(() => new Set());

  useEffect(() => {
    setSeen(loadSeen());
    let alive = true;
    fetch('/api/news', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((d) => alive && setData(d))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, []);

  const markSeen = useCallback((id) => {
    setSeen((prev) => {
      if (prev.has(id)) return prev;
      const s = new Set(prev);
      s.add(id);
      try {
        localStorage.setItem(SEEN_KEY, JSON.stringify([...s].slice(-400)));
      } catch {}
      return s;
    });
  }, []);

  if (failed) return null;

  if (!data) {
    return (
      <div className="stories" aria-label="กำลังโหลดข่าวสั้น">
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} className="story-dot">
            <span className="story-ring story-skel" />
            <span className="story-skel" style={{ width: 44, height: 10, borderRadius: 6 }} />
          </span>
        ))}
      </div>
    );
  }

  const groups = [
    ...(data.market.length ? [{ id: 'market', ticker: null, title: 'ตลาดวันนี้', items: data.market }] : []),
    ...data.stocks.map((g) => ({ ...g, id: g.ticker, title: g.ticker })),
  ];
  if (!groups.length) return null;
  // Unseen stocks first (market stays first), so new stories are easy to reach.
  const ordered = [groups[0], ...groups.slice(1).sort((a, b) => Number(a.items.every((n) => seen.has(n.id))) - Number(b.items.every((n) => seen.has(n.id))))];

  const viewerGroups = ordered.map((g) => ({
    id: g.id,
    title: g.ticker ? `${g.ticker} · บูลเล่าข่าว` : 'ตลาดวันนี้ · บูลเล่าข่าว',
    subtitle: g.ticker ? g.name : 'ข่าวภาพรวมตลาดหุ้นสหรัฐฯ',
    avatar: <Bull size={38} badge={null} />,
    slides: g.items.map((n) => ({ id: n.id, className: `mood-${n.mood}`, node: <NewsSlide n={n} group={g} /> })),
  }));

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', padding: '16px 16px 0' }}>
        <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>📰 บูลเล่าข่าว</h2>
        <span className="muted" style={{ fontSize: 12 }}>แตะเพื่อดูข่าวสั้น</span>
      </div>
      <div className="stories" role="list">
        {ordered.map((g, i) => {
          const unseen = g.items.some((n) => !seen.has(n.id));
          const mood = groupMood(g.items);
          return (
            <button key={g.id} role="listitem" className="story-dot" onClick={() => setOpen({ start: i, groups: viewerGroups })} aria-label={`ข่าว ${g.title} ${g.items.length} ข่าว${unseen ? ' ยังไม่ได้ดู' : ''}`}>
              <span className={'story-ring' + (unseen ? ' unseen' : '')}>
                <span className="story-face" style={g.ticker ? undefined : { background: '#0f3b2e' }}>
                  {g.ticker ? (
                    g.ticker.slice(0, 4)
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src="/bull.png" alt="" />
                  )}
                </span>
              </span>
              <span className="story-label" style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                <span aria-hidden="true">{MOOD[mood].emoji}</span>
                {g.ticker ? g.ticker : 'ตลาด'}
              </span>
            </button>
          );
        })}
      </div>
      {open && <StoryViewer groups={open.groups} start={open.start} onClose={() => setOpen(null)} onSeen={markSeen} />}
    </>
  );
}
