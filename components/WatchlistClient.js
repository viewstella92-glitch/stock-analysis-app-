'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { GROUPS } from '@/lib/answer';

function fmtPrice(v) {
  return v === null || v === undefined ? '—' : '$' + v.toLocaleString('en-US', { minimumFractionDigits: v >= 1000 ? 0 : 2, maximumFractionDigits: v >= 1000 ? 0 : 2 });
}

const lv = (v) => '$' + v.toLocaleString('en-US', { maximumFractionDigits: v >= 20 ? 0 : 2 });
const gap = (to, from) => { const x = (to / from - 1) * 100; return `${x < 0 ? '−' : '+'}${Math.abs(x).toFixed(0)}%`; };

// Good businesses show the plan (buy, sell, how far); the rest show why not.
function Row({ s }) {
  const { k, stage, plan: p, why } = s.answer;
  const text = { flex: 1, minWidth: 0, fontSize: 14, lineHeight: 1.45 };
  if (k === 'care' || !p || !s.price || (stage === 'none' && !p.sell)) return <><span style={text}>{k === 'care' ? why : 'ยังไม่มีแนวรับให้อ้างอิง'}{s.answer.exit && s.answer.exit.k === 'sell' && <><br /><span style={{ display: 'inline-block', marginTop: 2, background: '#ffb3a7', borderRadius: 20, padding: '2px 10px', fontSize: 12.5, fontWeight: 700 }}>เข้าเงื่อนไขขาย</span></>}</span><span className="num" style={{ fontSize: 14, fontWeight: 600 }}>{fmtPrice(s.price)}</span></>;
  const first = { sell: 'ถึงเป้าแรกแล้ว', add: `ถัวแถว ${lv(p.add || 0)}`, between: `หลุด ${lv(p.buy || 0)} รอถัวแถว ${lv(p.add || 0)}`, buy: `ซื้อแถว ${lv(p.buy || 0)}`, hold: 'เลยจุดซื้อมาแล้ว', wait: `รอแถว ${lv(p.buy || 0)}`, none: 'ยังไม่มีแนวรับ' }[stage];
  const far = stage === 'sell' ? null : stage === 'wait' ? `อีก ${gap(p.buy, s.price)}` : stage === 'between' ? `อีก ${gap(p.add, s.price)}` : p.sell ? gap(p.sell, s.price) : null;
  return (
    <>
      <span className="num" style={text}>{first}{p.sell && <><br />เป้าแรก {lv(p.sell)}</>}{s.answer.dear && k === 'go' ? ' · ราคาแพง' : ''}</span>
      <span className="num" style={{ flex: 'none', textAlign: 'right', fontSize: 14, fontWeight: 600, lineHeight: 1.45 }}>ตอนนี้ {lv(s.price)}{far && <><br /><span style={{ fontWeight: 700, color: ['wait', 'between'].includes(stage) ? 'inherit' : 'var(--up-text)' }}>{far}</span></>}</span>
    </>
  );
}

export default function WatchlistClient({ items, canAdd, note }) {
  const [find, setFind] = useState(items.length === 0);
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
      <header style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, padding: '24px 16px 0' }}>
        <div><h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, lineHeight: 1.25 }}>หุ้นของเรา</h1><p className="muted" style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>{note}</p></div>
        <button type="button" className="icon-btn" style={{ flex: 'none', fontSize: 24, fontWeight: 700 }} aria-expanded={find} aria-label={find ? 'ปิดช่องเพิ่มหุ้น' : 'ค้นหาหรือเพิ่มหุ้น'} onClick={() => { setFind(!find); setQ(''); setMsg(''); }}>{find ? '×' : '+'}</button>
      </header>
      {find && <div style={{ padding: '14px 16px 0', position: 'relative', zIndex: 5 }}>
        <form onSubmit={add} style={{ display: 'flex', gap: 8 }}>
          <label htmlFor="q" className="sr-only">ค้นหาหรือเพิ่มหุ้น</label>
          <input
            id="q"
            autoFocus={items.length > 0}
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
      </div>}
      {adding && <p className="source" style={{ margin: '8px 16px 0', fontSize: 13 }}>กำลังเพิ่ม {adding} และวิเคราะห์ให้อัตโนมัติ (ประมาณ 5–10 วินาที)…</p>}
      {msg && <p className="warn" style={{ margin: '8px 16px 0' }}>{msg}</p>}

      {items.length === 0 && <p className="muted" style={{ textAlign: 'center', padding: 24 }}>พิมพ์ชื่อหุ้นตัวแรกที่อยากติดตามได้เลย</p>}
      {GROUPS.map((g) => {
        const list = items.filter((i) => i.answer.k === g.k);
        return list.length > 0 && (
          <section key={g.k} aria-label={g.name} style={{ padding: '18px 16px 0' }}>
            <h2 style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '0 0 8px', fontSize: 17, fontWeight: 800 }}><span aria-hidden="true" style={{ width: 15, height: 15, borderRadius: 8, border: '2px solid var(--ink)', background: g.color }} />{g.name}{g.sub && <span className="muted" style={{ fontWeight: 400, fontSize: 14 }}>{g.sub}</span>}</h2>
            <div className="card-flat" style={{ borderRadius: 20, overflow: 'hidden' }}>
              {list.map((s, n) => (
                <Link key={s.ticker} href={`/stock/${s.ticker}`} style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 50, padding: '10px 14px', textDecoration: 'none', borderTop: n ? '1px solid #e9e5f5' : 'none' }}>
                  <strong style={{ width: 58, flex: 'none', fontSize: 17 }}>{s.ticker}</strong>
                  <Row s={s} />
                </Link>
              ))}
            </div>
          </section>
        );
      })}
    </>
  );
}
