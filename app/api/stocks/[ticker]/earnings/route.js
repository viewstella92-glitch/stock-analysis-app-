import { NextResponse } from 'next/server';
import { getEarningsInfo } from '@/lib/earnings';

export const dynamic = 'force-dynamic';

export async function GET(_req, { params }) {
  return NextResponse.json(await getEarningsInfo(params.ticker.toUpperCase()));
}
