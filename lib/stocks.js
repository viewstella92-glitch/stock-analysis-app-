import { db, dbConfigured } from './db';
import seed from '@/data/seed-rddt.json';

export async function listStocks() {
  if (!dbConfigured()) return [{ ticker: seed.ticker, name: seed.name, analysis: seed.analysis, fallback: true }];
  return db.select('stocks', 'select=ticker,name,analysis,updated_at&order=sort.asc,created_at.asc');
}

export async function getStock(ticker) {
  const t = ticker.toUpperCase();
  if (!dbConfigured()) return t === seed.ticker ? { ticker: t, name: seed.name, analysis: seed.analysis, fallback: true } : null;
  const rows = await db.select('stocks', `select=ticker,name,analysis,updated_at&ticker=eq.${encodeURIComponent(t)}`);
  return rows[0] || null;
}
