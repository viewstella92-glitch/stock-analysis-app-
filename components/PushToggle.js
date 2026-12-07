'use client';
import { useEffect, useState } from 'react';

function urlB64ToUint8Array(base64) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

// Turns phone/desktop notifications on or off for this device.
export default function PushToggle({ compact = false }) {
  const [state, setState] = useState('loading'); // loading | unsupported | ios-install | off | on | denied | no-key
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

  useEffect(() => {
    (async () => {
      if (!key) return setState('no-key');
      const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
      const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) return setState(ios && !standalone ? 'ios-install' : 'unsupported');
      if (Notification.permission === 'denied') return setState('denied');
      const reg = await navigator.serviceWorker.register('/sw.js');
      const sub = await reg.pushManager.getSubscription();
      setState(sub ? 'on' : 'off');
    })().catch(() => setState('unsupported'));
  }, [key]);

  async function enable() {
    setBusy(true);
    setMsg('');
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        setState(perm === 'denied' ? 'denied' : 'off');
        return;
      }
      const reg = await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8Array(key) });
      const res = await fetch('/api/push/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sub.toJSON()) });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        await sub.unsubscribe();
        setMsg(d.error || 'เปิดแจ้งเตือนไม่สำเร็จ');
        return;
      }
      setState('on');
    } catch (e) {
      setMsg('เปิดแจ้งเตือนไม่สำเร็จ: ' + (e.message || e));
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    const reg = await navigator.serviceWorker.getRegistration('/sw.js');
    const sub = reg && (await reg.pushManager.getSubscription());
    if (sub) {
      await fetch('/api/push/subscribe', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: sub.endpoint }) });
      await sub.unsubscribe();
    }
    setState('off');
    setBusy(false);
  }

  async function test() {
    setMsg('กำลังส่ง…');
    const res = await fetch('/api/test-notify', { method: 'POST' });
    const d = await res.json().catch(() => ({}));
    setMsg(res.ok ? `ส่งแล้วไป ${d.sent} เครื่อง` : d.error || 'ส่งไม่สำเร็จ');
  }

  const text = {
    loading: 'กำลังตรวจสอบ…',
    unsupported: 'เบราว์เซอร์นี้ยังไม่รองรับการแจ้งเตือน',
    'ios-install': 'iPhone: กดปุ่มแชร์ › “เพิ่มไปยังหน้าจอโฮม” แล้วเปิดแอพจากไอคอน จึงจะเปิดแจ้งเตือนได้',
    denied: 'คุณปิดการแจ้งเตือนของเว็บนี้ไว้ ไปเปิดในตั้งค่าของเบราว์เซอร์ก่อน',
    'no-key': 'ยังไม่ได้ตั้งค่า VAPID key ใน Vercel',
    off: 'เครื่องนี้ยังไม่รับแจ้งเตือน',
    on: 'เครื่องนี้รับแจ้งเตือนแล้ว',
  }[state];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <span style={{ fontSize: compact ? 13 : 14, lineHeight: 1.45, flex: 1, minWidth: 180 }}>{text}</span>
        {state === 'off' && <button className="btn-ghost" style={{ background: 'var(--violet)', color: '#fff' }} onClick={enable} disabled={busy}>{busy ? '…' : 'เปิดแจ้งเตือน'}</button>}
        {state === 'on' && (
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn-ghost" onClick={test}>ทดสอบ</button>
            <button className="btn-ghost" onClick={disable} disabled={busy}>ปิด</button>
          </div>
        )}
      </div>
      {msg && <span className="source" style={{ fontSize: 13 }}>{msg}</span>}
    </div>
  );
}
