// Phone/desktop push notifications (Web Push). Subscriptions live in Supabase.
import webpush from 'web-push';
import { db, dbConfigured } from './db';

export function pushConfigured() {
  return Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

let ready = false;
function setup() {
  if (ready) return;
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || 'mailto:alerts@example.com',
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY
  );
  ready = true;
}

// Sends to every subscribed device. Returns how many devices received it.
export async function sendPush({ title, body, url, tag }) {
  if (!pushConfigured() || !dbConfigured()) return { sent: 0, skipped: true };
  setup();
  const subs = await db.select('sa_push_subscriptions', 'select=endpoint,keys');
  let sent = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, JSON.stringify({ title, body, url, tag }), { TTL: 3600 });
      sent += 1;
    } catch (e) {
      // 404/410 = the device unsubscribed or the browser dropped it
      if (e && (e.statusCode === 404 || e.statusCode === 410)) {
        await db.remove('sa_push_subscriptions', `endpoint=eq.${encodeURIComponent(s.endpoint)}`).catch(() => {});
      }
    }
  }
  return { sent, devices: subs.length };
}

// 'app' = kept in the in-app alert history (the caller records it); 'push' = notification on devices.
export async function notify(channels, subject, text, url) {
  const sent = ['app'];
  if (channels.includes('push')) {
    const r = await sendPush({ title: subject, body: text, url, tag: subject });
    if (r.sent > 0) sent.push('push');
  }
  return sent;
}
