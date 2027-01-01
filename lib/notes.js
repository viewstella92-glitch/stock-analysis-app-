import { db, dbConfigured } from './db';

// The quarter a note was written on; when it changes, new results are out and the note is due for a second look.
export const quarterOf = (auto) => (auto && auto.basis && (auto.basis.lastEarnings || auto.basis.secPeriod)) || null;
export const needsReview = (note, auto) => Boolean(note && note.basis && quarterOf(auto) && quarterOf(auto) > note.basis);

export async function getNote(ticker) {
  if (!dbConfigured()) return null;
  const rows = await db.select('sa_notes', `select=*&ticker=eq.${encodeURIComponent(ticker)}`).catch(() => []);
  return rows[0] || null;
}
export async function allNotes() {
  if (!dbConfigured()) return {};
  const rows = await db.select('sa_notes', 'select=ticker,why,wrong_if,basis,status').catch(() => []);
  return Object.fromEntries(rows.map((r) => [r.ticker, r]));
}
