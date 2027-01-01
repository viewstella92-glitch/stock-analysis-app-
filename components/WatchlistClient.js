'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { quoteDay } from '@/lib/format';

const COLORS = ['#6d4aff', '#8fc7ff', '#ffe066', '#ff8a7a', '#b9a6ff', '#d4ff4f'];

function fmtPrice(v) {
  return v === null || v === undefined ? '—' : '$' + v.toFixed(2);
}
function fmtPct(v, time) {
  if (v === null || v === undefined) return '';
  return (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(2) + '% ' + quoteDay(time);
}

// How full the "near the buy zone" bar is: 100% inside the zone, empty when 40%+ above it.
function gaugeFill(s) {
  if (s.zoneDist === null || s.zoneDist === undefined) return null;
  if (s.zoneDist === 0) return 1;
  return Math.max(0.05, 1 - s.zoneDist / 40);
}

function ZoneGauge({ s, inZone }) {
  if (s.broken || s.freefall) {
    return (
      <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--down-text)' }}>
        ⚠️ {s.freefall ? 'หลุดแนวรับทุกระดับในรอบ 2 ปี · รอฐานใหม่' : 'หลุดแนวรับ · รอยืนกลับเหนือโซนก่อน'}
      </span>
    );
  }
  if (!s.zone) {
    return s.zoneNote ? <span className="muted" style={{ fontSize: 11 }}>ยังไม่มีโซนซื้อ: {s.zoneNote}</span> : null;
  }
  const fill = gaugeFill(s);
  if (fill === null) return null;
  const label = inZone ? (s.trend === 'down' ? 'อยู่ที่แนวรับ · ขาลง ⚠️' : 'อยู่ในโซนแนวรับ 🎉') : s.zoneDist >= 100 ? `ห่างโซนซื้อ ${Math.round(s.zoneDist).toLocaleString('en-US')}%` : `อีก ${s.zoneDist.toFixed(1)}% ถึงโซนซื้อ`;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }} aria-label={label}>
      <div className={'gauge' + (fill === 1 && s.trend !== 'down' ? ' full' : '')} style={{ flex: 1 }}>
        <i style={{ width: `${fill * 100}%` }} />
      </div>
      <span style={{ fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap', color: fill >= 0.8 ? 'var(--violet-text)' : 'var(--muted)' }}>{label}</span>
    </div>
  );
}

const SEEN_VERDICT = 'sa_verdict_seen';

export default function WatchlistClient({ items, canAdd }) {
  // Flip animation plays once per verdict change on this device.
  const [flip, setFlip] = useState({});
  useEffect(() => {
    let seen = {};
    try {
      seen = JSON.parse(localStorage.getItem(SEEN_VERDICT) || '{}');
    } catch {}
    const f = {};
    for (const i of items) {
      if (i.verdictChange && seen[i.ticker] !== i.verdictChange.at) {
        f[i.ticker] = true;
        seen[i.ticker] = i.verdictChange.at;
      }
    }
    setFlip(f);
    try {
      localStorage.setItem(SEEN_VERDICT, JSON.stringify(seen));
    } catch {}
  }, [items]);

  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const [msg, setMsg] = useState('');
  const [suggest, setSuggest] = useState([]);
  const [searching, setSearching] = useState(false);
  const [open, setOpen] = useState(false);
  const reqId = useRef(0);
  const router = useRouter();

  // Type-ahead suggestions (waits 250 ms after typing stops)
  useEffect(() => {
    const term = q.trim();
    if (!term || !canAdd) {
      setSuggest([]);
      return;
    }
    const id = ++reqId.current;
    setSearching(true);
    const t = setTimeout(async () => {
      const res = await fetch(`/api/search?q=${encodeURIComponent(term)}`).catch(() => null);
      const d = res ? await res.json().catch(() => ({})) : {};
      if (id !== reqId.current) return; // a newer search started
      setSuggest(d.results || []);
      setSearching(false);
    }, 250);
    return () => clearTimeout(t);
  }, [q, canAdd]);

  const filters = [
    { k: 'all', label: 'ทั้งหมด' },
    { k: 'in', label: 'เข้าโซนซื้อ' },
    { k: 'opportunity', label: 'โอกาส' },
    { k: 'watch', label: 'น่าสนใจ' },
    { k: 'trap', label: 'กับดัก' },
  ];
  const shown = items.filter((i) => {
    if (q && !i.ticker.includes(q.toUpperCase()) && !(i.name || '').toUpperCase().includes(q.toUpperCase())) return false;
    if (filter === 'in') return i.status === 'in';
    if (filter === 'opportunity' || filter === 'trap' || filter === 'watch') return i.verdict === filter;
    return true;
  });

  async function add(e, symbol) {
    if (e) e.preventDefault();
    // Enter key: a ticker-looking entry is used as typed; a company name ("apple") takes the top suggestion.
    const typed = q.trim().toUpperCase();
    const looksLikeTicker = /^[A-Z][A-Z.\-]{0,5}$/.test(typed) && !/\s/.test(q.trim());
    const t = (symbol || (looksLikeTicker || !suggest[0] ? typed : suggest[0].symbol)).trim().toUpperCase();
    if (!t) return;
    if (items.some((i) => i.ticker === t)) {
      router.push(`/stock/${t}`);
      return;
    }
    setOpen(false);
    setAdding(t);
    setMsg('');
    const res = await fetch('/api/stocks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ticker: t }) });
    const data = await res.json().catch(() => ({}));
    setAdding(false);
    if (!res.ok) return setMsg(data.error || 'เพิ่มหุ้นไม่สำเร็จ');
    setQ('');
    setSuggest([]);
    router.push(`/stock/${t}`);
  }

  const exact = q && items.some((i) => i.ticker === q.trim().toUpperCase());

  return (
    <>
      <div style={{ padding: '14px 16px 0', position: 'relative', zIndex: 20 }}>
        <form onSubmit={add} style={{ display: 'flex', gap: 8 }}>
          <label htmlFor="q" className="sr-only">ค้นหาหรือเพิ่มหุ้น</label>
          <input
            id="q"
            className="input"
            placeholder="พิมพ์ชื่อหุ้นหรือบริษัท เช่น NVDA, Apple"
            value={q}
            onChange={(e) => { setQ(e.target.value); setOpen(true); setMsg(''); }}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            autoComplete="off"
            role="combobox"
            aria-expanded={open && suggest.length > 0}
            aria-controls="suggest-list"
          />
          {canAdd && q && !exact && (
            <button className="btn-ghost" style={{ height: 48, background: 'var(--violet)', color: '#fff' }} disabled={Boolean(adding)}>
              {adding ? '…' : 'เพิ่ม'}
            </button>
          )}
        </form>
        {open && q.trim() && canAdd && (suggest.length > 0 || searching) && (
          <ul id="suggest-list" role="listbox" className="card" style={{ listStyle: 'none', margin: '8px 0 0', padding: 6, position: 'absolute', left: 16, right: 16, maxHeight: 360, overflowY: 'auto' }}>
            {searching && suggest.length === 0 && <li className="muted" style={{ padding: '10px 12px', fontSize: 14 }}>กำลังค้นหา…</li>}
            {suggest.map((r) => {
              const have = items.some((i) => i.ticker === r.symbol);
              return (
                <li key={r.symbol} role="option" aria-selected="false">
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => add(null, r.symbol)}
                    disabled={Boolean(adding)}
                    style={{ width: '100%', minHeight: 52, display: 'flex', alignItems: 'center', gap: 12, padding: '8px 10px', border: 'none', background: 'transparent', borderRadius: 14, cursor: 'pointer', textAlign: 'left' }}
                  >
                    <span className="logo-tile" style={{ width: 36, height: 36, fontSize: 14 }}>{r.symbol[0]}</span>
                    <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                      <span style={{ fontSize: 15, fontWeight: 700 }}>{r.symbol}</span>
                      <span className="muted" style={{ fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.name}</span>
                    </span>
                    <span className="tag" style={{ fontWeight: 700, background: have ? '#edeaf5' : 'var(--lime)', border: '1.5px solid var(--ink)' }}>
                      {adding === r.symbol ? 'กำลังเพิ่ม…' : have ? 'ดู' : '+ เพิ่ม'}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {adding && <p className="source" style={{ margin: '8px 16px 0', fontSize: 13 }}>กำลังเพิ่ม {adding} และวิเคราะห์ให้อัตโนมัติ (ประมาณ 5–10 วินาที)…</p>}
      {msg && <p className="warn" style={{ margin: '8px 16px 0' }}>{msg}</p>}

      <div style={{ display: 'flex', gap: 8, padding: '12px 16px', overflowX: 'auto' }}>
        {filters.map((f) => (
          <button key={f.k} className={'chip' + (filter === f.k ? ' active' : '')} onClick={() => setFilter(f.k)}>
            {f.label}
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: '0 16px' }}>
        {shown.length === 0 && <p className="muted" style={{ textAlign: 'center', padding: 24 }}>ยังไม่มีหุ้นในหมวดนี้</p>}
        {shown.map((s, idx) => {
          const color = COLORS[idx % COLORS.length];
          const darkText = ['#ffe066', '#d4ff4f', '#8fc7ff'].includes(color);
          const inZone = s.status === 'in';
          return (
            <Link
              key={s.ticker}
              href={`/stock/${s.ticker}`}
              className="card-flat"
              style={{ textDecoration: 'none', padding: '12px 14px', display: 'flex', gap: 12, alignItems: 'center', boxShadow: inZone ? 'var(--shadow)' : 'none' }}
            >
              <span className="logo-tile" style={{ background: color, color: darkText ? 'var(--ink)' : '#fff' }}>{s.ticker[0]}</span>
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <span style={{ fontSize: 16, fontWeight: 700 }}>{s.ticker}</span>
                  <span className="num" style={{ fontSize: 16, fontWeight: 700 }}>{fmtPrice(s.price)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <span className={'tag' + (flip[s.ticker] ? ' flip-in' : '')} style={{ fontWeight: 700, background: s.verdict === 'opportunity' ? 'var(--lime)' : s.broken || s.verdict === 'wait' ? '#ffb3a7' : s.verdict === 'watch' ? 'var(--sky)' : s.verdict === 'trap' ? 'var(--down-bg)' : s.verdict === 'expensive' ? 'var(--yellow)' : '#edeaf5' }}>
                    {s.verdictLabel || 'ยังไม่มีบทวิเคราะห์'}{inZone ? ' · ที่แนวรับ' : s.broken && s.verdict !== 'wait' ? ' · หลุดแนวรับ' : ''}
                  </span>
                  <span className="num" style={{ fontSize: 12, fontWeight: 600, color: s.changePct >= 0 ? 'var(--up-text)' : 'var(--down-text)' }}>{fmtPct(s.changePct, s.quoteTime)}</span>
                </div>
                <span className="num muted" style={{ fontSize: 12 }}>
                  {s.name}{s.zone ? ` · แนวรับ $${s.zone.low}–${s.zone.high}` : ''}
                </span>
                {s.chart && (
                  <span style={{ fontSize: 11, fontWeight: 600, color: s.chart.bias === 'up' ? 'var(--up-text)' : s.chart.bias === 'down' ? 'var(--down-text)' : 'var(--ink-2)' }}>
                    {s.chart.bias === 'up' ? '▲' : s.chart.bias === 'down' ? '▼' : '◆'} {s.chart.label}
                  </span>
                )}
                {s.pending && <span className="muted" style={{ fontSize: 11 }}>อาจเปลี่ยนเป็น “{s.pending}” · รอยืนยันวันที่ 2</span>}
                <ZoneGauge s={s} inZone={inZone} />
                {(s.verdictChange || (s.daysToEarnings !== null && s.daysToEarnings !== undefined && s.daysToEarnings <= 14)) && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {s.verdictChange && (
                      <span className="changed-badge">🔄 เปลี่ยนจาก “{s.verdictChange.from || '—'}”</span>
                    )}
                    {s.daysToEarnings !== null && s.daysToEarnings !== undefined && s.daysToEarnings <= 14 && (
                      <span className="tag" style={{ background: s.daysToEarnings <= 3 ? '#ffb3a7' : 'var(--sky)', border: '1.5px solid var(--ink)', fontWeight: 700 }}>
                        ⏳ {s.daysToEarnings === 0 ? 'ประกาศงบวันนี้' : `อีก ${s.daysToEarnings} วันงบออก`}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </Link>
          );
        })}
      </div>
    </>
  );
}
