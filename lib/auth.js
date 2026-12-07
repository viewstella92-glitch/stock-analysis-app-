export const AUTH_COOKIE = 'sa_auth';

export async function passcodeHash(code) {
  const data = new TextEncoder().encode(`stock-app:${code}`);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function isAuthed(cookieValue) {
  const code = process.env.APP_PASSCODE;
  if (!code) return true;
  if (!cookieValue) return false;
  return cookieValue === (await passcodeHash(code));
}
