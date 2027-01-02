'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import PushToggle from './PushToggle';
import { tone } from '@/lib/tone';

const KIND = { zone: 'ถึงจุดซื้อ', add: 'ถึงจุดถัว', support: 'หลุดแนวรับ', target: 'ถึงเป้าแรก', exit: 'ไปต่อไม่ได้', verdict: 'คำตัดสินเปลี่ยน', pattern: 'รูปแบบกราฟ', business: 'ธุรกิจเปลี่ยน', review: 'งบใหม่ออก', earnings_soon: 'งบใกล้ออก', earnings_result: 'ผลงบ' };

function when(iso) {
  return new Date(iso).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

const SHORT = 4;
const usd = (v) => '$' + Number(v).toLocaleString('en-US', { maximumFractionDigits: v >= 1000 ? 0 : 2 });
function planText(o, a) {
  const p = a.zone_mode === 'auto' && o && o.swing;
  if (!p) return Number(a.zone_high) > 0 ? `$${Number(a.zone_low)}–${Number(a.zone_high)}` : 'ยังไม่มีโซน';
  return [o.pass && p.buy && `ซื้อ ${usd(p.buy)}`, o.pass && p.add && `ถัว ${usd(p.add)}`, p.sell && `เป้าแรก ${usd(p.sell)}`].filter(Boolean).join(' · ') || 'ยังไม่มีแนวรับแนวต้าน';
}

export default function AlertsClient({ options, initialTicker, price, startOpen }) {
  const router = useRouter();
  const [ticker, setTicker] = useState(initialTicker);
  const opt = useMemo(() => options.find((o) => o.ticker === ticker) || { zones: {} }, [options, ticker]);

  const presets = [
    opt.hasAuto && opt.zones.accumulate && { id: 'auto', name: 'โซนแนวรับอัตโนมัติ', hint: opt.zones.accumulate.note || 'ปรับตามกราฟล่าสุดเอง (แนะนำ)', z: opt.zones.accumulate, chip: 'var(--lime)' },
    !opt.hasAuto && opt.zones.accumulate && { id: 'acc', name: 'โซนสะสม', hint: opt.zones.accumulate.note || 'จากบทวิเคราะห์', z: opt.zones.accumulate, chip: 'var(--lime)' },
    opt.zones.bear && { id: 'bear', name: opt.zones.bear && opt.zones.bear.source === 'support' ? 'แนวรับถัดไป' : 'โซน Bear', hint: opt.zones.bear.note || 'ถ้าราคาลงลึก', z: opt.zones.bear, chip: 'var(--down-bg)' },
    { id: 'custom', name: 'กำหนดเอง', hint: 'พิมพ์ราคาเองด้านล่าง', z: null, chip: '#edeaf5' },
  ].filter(Boolean);

  const [preset, setPreset] = useState(presets[0].id);
  const [low, setLow] = useState(presets[0].z ? String(presets[0].z.low) : '');
  const [high, setHigh] = useState(presets[0].z ? String(presets[0].z.high) : '');
  const [useSupport, setUseSupport] = useState(false);
  const [useTarget, setUseTarget] = useState(false);
  const [freq, setFreq] = useState('every');
  const [form, setForm] = useState(Boolean(startOpen));
  const [allEvents, setAllEvents] = useState(false);
  const [allWatch, setAllWatch] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [data, setData] = useState({ alerts: [], events: [], loading: true });

  const support = opt.plan ? opt.plan.stop : opt.zones.bear ? opt.zones.bear.high : null;
  const target = opt.plan ? opt.plan.target : opt.zones.base ? opt.zones.base.low : null;

  async function load() {
    const res = await fetch('/api/alerts', { cache: 'no-store' });
    const d = await res.json().catch(() => ({}));
    setData({ alerts: d.alerts || [], events: d.events || [], error: d.error, loading: false });
  }
  useEffect(() => { load(); }, []);
  useEffect(() => { if (startOpen) document.getElementById('custom')?.scrollIntoView(); }, [startOpen, data.loading]);

  function pickTicker(t) {
    setTicker(t);
    const o = options.find((x) => x.ticker === t);
    const z = o && o.zones.accumulate;
    setPreset(z ? (o.hasAuto ? 'auto' : 'acc') : 'custom');
    setLow(z ? String(z.low) : '');
    setHigh(z ? String(z.high) : '');
    router.replace(`/alerts?ticker=${t}`, { scroll: false });
  }

  function pickPreset(p) {
    setPreset(p.id);
    setLow(p.z ? String(p.z.low) : '');
    setHigh(p.z ? String(p.z.high) : '');
  }

  async function save() {
    setBusy(true);
    setMsg('');
    const p = presets.find((x) => x.id === preset);
    const res = await fetch('/api/alerts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ticker, zone_low: low, zone_high: high, zone_label: p ? p.name : 'โซนซื้อ',
        notify_support: useSupport && support ? support : null,
        notify_target: useTarget && target ? target : null,
        channels: ['app', 'push'], frequency: freq, zone_mode: preset === 'auto' ? 'auto' : 'fixed',
      }),
    });
    const d = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setMsg(d.error || 'บันทึกไม่สำเร็จ');
    setMsg('เปิดการแจ้งเตือนแล้ว ระบบจะเช็คราคาทุก 10 นาทีช่วงตลาดเปิด');
    load();
  }

  async function toggleActive(a) {
    await fetch(`/api/alerts/${a.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ active: !a.active }) });
    load();
  }
  async function remove(a) {
    await fetch(`/api/alerts/${a.id}`, { method: 'DELETE' });
    load();
  }

  // in the zone first, then stocks that have a zone, then the rest
  const weight = (a) => (a.active ? 4 : 0) + (a.state && a.state.inZone ? 2 : 0) + (Number(a.zone_high) > 0 ? 1 : 0);
  const watchList = [...data.alerts].sort((a, b) => weight(b) - weight(a) || a.ticker.localeCompare(b.ticker));
  const watched = data.alerts.some((a) => a.ticker === ticker && a.active && a.zone_mode === 'auto');
  const step = { fontSize: 14, fontWeight: 700 };
  const chLabel = { app: 'ในแอพ', push: 'แจ้งเตือนบนเครื่อง' };

  return (
    <>
      <section className="card section">
        <h2 className="h3">แจ้งเตือนบนเครื่องนี้</h2>
        <PushToggle />
      </section>

      <section style={{ padding: '26px 16px 0', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2 className="h3" style={{ margin: '0 4px' }}>แจ้งเตือนล่าสุด</h2>
        {data.loading && <div className="story-skel" aria-hidden="true" style={{ height: 64, borderRadius: 18 }} />}
        {!data.loading && data.events.length === 0 && <p className="muted" style={{ margin: 0, fontSize: 14 }}>ยังไม่เคยแจ้งเตือน</p>}
        {(allEvents ? data.events : data.events.slice(0, SHORT)).map((e) => (
          <div key={e.id} className="card-flat" style={{ padding: '10px 14px', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <span className="tag" style={{ fontWeight: 700, background: e.kind === 'zone' ? 'var(--sky)' : e.kind === 'support' ? 'var(--down-bg)' : 'var(--sky)' }}>{KIND[e.kind] || e.kind}</span>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 14, lineHeight: 1.45 }}>{e.message}</div>
              <div className="source">{when(e.created_at)} · ส่งทาง {(e.channels || []).map((c) => chLabel[c] || c).join(', ')}</div>
            </div>
          </div>
        ))}
        {!allEvents && data.events.length > SHORT && <button type="button" className="btn-ghost" onClick={() => setAllEvents(true)}>ดูทั้งหมด {data.events.length} รายการ</button>}
      </section>

      <section style={{ padding: '26px 16px 0', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="section-head" style={{ margin: '0 4px' }}>
          <h2 className="h3">{data.loading ? 'กำลังโหลด…' : `กำลังเฝ้า ${new Set(data.alerts.filter((a) => a.active).map((a) => a.ticker)).size} ตัว`}</h2>
          <span className="muted" style={{ fontSize: 12 }}>เช็คทุก 10 นาที ช่วงตลาดเปิด</span>
        </div>
        {data.error && <p className="warn" style={{ margin: 0 }}>{data.error}</p>}
        {!data.loading && data.alerts.length === 0 && <p className="muted" style={{ margin: 0, fontSize: 14 }}>ยังไม่มีการแจ้งเตือน</p>}
        {(allWatch ? watchList : watchList.slice(0, SHORT)).map((a) => {
          const inZone = a.active && a.state && a.state.inZone;
          return (
            <div key={a.id} className="card-flat" style={{ padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 10, background: '#fff', opacity: a.active ? 1 : 0.6 }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 15, fontWeight: 700 }}>{a.ticker} <span className="num" style={{ fontWeight: 500, color: 'var(--ink-2)' }}>{planText(options.find((o) => o.ticker === a.ticker), a)}</span>{a.zone_mode === 'auto' && <span className="tag tag-opinion" style={{ marginLeft: 6 }}>ปรับอัตโนมัติ</span>}</div>
                <div style={{ fontSize: 12, color: 'var(--ink-2)' }}>
                  {!a.active ? 'ปิดอยู่' : inZone ? (a.state.muted ? `อยู่แถวแนวรับ แต่${a.state.muted} จึงไม่เตือนให้ซื้อ` : 'อยู่ที่จุดซื้อแล้ว') : Number(a.zone_high) > 0 ? 'กำลังเฝ้า' : 'รอแนวรับที่ยืนยันแล้ว'}
                  {a.last_price ? ` · ล่าสุด $${Number(a.last_price).toFixed(2)} (${when(a.last_checked_at)})` : ' · ยังไม่ได้เช็ค'}
                </div>
              </div>
              <button className="btn-ghost" style={{ height: 36, fontSize: 12 }} onClick={() => toggleActive(a)}>{a.active ? 'ปิด' : 'เปิด'}</button>
              <button className="btn-ghost" style={{ height: 36, fontSize: 12 }} onClick={() => remove(a)} aria-label={`ลบการแจ้งเตือน ${a.ticker}`}>ลบ</button>
            </div>
          );
        })}
        {!allWatch && watchList.length > SHORT && <button type="button" className="btn-ghost" onClick={() => setAllWatch(true)}>ดูทั้งหมด {watchList.length} ตัว</button>}
      </section>

      <section style={{ padding: '20px 16px 0' }} id="custom">
        <button type="button" className="btn-ghost" style={{ width: '100%', background: '#fff' }} aria-expanded={form} onClick={() => setForm(!form)}>{form ? 'ซ่อนการตั้งเอง' : '+ ตั้งแจ้งเตือนเอง'}</button>
      </section>
      {form && (
      <section className="card section">
        {options.length > 1 && (
          <div style={{ display: 'flex', gap: 8, overflowX: 'auto' }}>
            {options.map((o) => (
              <button key={o.ticker} className={'chip' + (o.ticker === ticker ? ' active' : '')} onClick={() => pickTicker(o.ticker)}>{o.ticker}</button>
            ))}
          </div>
        )}
        <div className="section-head" style={{ alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="logo-tile" style={{ width: 40, height: 40 }}>{ticker ? ticker[0] : '?'}</span>
            <div>
              <div style={{ fontSize: 18, fontWeight: 800, lineHeight: 1.1 }}>{ticker || 'ยังไม่มีหุ้น'}</div>
              {price && ticker === initialTicker && <span className="num muted" style={{ fontSize: 13 }}>ตอนนี้ ${price.toFixed(2)}</span>}
            </div>
          </div>
          {opt.verdictLabel && <span className="tag" style={{ fontWeight: 700, background: tone(opt.verdict).bg }}>{opt.verdictLabel}</span>}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {watched && <p className="source" style={{ margin: 0, fontSize: 13 }}>{ticker} เฝ้าโซนอัตโนมัติให้อยู่แล้ว ตั้งเพิ่มเฉพาะเมื่ออยากใช้ราคาอื่น</p>}
          <span style={step}>1 · เลือกโซน</span>
          {presets.map((p) => (
            <button
              key={p.id}
              onClick={() => pickPreset(p)}
              style={{
                minHeight: 60, width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px',
                borderRadius: 16, textAlign: 'left', cursor: 'pointer', border: '2px solid ' + (preset === p.id ? 'var(--ink)' : 'var(--line)'),
                background: preset === p.id ? 'var(--bg)' : '#fff', boxShadow: preset === p.id ? '3px 3px 0 var(--ink)' : 'none',
              }}
            >
              <span style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                <span style={{ fontSize: 14, fontWeight: 700 }}>{p.name}</span>
                <span className="muted" style={{ fontSize: 12 }}>{p.hint}</span>
              </span>
              <span className="num" style={{ fontSize: 14, fontWeight: 800, padding: '3px 10px', borderRadius: 10, background: p.chip }}>{p.z ? `$${p.z.low}–${p.z.high}` : '?'}</span>
            </button>
          ))}
        </div>

        <div className="grid-2">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <label htmlFor="lo" className="muted" style={{ fontSize: 12 }}>ราคาต่ำสุด ($)</label>
            <input id="lo" className="input num" inputMode="decimal" value={low} onChange={(e) => { setLow(e.target.value); setPreset('custom'); }} style={{ background: 'var(--bg)', fontWeight: 700, fontSize: 18 }} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <label htmlFor="hi" className="muted" style={{ fontSize: 12 }}>ราคาสูงสุด ($)</label>
            <input id="hi" className="input num" inputMode="decimal" value={high} onChange={(e) => { setHigh(e.target.value); setPreset('custom'); }} style={{ background: 'var(--bg)', fontWeight: 700, fontSize: 18 }} />
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={step}>2 · แจ้งเพิ่มเมื่อ</span>
          {support && (
            <label className="row-dash" style={{ justifyContent: 'space-between', minHeight: 46 }}>
              <span style={{ fontSize: 14 }}>หลุดแนวรับ ${support} (เตือนความเสี่ยง)</span>
              <input type="checkbox" checked={useSupport} onChange={() => setUseSupport(!useSupport)} style={{ width: 24, height: 24, accentColor: '#6d4aff' }} />
            </label>
          )}
          {target && (
            <label className="row-dash" style={{ justifyContent: 'space-between', minHeight: 46 }}>
              <span style={{ fontSize: 14 }}>ถึงเป้า ${target} (พิจารณาขาย)</span>
              <input type="checkbox" checked={useTarget} onChange={() => setUseTarget(!useTarget)} style={{ width: 24, height: 24, accentColor: '#6d4aff' }} />
            </label>
          )}
          {!support && !target && <span className="muted" style={{ fontSize: 13 }}>ใส่แผน (ตัดขาดทุน / เป้า) ในบทวิเคราะห์เพื่อเปิดตัวเลือกนี้</span>}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span style={step}>3 · บ่อยแค่ไหน</span>
          <div className="grid-2">
            <button className={'chip' + (freq === 'once' ? ' on' : '')} style={{ justifyContent: 'center' }} onClick={() => setFreq('once')}>ครั้งเดียว</button>
            <button className={'chip' + (freq === 'every' ? ' on' : '')} style={{ justifyContent: 'center' }} onClick={() => setFreq('every')}>ไม่เกินสัปดาห์ละครั้ง</button>
          </div>
        </div>

        {msg && <p className={msg.startsWith('เปิด') ? 'source' : 'warn'} style={{ margin: 0, fontSize: 13 }}>{msg}</p>}
        <button className="btn-primary" onClick={save} disabled={busy || !ticker}>{busy ? 'กำลังบันทึก…' : 'เปิดการแจ้งเตือน'}</button>
      </section>
      )}
    </>
  );
}
