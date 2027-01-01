'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { quoteDay } from '@/lib/format';
import { tone, toneKey } from '@/lib/tone';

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

function ZoneLine({ s }) {
  const small = { fontSize: 12, fontWeight: 600 };
  if (s.broken || s.freefall) return <span style={{ ...small, color: 'var(--down-text)' }}>หลุดแนวรับ รอตั้งหลักก่อน</span>;
  const fill = gaugeFill(s);
  if (!s.zone || fill === null) return <span className="muted" style={small}>ยังไม่มีโซนซื้อ</span>;
  const label = s.status === 'in' ? (s.trend === 'down' ? 'ที่แนวรับ แต่ขาลง' : 'ที่แนวรับ') : s.zoneDist >= 100 ? `ห่าง ${Math.round(s.zoneDist).toLocaleString('en-US')}%` : `อีก ${s.zoneDist.toFixed(1)}% ถึงโซนซื้อ`;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <div className="gauge" aria-hidden="true" style={{ flex: 1 }}><i style={{ width: `${fill * 100}%` }} /></div>
      <span className="num" style={{ ...small, whiteSpace: 'nowrap' }}>{label}</span>
    </div>
  );
}

const FIRST = 6; // cards shown before "ดูทั้งหมด"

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
  const [all, setAll] = useState(false);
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

  const TESTS = { all: () => true, in: (i) => i.status === 'in', opportunity: (i) => i.verdict === 'opportunity', watch: (i) => i.verdict === 'watch', care: (i) => toneKey(i.verdict) === 'care' };
  const filters = [
    { k: 'all', label: 'ทั้งหมด' },
    { k: 'in', label: 'ที่แนวรับ' },
    { k: 'opportunity', label: 'ผ่านเงื่อนไข' },
    { k: 'watch', label: 'รอดู' },
    { k: 'care', label: 'ระวัง' },
  ].map((f) => ({ ...f, n: items.filter(TESTS[f.k]).length }));
  const shown = items.filter((i) => {
    if (q && !i.ticker.includes(q.toUpperCase()) && !(i.name || '').toUpperCase().includes(q.toUpperCase())) return false;
    return TESTS[filter](i);
  });

  const folded = !all && filter === 'all' && !q && shown.length > FIRST + 1;
  const cards = folded ? shown.slice(0, FIRST) : shown;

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
          <button key={f.k} className={'chip' + (filter === f.k ? ' active' : '')} aria-pressed={filter === f.k} onClick={() => setFilter(f.k)}>
            {f.label} {f.n}
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: '0 16px' }}>
        {shown.length === 0 && <p className="muted" style={{ textAlign: 'center', padding: 24 }}>ยังไม่มีหุ้นในหมวดนี้</p>}
        {cards.map((s) => (
          <Link key={s.ticker} href={`/stock/${s.ticker}`} className="card-flat" style={{ textDecoration: 'none', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
              <strong style={{ fontSize: 17 }}>{s.ticker}</strong>
              <span className="muted" style={{ flex: 1, minWidth: 0, fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.name}</span>
              <span className="num" style={{ fontSize: 17, fontWeight: 700 }}>{fmtPrice(s.price)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <span className={'tag' + (flip[s.ticker] ? ' flip-in' : '')} style={{ fontSize: 12, fontWeight: 700, padding: '3px 10px', background: tone(s.verdict).bg }}>{s.verdictLabel || 'ยังไม่มีบทวิเคราะห์'}</span>
              <span className="num" style={{ fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap', color: s.changePct >= 0 ? 'var(--up-text)' : 'var(--down-text)' }}>{fmtPct(s.changePct, s.quoteTime)}</span>
            </div>
            <ZoneLine s={s} />
          </Link>
        ))}
        {folded && <button type="button" className="btn-ghost" onClick={() => setAll(true)}>ดูทั้งหมด {shown.length} ตัว</button>}
      </div>
    </>
  );
}
