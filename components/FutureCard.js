const pc = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(0)}%`;
const BG = { slow: 'var(--down-bg)', mid: 'var(--bg)', fast: 'var(--up-bg)' };
const NOTE = { slow: 'มี 1 ใน 4 ที่แย่กว่านี้', mid: 'ครึ่งหนึ่งแย่กว่า ครึ่งหนึ่งดีกว่า', fast: 'มี 1 ใน 4 ที่ดีกว่านี้' };

export default function FutureCard({ data, weak }) {
  return (
    <section id="future" className="card section">
      <h2 className="h3">ถ้าถือ 5 ปี อาจเป็นยังไง</h2>
      {data.none ? <p className="muted" style={{ margin: 0, fontSize: 14, lineHeight: 1.55 }}>{data.none}</p> : (
        <>
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55 }}>ดูว่าบริษัทสหรัฐที่เคย<strong>{data.group}</strong>แบบเดียวกัน กำไรโตต่ออีก 5 ปีได้เท่าไร แล้วเอามาคิดกับราคาวันนี้</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {data.cases.map((c) => (
              <div key={c.key} className="num" style={{ display: 'flex', alignItems: 'center', gap: 12, background: BG[c.key], borderRadius: 16, padding: '12px 14px' }}>
                <div style={{ flex: 1, minWidth: 0 }}><strong style={{ fontSize: 15 }}>กรณี{c.name}</strong><div style={{ fontSize: 13, lineHeight: 1.5 }}>กำไรปีละ {pc(c.g)}<br /><span className="muted">{NOTE[c.key]}</span></div></div>
                <div style={{ textAlign: 'right' }}><div style={{ fontSize: 13 }}>$100 กลายเป็น</div><div style={{ fontSize: 26, fontWeight: 800, lineHeight: 1.15 }}>${Math.round(c.to)}</div><div style={{ fontSize: 13 }}>ปีละ {pc(c.yearly)}</div></div>
              </div>
            ))}
          </div>
          {weak && <p className="warn" style={{ margin: 0, fontSize: 13, lineHeight: 1.5 }}>ธุรกิจนี้กำลังมีสัญญาณเตือนหลายข้อ ให้ดูกรณีแย่เป็นหลัก</p>}
          {data.peak && <p className="warn" style={{ margin: 0, fontSize: 13, lineHeight: 1.5 }}>กำไรตอนนี้สูงกว่าค่าเฉลี่ยหลายปีมาก ถ้ากลับไปเท่าเดิม ผลจะแย่กว่านี้</p>}
          <p className="source" style={{ margin: 0 }}>ไม่ใช่คำทำนาย · P/E วันนี้ {data.pe.toFixed(0)} เท่า คิดว่าอีก 5 ปีเหลือ {data.exit.toFixed(0)} เท่า ตามค่ากลางของหุ้นที่เริ่มจาก P/E ใกล้กัน · จากบริษัทยอดขายเกิน $1B ที่มีกำไร ปี 2012–2025 ไม่นับ 17% ที่เลิกรายงานงบไปก่อน · ไม่รวมปันผลและการซื้อหุ้นคืน</p>
        </>
      )}
    </section>
  );
}
