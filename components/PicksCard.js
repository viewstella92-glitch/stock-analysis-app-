import Link from 'next/link';

// Home: this month's list at a glance.
export default function PicksCard({ rec, mine }) {
  const own = rec ? rec.picks.filter((p) => mine.includes(p.t)).map((p) => p.t) : [];
  const name = rec ? new Date(`${rec.month}-15T12:00:00Z`).toLocaleDateString('th-TH', { timeZone: 'UTC', month: 'long' }) : '';
  return (
    <Link href="/momentum" className="card" style={{ display: 'block', margin: '14px 16px 0', padding: 16, textDecoration: 'none' }}>
      <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <strong style={{ fontSize: 18 }}>รายชื่อน่าศึกษา{name && ` เดือน${name}`}</strong><span aria-hidden="true" style={{ fontSize: 20 }}>›</span>
      </span>
      {rec && (
        <span style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '10px 0' }}>
          {rec.picks.slice(0, 7).map((p) => <span key={p.t} style={{ border: '2px solid var(--ink)', borderRadius: 10, padding: '4px 9px', fontSize: 13, fontWeight: 700, background: own.includes(p.t) ? 'var(--lime)' : '#fff' }}>{p.t}</span>)}
          {rec.picks.length > 7 && <span className="num" style={{ padding: '6px 4px', fontSize: 13, fontWeight: 600 }}>+{rec.picks.length - 7}</span>}
        </span>
      )}
      <span className="muted" style={{ display: 'block', fontSize: 13, lineHeight: 1.5 }}>{!rec ? 'กดเพื่อสร้างรายชื่อของเดือนนี้' : own.length ? `มีหุ้นที่เราติดตาม: ${own.join(', ')}` : 'หุ้นที่ขึ้นนำในรอบปี ไม่มีตัวที่เราติดตามอยู่'}</span>
    </Link>
  );
}
