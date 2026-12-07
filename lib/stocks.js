import { db, dbConfigured } from './db';
import seed from '@/data/seed-rddt.json';

// The watchlist and each stock's analysis (opinion) — stored in Supabase (table sa_stocks).
// Falls back to the bundled RDDT example if the database isn't set up yet,
// and puts that example into an empty watchlist on first use.
export async function listStocks() {
  if (!dbConfigured()) return [{ ticker: seed.ticker, name: seed.name, analysis: seed.analysis, fallback: true }];
  const rows = await db.select('sa_stocks', 'select=ticker,name,analysis,auto,auto_at,updated_at&order=sort.asc,created_at.asc');
  if (rows.length) return rows;
  const inserted = await db.upsert('sa_stocks', [{ ticker: seed.ticker, name: seed.name, analysis: seed.analysis }]);
  return inserted;
}

export async function getStock(ticker) {
  const t = ticker.toUpperCase();
  if (!dbConfigured()) return t === seed.ticker ? { ticker: t, name: seed.name, analysis: seed.analysis, fallback: true } : null;
  const rows = await db.select('sa_stocks', `select=ticker,name,analysis,auto,auto_at,updated_at&ticker=eq.${encodeURIComponent(t)}`);
  return rows[0] || null;
}
