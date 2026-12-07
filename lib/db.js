const URL_BASE = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_SECRET_KEY;

export function dbConfigured() {
  return Boolean(URL_BASE && KEY);
}

function headers(extra = {}) {
  const h = { apikey: KEY, 'Content-Type': 'application/json', ...extra };
  if (KEY && KEY.startsWith('eyJ')) h.Authorization = `Bearer ${KEY}`;
  return h;
}

async function request(path, { method = 'GET', body, prefer } = {}) {
  if (!dbConfigured()) throw new Error('ยังไม่ได้ตั้งค่า SUPABASE_URL / SUPABASE_SECRET_KEY');
  const res = await fetch(`${URL_BASE}/rest/v1/${path}`, {
    method,
    headers: headers(prefer ? { Prefer: prefer } : {}),
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}

export const db = {
  select: (table, query = '') => request(`${table}?${query}`),
  insert: (table, rows) => request(table, { method: 'POST', body: rows, prefer: 'return=representation' }),
  upsert: (table, rows) =>
    request(table, { method: 'POST', body: rows, prefer: 'resolution=merge-duplicates,return=representation' }),
  update: (table, query, patch) =>
    request(`${table}?${query}`, { method: 'PATCH', body: patch, prefer: 'return=representation' }),
  remove: (table, query) => request(`${table}?${query}`, { method: 'DELETE', prefer: 'return=minimal' }),
};
