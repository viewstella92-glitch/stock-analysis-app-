// Tiny 3-month line next to the price; the full chart is in the กราฟ tab.
export default function Spark({ history }) {
  const c = (history || []).slice(-66).map((b) => b.close);
  if (c.length < 10) return null;
  const lo = Math.min(...c);
  const hi = Math.max(...c);
  const y = (v) => 40 - ((v - lo) / (hi - lo || 1)) * 36;
  const up = c[c.length - 1] >= c[0];
  const d = c.map((v, i) => `${i ? 'L' : 'M'}${((i / (c.length - 1)) * 96 + 2).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  const pct = (c[c.length - 1] / c[0] - 1) * 100;
  return (
    <div style={{ textAlign: 'right' }}>
      <svg viewBox="0 0 104 44" width="104" height="44" role="img" aria-label={`3 เดือน ${up ? 'ขึ้น' : 'ลง'} ${Math.abs(pct).toFixed(1)}%`}>
        <path d={d} fill="none" stroke={up ? '#12b76a' : '#e5484d'} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      </svg>
      <div className="num muted" style={{ fontSize: 11 }}>3 เดือน {up ? '+' : '−'}{Math.abs(pct).toFixed(0)}%</div>
    </div>
  );
}
