import Link from 'next/link';

const TH_M = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const dLabel = (iso) => `${Number(iso.slice(8, 10))} ${TH_M[Number(iso.slice(5, 7)) - 1]}`;

// Home: upcoming earnings in the next 30 days + the guessing-game score.
export default function EarningsStrip({ items, guesses, score }) {
  const soon = items
    .filter((i) => i.daysToEarnings !== null && i.daysToEarnings !== undefined && i.daysToEarnings <= 30)
    .sort((a, b) => a.daysToEarnings - b.daysToEarnings);
  if (!soon.length && !(score && score.total)) return null;
  return (
    <section style={{ marginTop: 16 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', padding: '0 16px' }}>
        <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>📅 ฤดูงบ</h2>
        {score && score.total > 0 && (
          <span className="tag" style={{ background: 'var(--yellow)', border: '1.5px solid var(--ink)', fontSize: 12 }}>
            🎯 ทายถูก {score.right}/{score.total}{score.streak >= 2 ? ` · ติด ${score.streak} 🔥` : ''}
          </span>
        )}
      </div>
      {soon.length ? (
        <div className="stories" style={{ gap: 10 }}>
          {soon.map((i) => {
            const g = guesses[i.ticker];
            const big = i.daysToEarnings === 0 ? 'วันนี้!' : i.daysToEarnings === 1 ? 'พรุ่งนี้' : `${i.daysToEarnings} วัน`;
            const hot = i.daysToEarnings <= 2;
            return (
              <Link
                key={i.ticker}
                href={`/stock/${i.ticker}#earnings`}
                className="card-flat"
                style={{ flex: '0 0 128px', textDecoration: 'none', padding: '10px 12px', borderRadius: 18, background: hot ? 'var(--ink)' : '#fff', color: hot ? '#fff' : 'var(--ink)', boxShadow: hot ? 'var(--shadow)' : 'none', display: 'flex', flexDirection: 'column', gap: 2 }}
              >
                <span style={{ fontSize: 14, fontWeight: 800 }}>{i.ticker}</span>
                <span className="num" style={{ fontSize: 24, fontWeight: 800, color: hot ? 'var(--lime)' : 'var(--violet-text)', lineHeight: 1.1 }}>{big}</span>
                <span style={{ fontSize: 11, opacity: 0.8 }}>งบ {dLabel(i.nextEarnings)}</span>
                <span style={{ fontSize: 11, fontWeight: 700, marginTop: 4 }}>{g ? (g.guess === 'beat' ? 'ทายแล้ว 👍' : 'ทายแล้ว 😬') : 'ยังไม่ทาย 🎯'}</span>
              </Link>
            );
          })}
        </div>
      ) : (
        <p className="muted" style={{ margin: '8px 16px 0', fontSize: 13 }}>ยังไม่มีหุ้นที่จะประกาศงบใน 30 วัน</p>
      )}
    </section>
  );
}
