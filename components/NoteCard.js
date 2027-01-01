'use client';
import { useState } from 'react';

const day = (iso) => new Date(iso).toLocaleDateString('th-TH', { timeZone: 'Asia/Bangkok', day: 'numeric', month: 'short', year: '2-digit' });

// Her own reason in one or two lines. No amounts, no portfolio.
export default function NoteCard({ ticker, initial, due, price, next }) {
  const [note, setNote] = useState(initial);
  const [review, setReview] = useState(due);
  const [edit, setEdit] = useState(!initial);
  const [why, setWhy] = useState(initial ? initial.why : '');
  const [wrong, setWrong] = useState((initial && initial.wrong_if) || '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [sure, setSure] = useState(false);

  async function send(method, body) {
    setBusy(true);
    setMsg('');
    const r = await fetch(`/api/stocks/${ticker}/note`, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r || !r.ok) { setMsg(d.error || 'บันทึกไม่สำเร็จ ลองใหม่'); return null; }
    return d;
  }
  async function save(e) {
    e.preventDefault();
    const d = await send('PUT', { why, wrong_if: wrong });
    if (d) { setNote(d.note); setEdit(false); setReview(false); }
  }
  async function answer(status) {
    const d = await send('PUT', { status });
    if (d) { setNote(d.note); setReview(false); if (status === 'broken') setMsg('จดไว้แล้วว่าเหตุผลเดิมไม่จริงแล้ว ลองคิดใหม่เหมือนเพิ่งเจอหุ้นตัวนี้ครั้งแรก'); }
  }
  async function remove() {
    const d = await send('DELETE');
    if (d) { setNote(null); setWhy(''); setWrong(''); setEdit(true); setSure(false); setReview(false); }
  }
  const area = { height: 76, padding: 12, lineHeight: 1.5, resize: 'vertical' };

  return (
    <section id="note" className="card section">
      <h2 className="h3">ทำไมเราถึงอยากได้หุ้นตัวนี้</h2>
      {review && note && (
        <div style={{ background: 'var(--yellow)', borderRadius: 14, padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <strong style={{ fontSize: 14 }}>งบใหม่ออกแล้ว เหตุผลนี้ยังจริงไหม</strong>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn-ghost" style={{ flex: 1, background: '#fff' }} disabled={busy} onClick={() => answer('still')}>ยังจริง</button>
            <button type="button" className="btn-ghost" style={{ flex: 1, background: '#fff' }} disabled={busy} onClick={() => answer('broken')}>ไม่จริงแล้ว</button>
          </div>
        </div>
      )}
      {edit ? (
        <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label htmlFor="n-why" style={{ fontSize: 14, fontWeight: 600 }}>อยากได้เพราะ</label>
          <textarea id="n-why" className="input" maxLength={500} value={why} onChange={(e) => setWhy(e.target.value)} placeholder="เช่น คนใช้แอพเพิ่มทุกปี และเพิ่งเริ่มมีกำไร" style={area} />
          <label htmlFor="n-wrong" style={{ fontSize: 14, fontWeight: 600 }}>จะยอมรับว่าคิดผิดถ้า</label>
          <textarea id="n-wrong" className="input" maxLength={500} value={wrong} onChange={(e) => setWrong(e.target.value)} placeholder="เช่น ยอดขายหยุดโต 2 ไตรมาสติด" style={area} />
          <div style={{ display: 'flex', gap: 8 }}>
            {note && <button type="button" className="btn-ghost" onClick={() => { setEdit(false); setWhy(note.why); setWrong(note.wrong_if || ''); }}>ยกเลิก</button>}
            <button className="btn-primary" style={{ flex: 1 }} disabled={busy || !why.trim()}>{busy ? 'กำลังบันทึก…' : 'บันทึก'}</button>
          </div>
          <span className="source">ไม่ต้องใส่จำนวนเงิน · งบใหม่ออกเมื่อไร แอพจะถามว่ายังจริงไหม · ใครมีลิงก์แอพนี้ก็เปิดอ่านได้ อย่าใส่เรื่องส่วนตัว</span>
        </form>
      ) : (
        <>
          <div style={{ fontSize: 15, lineHeight: 1.6, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{note.why}</div>
          {note.wrong_if && <div style={{ background: 'var(--bg)', borderRadius: 14, padding: '10px 12px', fontSize: 14, lineHeight: 1.55, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}><strong>ผิดถ้า:</strong> {note.wrong_if}</div>}
          <span className="source num">
            จดเมื่อ {day(note.created_at)}{note.price ? ` ตอนราคา $${Number(note.price).toFixed(2)}` : ''}{note.price && price ? ` ตอนนี้ $${price.toFixed(2)}` : ''}
            {note.status === 'still' ? ` · ทบทวน ${day(note.updated_at)} ยังจริง` : note.status === 'broken' ? ` · ทบทวน ${day(note.updated_at)} ไม่จริงแล้ว` : ''}{next ? ` · งบรอบหน้า ${next}` : ''}
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn-ghost" onClick={() => setEdit(true)}>แก้ไข</button>
            {sure ? <button type="button" className="btn-ghost" style={{ color: 'var(--down-text)' }} disabled={busy} onClick={remove}>ยืนยันลบ</button> : <button type="button" className="btn-ghost" onClick={() => setSure(true)}>ลบ</button>}
          </div>
        </>
      )}
      {msg && <p className="warn" role="status" style={{ margin: 0, fontSize: 13 }}>{msg}</p>}
    </section>
  );
}
