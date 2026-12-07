export async function getDailyCloses(symbol) {
  const key = process.env.ALPHAVANTAGE_API_KEY;
  if (!key) return null;
  const url = `https://www.alphavantage.co/query?function=TIME_SERIES_DAILY&symbol=${encodeURIComponent(symbol)}&outputsize=compact&apikey=${key}`;
  try {
    const res = await fetch(url, { next: { revalidate: 43200 }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const data = await res.json();
    const series = data['Time Series (Daily)'];
    if (!series) return null;
    return Object.keys(series)
      .sort()
      .map((d) => ({ date: d, close: Number(series[d]['4. close']) }));
  } catch {
    return null;
  }
}
