import CompanyLoader from './CompanyLoader';
import { bigMoney, thDate, pct } from '@/lib/format';

function Evidence({ quote }) {
  return (
    <details>
      <summary className="source" style={{ cursor: 'pointer', padding: '4px 0' }}>ดูหลักฐานจากเอกสาร</summary>
      <span className="source" lang="en">“{quote}”</span>
    </details>
  );
}

function Points({ title, icon, items, bg }) {
  if (!items.length) return null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>{icon} {title}</h3>
      {items.map((x, i) => (
        <div key={i} style={{ background: bg, borderRadius: 14, padding: '10px 12px' }}>
          {x.name && <strong style={{ fontSize: 14, display: 'block' }}>{x.name}</strong>}
          <span style={{ fontSize: 14, lineHeight: 1.55 }}>{x.text}</span>
          <Evidence quote={x.quote} />
        </div>
      ))}
    </div>
  );
}

export function CompanyCard({ ticker, company, old }) {
  const d = company && company.data;
  return (
    <section id="company" className="card section">
      <div className="section-head">
        <h2 className="h3">บริษัทนี้ทำอะไร</h2>
        {d && <span className="tag tag-opinion">AI สรุปจากเอกสารจริง</span>}
      </div>
      {!d && <CompanyLoader ticker={ticker} />}
      {d && (
        <>
          <p style={{ margin: 0, fontSize: 16, lineHeight: 1.6, fontWeight: 600 }}>{d.what.text}</p>
          <Points icon="💰" title="หาเงินจากไหน" items={d.earns} bg="var(--up-bg)" />
          <Points icon="💪" title="จุดแข็งที่บริษัทบอก" items={d.edge} bg="var(--sky)" />
          <Points icon="🎚️" title="อะไรทำให้รายได้ขึ้นลง" items={d.drivers} bg="var(--violet-soft)" />
          <Points icon="⚠️" title="เสี่ยงตรงไหน" items={d.risks} bg="var(--down-bg)" />
          <p className="source" style={{ margin: 0 }}>
            สรุปจาก <a href={d.filing.url} target="_blank" rel="noreferrer">{d.filing.form} ที่บริษัทยื่นต่อ SEC เมื่อ {thDate(d.filing.filed)} ↗</a> · ทุกข้อต้องมีข้อความในเอกสารรองรับ{d.dropped ? ` (ตัดออก ${d.dropped} ข้อที่ไม่ผ่านการตรวจ)` : ''} · เหตุการณ์หลังวันนั้นดูที่ “งบ & ข่าว” · เป็นมุมที่บริษัทเล่าเอง และ AI อาจแปลความคลาดเคลื่อนได้
          </p>
          {old && <CompanyLoader ticker={ticker} quiet />}
        </>
      )}
    </section>
  );
}

export function PlainCard({ items, annual }) {
  const years = annual || [];
  const max = Math.max(1, ...years.map((y) => y.revenue));
  if (!items.length && years.length < 2) return null;
  const a = years[0];
  const b = years[years.length - 1];
  return (
    <section className="card section">
      <div className="section-head">
        <h2 className="h3">ตัวเลขแบบเห็นภาพ</h2>
        <span className="tag tag-fact">จากงบและราคาจริง</span>
      </div>
      {items.map((x) => (
        <div key={x.title} className="row-dash" style={{ alignItems: 'flex-start' }}>
          <span aria-hidden="true" style={{ fontSize: 22 }}>{x.icon}</span>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 13, fontWeight: 600 }}>{x.title}</div>
            <div className="num" style={{ fontSize: 22, fontWeight: 800, lineHeight: 1.25 }}>{x.big}</div>
            <div style={{ fontSize: 13, lineHeight: 1.5, color: 'var(--ink-2)' }}>{x.text}</div>
          </div>
        </div>
      ))}
      {years.length >= 2 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>บริษัทโตขึ้นไหม</h3>
          {years.map((y) => (
            <div key={y.end}>
              <div className="num" style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12 }}>
                <span><strong>ปีงบ {y.year}</strong> ขาย {bigMoney(y.revenue)}</span>
                {y.profit != null && <span style={{ fontWeight: 700, color: y.profit >= 0 ? 'var(--up-text)' : 'var(--down-text)' }}>{y.profit >= 0 ? 'กำไร' : 'ขาดทุน'} {bigMoney(Math.abs(y.profit))}</span>}
              </div>
              <div aria-hidden="true" style={{ height: 12, borderRadius: 999, background: '#edeaf5', overflow: 'hidden', marginTop: 3 }}>
                <span style={{ display: 'block', height: '100%', width: `${Math.max(1, (y.revenue / max) * 100)}%`, background: 'var(--violet)', borderRadius: 999 }} />
              </div>
            </div>
          ))}
          {a.revenue > 0 && <p className="source" style={{ margin: 0 }}>ยอดขายเปลี่ยน {pct((b.revenue / a.revenue - 1) * 100, 0)} ใน {years.length - 1} ปี · ปีงบนับตามวันปิดงบ (ล่าสุด {thDate(b.end)}) · ที่มา: SEC EDGAR</p>}
        </div>
      )}
    </section>
  );
}

function List({ title, items, bg, empty }) {
  return (
    <div style={{ background: bg, borderRadius: 14, padding: '10px 12px' }}>
      <strong style={{ fontSize: 14 }}>{title}</strong>
      {items.length ? <ul style={{ margin: '4px 0 0', paddingLeft: 18, fontSize: 14, lineHeight: 1.6 }}>{items.map((t) => <li key={t}>{t}</li>)}</ul> : <div style={{ fontSize: 13 }}>{empty}</div>}
    </div>
  );
}

export function BeforeBuying({ data }) {
  if (!data) return null;
  return (
    <section className="card section">
      <h2 className="h3">ก่อนกดซื้อ คิด 3 ข้อนี้</h2>
      <List title="1. อะไรทำให้น่าสนใจ" items={data.good} bg="var(--up-bg)" empty="ยังไม่เห็นจุดแข็งจากตัวเลข" />
      <List title="2. อะไรทำให้ไม่ควรซื้อ" items={data.bad} bg="var(--down-bg)" empty="ไม่เห็นจุดอ่อนจากตัวเลข แต่ไม่ได้แปลว่าไม่มี ดูความเสี่ยงของบริษัทด้านบนด้วย" />
      <List title="3. เห็นอะไรแล้วต้องกลับมาคิดใหม่" items={data.wrong} bg="var(--yellow)" empty="ข้อมูลไม่พอ" />
      {data.next && <p className="source" style={{ margin: 0 }}>งบรอบหน้า {thDate(data.next)} เป็นวันเช็คว่าที่คิดไว้ยังจริงไหม ราคามักแกว่งแรงช่วงนั้น</p>}
      <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55 }}>ถ้ายังเล่าเป็นคำพูดตัวเองไม่ได้ว่าบริษัทหาเงินจากอะไร แปลว่ายังไม่ต้องรีบซื้อ</p>
    </section>
  );
}

const TERMS = [
  ['EPS', 'กำไรของบริษัทหารด้วยจำนวนหุ้น คือกำไรต่อ 1 หุ้น'],
  ['P/E', 'ราคาหุ้นหารด้วยกำไรต่อหุ้น 20 เท่าแปลว่าจ่าย $20 เพื่อกำไรปีละ $1 เลขสูงมักแปลว่าตลาดหวังให้โต ไม่ได้แปลว่าแพงเสมอไป'],
  ['มูลค่าเหมาะสม', 'ราคาที่สูตรคิดว่าสมเหตุสมผลจากกำไรและประวัติของหุ้นเอง เป็นค่าประมาณ ไม่ใช่ราคาที่หุ้นต้องไปถึง'],
  ['Free Cash Flow', 'เงินสดที่เหลือจริงหลังจ่ายค่าดำเนินงานและลงทุนแล้ว บริษัทมีกำไรแต่เงินสดติดลบก็เป็นได้'],
  ['หุ้นวัฏจักร', 'ธุรกิจที่กำไรขึ้นลงเป็นรอบ เช่น ชิปหรือน้ำมัน ช่วงกำไรสูงสุดหุ้นมักดูถูกกว่าความจริง'],
  ['แนวรับ / แนวต้าน', 'ราคาที่เคยมีคนเข้ามาซื้อหรือขายมากจนราคากลับตัว หลุดหรือทะลุได้เสมอ'],
  ['RSI', 'วัดว่าราคาขึ้นหรือลงเร็วแค่ไหน ต่ำกว่า 30 คือขายมาก สูงกว่า 70 คือซื้อมาก'],
  ['MACD', 'เทียบแรงของราคาช่วงสั้นกับช่วงยาว ใช้ดูว่าแรงซื้อหรือแรงขายกำลังนำ'],
  ['Risk/Reward', 'ถ้าผิดเสียเท่าไร เทียบกับถ้าถูกได้เท่าไร 1 : 2 คือยอมเสีย $1 เพื่อลุ้น $2'],
];
export function Terms() {
  return (
    <section className="card section" style={{ gap: 4 }}>
      <h2 className="h3">คำที่เจอบ่อยในแอพ</h2>
      {TERMS.map(([t, d]) => (
        <details key={t} className="term">
          <summary>{t}</summary>
          <p>{d}</p>
        </details>
      ))}
    </section>
  );
}
