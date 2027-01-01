import { bigMoney, thDate } from '@/lib/format';

const ST = {
  good: { t: 'ดี', bg: 'var(--up-bg)', c: 'var(--up-text)' },
  mid: { t: 'กลางๆ', bg: 'var(--yellow)', c: 'var(--ink)' },
  bad: { t: 'ระวัง', bg: '#ffb3a7', c: 'var(--ink)' },
  none: { t: 'ข้อมูลไม่พอ', bg: '#edeaf5', c: 'var(--ink-2)' },
};
const Badge = ({ s }) => <span className="tag" style={{ flex: 'none', fontSize: 12, fontWeight: 700, padding: '3px 10px', background: ST[s].bg, color: ST[s].c }}>{ST[s].t}</span>;

export function DecisionCard({ data }) {
  return (
    <section id="decision" className="card section" style={{ gap: 6 }}>
      <h2 className="h3">ภาพรวมก่อนซื้อ</h2>
      <div>
        {data.rows.map((r) => (
          <a key={r.key} href={`#${r.to}`} className="row-dash" style={{ textDecoration: 'none', alignItems: 'flex-start', minHeight: 48 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 15, fontWeight: 700 }}>{r.title}{r.minor && <span className="muted" style={{ fontSize: 12, fontWeight: 500 }}> · ให้น้ำหนักน้อยสุด</span>}</div>
              <div className="num" style={{ fontSize: 14, lineHeight: 1.5, color: 'var(--ink-2)' }}>{r.text}</div>
            </div>
            <Badge s={r.status} />
          </a>
        ))}
      </div>
      {data.missing.length > 0 && (
        <div style={{ background: 'var(--bg)', borderRadius: 14, padding: '10px 12px' }}>
          <strong style={{ fontSize: 14 }}>ที่ยังไม่รู้ ({data.missing.length})</strong>
          <ul style={{ margin: '4px 0 0', paddingLeft: 18, fontSize: 13, lineHeight: 1.6 }}>{data.missing.map((t) => <li key={t}>{t}</li>)}</ul>
        </div>
      )}
      <p className="source" style={{ margin: 0 }}>กดแต่ละแถวเพื่อดูที่มา · ไม่มีคะแนนรวม เพราะแต่ละเรื่องทดแทนกันไม่ได้</p>
    </section>
  );
}

const show = (s) => (s.unit === 'money' ? bigMoney(s.v) : s.unit === 'pct' ? `${s.v < 0 ? '−' : ''}${Math.abs(s.v).toFixed(0)}%` : s.v >= 1e9 ? `${(s.v / 1e9).toFixed(2)}B` : `${(s.v / 1e6).toFixed(0)}M`);

export function HealthCard({ health }) {
  return (
    <section id="health" className="card section">
      <div className="section-head">
        <h2 className="h3">สุขภาพธุรกิจ</h2>
        {health.last && <span className="tag tag-fact">งบรายปีถึง {thDate(health.last)}</span>}
      </div>
      {health.checks.map((c) => {
        const top = c.series ? Math.max(...c.series.map((s) => Math.abs(s.v)), 1e-9) : 1;
        return (
          <div key={c.key} style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingBottom: 12, borderBottom: '1px dashed var(--dash)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}><strong style={{ fontSize: 15 }}>{c.title}</strong><Badge s={c.status} /></div>
            <span className="num" style={{ fontSize: 14, lineHeight: 1.5, color: 'var(--ink-2)' }}>{c.text}</span>
            {c.series && c.series.length > 1 && (
              <div style={{ display: 'grid', gridTemplateColumns: `repeat(${c.series.length}, minmax(0, 1fr))`, gap: 6, alignItems: 'end' }}>
                {c.series.map((s) => (
                  <div key={s.year} className="num" style={{ textAlign: 'center', fontSize: 11, lineHeight: 1.35 }}>
                    <div aria-hidden="true" style={{ height: Math.max(3, (Math.abs(s.v) / top) * 34), borderRadius: 5, background: s.v < 0 ? '#ff8a7a' : '#b9a6ff', marginBottom: 3 }} />
                    <div style={{ fontWeight: 700, color: s.v < 0 ? 'var(--down-text)' : undefined }}>{show(s)}</div>
                    <div className="muted">{s.year}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
      <p className="source" style={{ margin: 0 }}>ที่มา: SEC EDGAR · แท่งของข้อเงินสดคือเงินที่เหลือหลังหักเงินลงทุน · จำนวนหุ้นปรับการแตกหุ้นแล้ว และปีที่ขาดทุนมักไม่นับหุ้นที่อาจออกเพิ่ม · บริษัทที่เพิ่งเข้าตลาด จำนวนหุ้นจะกระโดดเป็นปกติ</p>
    </section>
  );
}

const gr = (v) => `${v < 0 ? '−' : ''}${Math.abs(v).toFixed(0)}%`;
export function ImpliedCard({ data }) {
  if (!data) return null;
  const profit = data.kind === 'profit';
  return (
    <section id="implied" className="card section">
      <div className="section-head"><h2 className="h3">ราคานี้ต้องโตเท่าไรถึงคุ้ม</h2><Badge s={data.status} /></div>
      <div className="grid-2">
        <div style={{ background: 'var(--violet-soft)', borderRadius: 16, padding: 12 }}>
          <div style={{ fontSize: 13 }}>{profit ? 'กำไร' : 'ยอดขาย'}{data.g < 0 ? 'ลดได้ถึงปีละ' : 'ต้องโตปีละ'}</div>
          <div className="num" style={{ fontSize: 28, fontWeight: 800 }}>{gr(Math.abs(data.g))}</div>
          <div className="muted" style={{ fontSize: 12 }}>ติดต่อกัน 5 ปี</div>
        </div>
        <div style={{ background: 'var(--bg)', borderRadius: 16, padding: 12 }}>
          <div style={{ fontSize: 13 }}>{data.pastOf || (profit ? 'กำไร' : 'ยอดขาย')}ที่ผ่านมาโตปีละ</div>
          <div className="num" style={{ fontSize: 28, fontWeight: 800 }}>{data.past === null ? '—' : gr(data.past)}</div>
          <div className="muted" style={{ fontSize: 12 }}>{data.past === null ? 'ข้อมูลไม่พอ' : `เฉลี่ย ${data.years} ปี`}</div>
        </div>
      </div>
      {data.peak && <p className="warn" style={{ margin: 0, fontSize: 13, lineHeight: 1.5 }}>กำไรตอนนี้สูงกว่าค่าเฉลี่ยหลายปีมาก ถ้ากำไรลดลงกลับไปเท่าเดิม ราคานี้จะไม่ได้ถูกอย่างที่เห็น</p>}
      {!profit && <p className="warn" style={{ margin: 0, fontSize: 13, lineHeight: 1.5 }}>บริษัทยังไม่มีกำไรให้คำนวณ จึงสมมติว่าอีก 5 ปีจะเหลือกำไร {Math.round(data.margin * 100)}% ของยอดขาย ซึ่งอาจไม่เกิดขึ้น</p>}
      <div className="num" style={{ fontSize: 13, lineHeight: 1.7 }}>
        {profit ? data.cases.map((c) => <div key={c.exit}>ถ้าอีก 5 ปีตลาดให้ P/E {c.exit} เท่า {c.g < 0 ? 'ลดได้ถึงปีละ' : 'ต้องโตปีละ'} <strong>{gr(Math.abs(c.g))}</strong></div>) : data.cases.map((c) => <div key={c.margin}>ถ้าเหลือกำไร {Math.round(c.margin * 100)}% ของยอดขาย ต้องโตปีละ <strong>{gr(c.g)}</strong></div>)}
      </div>
      <p className="source" style={{ margin: 0 }}>คิดย้อนจากราคาวันนี้ โดยตั้งเป้าผลตอบแทนปีละ 10% และ{profit ? '' : ' P/E 20 เท่า'} อีก 5 ปีข้างหน้า · ไม่รวมปันผลและการออกหุ้นเพิ่ม · เป็นการถามว่า “ต้องเชื่ออะไร” ไม่ใช่การทำนาย</p>
    </section>
  );
}
