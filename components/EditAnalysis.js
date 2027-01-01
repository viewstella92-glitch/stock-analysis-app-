'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

const VERDICTS = [
  { k: 'opportunity', label: 'ผ่านเงื่อนไข น่าศึกษาต่อ' },
  { k: 'neutral', label: 'รอดูก่อน' },
  { k: 'trap', label: 'กับดัก' },
];
const ZONES = [
  ['accumulate', 'โซนสะสม (ซื้อ)'],
  ['bear', 'Bear'],
  ['base', 'Base'],
  ['bull', 'Bull'],
];

function blank() {
  return {
    verdict: 'neutral', verdictLabel: 'รอดูก่อน', verdictSub: '', confidence: '', summary: '',
    zones: { accumulate: {}, bear: {}, base: {}, bull: {} }, plan: {},
    recovery: { from: '', to: '', why: '', conditions: [] }, reasons: [], peers: [], sources: [],
  };
}

const num = (v) => (v === '' || v === undefined || v === null ? undefined : Number(v));

export default function EditAnalysis({ ticker, name, initial, currentPrice }) {
  const router = useRouter();
  const [a, setA] = useState(() => {
    const b = blank();
    const x = initial || {};
    return { ...b, ...x, zones: { ...b.zones, ...(x.zones || {}) }, plan: x.plan || {}, recovery: { ...b.recovery, ...(x.recovery || {}) } };
  });
  const [stockName, setStockName] = useState(name || '');
  const [reasonsText, setReasonsText] = useState(() => (a.reasons || []).map((r) => (r.type === 'up' ? '+ ' : '- ') + r.text).join('\n'));
  const [peersText, setPeersText] = useState(() => (a.peers || []).map((p) => `${p.ticker}: ${p.note || ''}`).join('\n'));
  const [sourcesText, setSourcesText] = useState(() => (a.sources || []).map((s) => (s.url ? `${s.name} | ${s.url}` : s.name)).join('\n'));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const set = (patch) => setA((p) => ({ ...p, ...patch }));
  const setZone = (k, f, v) => setA((p) => ({ ...p, zones: { ...p.zones, [k]: { ...p.zones[k], [f]: v } } }));
  const setRec = (patch) => setA((p) => ({ ...p, recovery: { ...p.recovery, ...patch } }));
  const setCond = (i, patch) => setRec({ conditions: a.recovery.conditions.map((c, j) => (j === i ? { ...c, ...patch } : c)) });

  async function save() {
    setBusy(true);
    setMsg('');
    const zones = {};
    for (const [k] of ZONES) {
      const z = a.zones[k] || {};
      if (z.low !== undefined && z.low !== '' && z.high !== undefined && z.high !== '') zones[k] = { low: num(z.low), high: num(z.high), note: z.note || '' };
    }
    const plan = a.plan && a.plan.entry && a.plan.stop && a.plan.target ? { entry: num(a.plan.entry), stop: num(a.plan.stop), target: num(a.plan.target) } : null;
    const analysis = {
      verdict: a.verdict,
      verdictLabel: a.verdictLabel || VERDICTS.find((v) => v.k === a.verdict).label,
      verdictSub: a.verdictSub,
      confidence: a.confidence,
      summary: a.summary,
      analyzedAt: new Date().toISOString().slice(0, 10),
      analyzedPrice: currentPrice || a.analyzedPrice || null,
      zones,
      plan,
      recovery: a.recovery.from && a.recovery.to ? { ...a.recovery, conditions: a.recovery.conditions.filter((c) => c.text) } : null,
      reasons: reasonsText.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => ({ type: l.startsWith('+') ? 'up' : 'down', text: l.replace(/^[+-]\s*/, '') })),
      peers: peersText.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
        const [t, ...rest] = l.split(':');
        return { ticker: t.trim().toUpperCase(), note: rest.join(':').trim() };
      }),
      sources: sourcesText.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
        const [n, u] = l.split('|').map((x) => x.trim());
        return u ? { name: n, url: u } : { name: n };
      }),
    };
    const res = await fetch(`/api/stocks/${ticker}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: stockName, analysis }) });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setMsg(data.error || 'บันทึกไม่สำเร็จ');
    router.push(`/stock/${ticker}`);
    router.refresh();
  }

  const label = { fontSize: 12, color: 'var(--muted)' };
  const box = { display: 'flex', flexDirection: 'column', gap: 4 };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
      <section className="card section">
        <h2 className="h3">คำตัดสิน</h2>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {VERDICTS.map((v) => (
            <button key={v.k} type="button" className={'chip' + (a.verdict === v.k ? ' on' : '')} onClick={() => set({ verdict: v.k, verdictLabel: v.label })}>{v.label}</button>
          ))}
        </div>
        <div style={box}><label style={label} htmlFor="nm">ชื่อบริษัท</label><input id="nm" className="input" value={stockName} onChange={(e) => setStockName(e.target.value)} /></div>
        <div style={box}><label style={label} htmlFor="vs">คำอธิบายสั้น</label><input id="vs" className="input" value={a.verdictSub || ''} onChange={(e) => set({ verdictSub: e.target.value })} placeholder="เช่น เครื่องผลิตเงินสดที่ถูกตีราคาต่ำ" /></div>
        <div style={box}><label style={label} htmlFor="cf">ความมั่นใจ</label><input id="cf" className="input" value={a.confidence || ''} onChange={(e) => set({ confidence: e.target.value })} placeholder="ต่ำ / ปานกลาง / สูง" /></div>
        <div style={box}><label style={label} htmlFor="sm">สรุปเหตุผล</label><textarea id="sm" className="input" style={{ height: 110, padding: 12, lineHeight: 1.5 }} value={a.summary || ''} onChange={(e) => set({ summary: e.target.value })} /></div>
      </section>

      <section className="card section">
        <h2 className="h3">โซนราคา ($)</h2>
        {ZONES.map(([k, t]) => (
          <div key={k} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <span style={{ gridColumn: '1 / -1', fontSize: 13, fontWeight: 700 }}>{t}</span>
            <input aria-label={`${t} ต่ำสุด`} className="input num" inputMode="decimal" placeholder="ต่ำสุด" value={a.zones[k].low ?? ''} onChange={(e) => setZone(k, 'low', e.target.value)} />
            <input aria-label={`${t} สูงสุด`} className="input num" inputMode="decimal" placeholder="สูงสุด" value={a.zones[k].high ?? ''} onChange={(e) => setZone(k, 'high', e.target.value)} />
            <input aria-label={`${t} หมายเหตุ`} className="input" style={{ gridColumn: '1 / -1', fontSize: 14 }} placeholder="เหตุผลสั้น ๆ" value={a.zones[k].note ?? ''} onChange={(e) => setZone(k, 'note', e.target.value)} />
          </div>
        ))}
        <span style={{ fontSize: 13, fontWeight: 700 }}>แผน (ใช้คำนวณ Risk/Reward)</span>
        <div className="grid-3">
          {[['entry', 'ซื้อ'], ['stop', 'ตัดขาดทุน'], ['target', 'เป้า']].map(([f, t]) => (
            <div key={f} style={box}><label style={label} htmlFor={`p-${f}`}>{t}</label><input id={`p-${f}`} className="input num" inputMode="decimal" value={a.plan[f] ?? ''} onChange={(e) => set({ plan: { ...a.plan, [f]: e.target.value } })} /></div>
          ))}
        </div>
      </section>

      <section className="card section">
        <h2 className="h3">ช่วงที่คาดว่าจะฟื้นตัว</h2>
        <div className="grid-2">
          <div style={box}><label style={label} htmlFor="rf">ตั้งแต่เดือน</label><input id="rf" type="month" className="input" value={a.recovery.from || ''} onChange={(e) => setRec({ from: e.target.value })} /></div>
          <div style={box}><label style={label} htmlFor="rt">ถึงเดือน</label><input id="rt" type="month" className="input" value={a.recovery.to || ''} onChange={(e) => setRec({ to: e.target.value })} /></div>
        </div>
        <div style={box}><label style={label} htmlFor="rw">เหตุผล</label><textarea id="rw" className="input" style={{ height: 80, padding: 12, lineHeight: 1.5 }} value={a.recovery.why || ''} onChange={(e) => setRec({ why: e.target.value })} /></div>
        <span style={{ fontSize: 13, fontWeight: 700 }}>เงื่อนไขที่ต้องเกิด</span>
        {a.recovery.conditions.map((c, i) => (
          <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: 10, borderRadius: 14, background: 'var(--bg)' }}>
            <input aria-label={`เงื่อนไข ${i + 1}`} className="input" style={{ fontSize: 14 }} value={c.text} onChange={(e) => setCond(i, { text: e.target.value })} />
            <div style={{ display: 'flex', gap: 6 }}>
              {[['wait', 'รอ'], ['pass', 'ผ่าน'], ['fail', 'ไม่ผ่าน']].map(([k, t]) => (
                <button key={k} type="button" className={'chip' + (c.status === k ? ' on' : '')} style={{ height: 34 }} onClick={() => setCond(i, { status: k })}>{t}</button>
              ))}
              <button type="button" className="chip" style={{ height: 34, marginLeft: 'auto' }} onClick={() => setRec({ conditions: a.recovery.conditions.filter((_, j) => j !== i) })} aria-label="ลบเงื่อนไข">ลบ</button>
            </div>
          </div>
        ))}
        <button type="button" className="btn-ghost" onClick={() => setRec({ conditions: [...a.recovery.conditions, { text: '', status: 'wait' }] })}>+ เพิ่มเงื่อนไข</button>
      </section>

      <section className="card section">
        <h2 className="h3">เหตุผล หุ้นเทียบ และที่มา</h2>
        <div style={box}><label style={label} htmlFor="rs">ทำไมร่วง / อะไรจะพลิก (บรรทัดละข้อ ขึ้นต้น - หรือ +)</label><textarea id="rs" className="input" style={{ height: 120, padding: 12, lineHeight: 1.5, fontSize: 14 }} value={reasonsText} onChange={(e) => setReasonsText(e.target.value)} placeholder={'- ทราฟฟิกลด\n+ งบ Q4 ดีกว่าคาด'} /></div>
        <div style={box}><label style={label} htmlFor="pr">หุ้นเทียบ (บรรทัดละตัว เช่น META: โฆษณาดิจิทัล)</label><textarea id="pr" className="input" style={{ height: 80, padding: 12, lineHeight: 1.5, fontSize: 14 }} value={peersText} onChange={(e) => setPeersText(e.target.value)} /></div>
        <div style={box}><label style={label} htmlFor="sr">ที่มา (บรรทัดละแหล่ง เช่น Investing.com | https://…)</label><textarea id="sr" className="input" style={{ height: 80, padding: 12, lineHeight: 1.5, fontSize: 14 }} value={sourcesText} onChange={(e) => setSourcesText(e.target.value)} /></div>
      </section>

      <div style={{ padding: '20px 16px 0', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {msg && <p className="warn" style={{ margin: 0 }}>{msg}</p>}
        <button className="btn-primary" onClick={save} disabled={busy}>{busy ? 'กำลังบันทึก…' : 'บันทึกบทวิเคราะห์'}</button>
        <span className="source">ระบบจะบันทึกวันที่และราคาตอนนี้ ({currentPrice ? '$' + currentPrice.toFixed(2) : '—'}) ไว้กับบทวิเคราะห์ เพื่อเตือนเมื่อบทวิเคราะห์เริ่มล้าสมัย</span>
      </div>
    </div>
  );
}
