'use client';
import { useState } from 'react';

export default function LoginPage() {
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    const res = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) });
    setBusy(false);
    if (!res.ok) return setErr('รหัสไม่ถูกต้อง ลองใหม่อีกครั้ง');
    const next = new URLSearchParams(window.location.search).get('next') || '/';
    window.location.href = next.startsWith('/') ? next : '/';
  }

  return (
    <main className="screen" style={{ justifyContent: 'center', padding: 24 }}>
      <form onSubmit={submit} className="card" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <span className="logo-tile" style={{ background: 'var(--lime)', color: 'var(--ink)', transform: 'rotate(-6deg)' }}>฿</span>
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800 }}>แอพวิเคราะห์หุ้น</h1>
        <label htmlFor="code" className="muted" style={{ fontSize: 13 }}>ใส่รหัสเข้าแอพ</label>
        <input id="code" type="password" className="input" value={code} onChange={(e) => setCode(e.target.value)} autoFocus />
        {err && <span style={{ color: 'var(--down-text)', fontSize: 13 }}>{err}</span>}
        <button className="btn-primary" disabled={busy}>{busy ? 'กำลังเข้า…' : 'เข้าแอพ'}</button>
      </form>
    </main>
  );
}
