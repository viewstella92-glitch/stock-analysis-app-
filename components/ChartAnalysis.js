import { thDate } from '@/lib/format';

const TONE = {
  up: { icon: '▲', bg: 'var(--up-bg)', color: 'var(--up-text)', name: 'ฝั่งขึ้น' },
  down: { icon: '▼', bg: 'var(--down-bg)', color: 'var(--down-text)', name: 'ฝั่งลง' },
  flat: { icon: '◆', bg: '#edeaf5', color: 'var(--muted)', name: 'กลางๆ' },
};
const HEAD = { up: 'var(--up-bg)', down: 'var(--down-bg)', turning: 'var(--yellow)', mixed: 'var(--sky)' };

function Waits({ title, items, bg }) {
  if (!items.length) return null;
  return (
    <div style={{ background: bg, borderRadius: 14, padding: '10px 12px' }}>
      <strong style={{ fontSize: 13 }}>{title}</strong>
      <ul style={{ margin: '4px 0 0', paddingLeft: 18, fontSize: 13, lineHeight: 1.55 }}>
        {items.map((t) => <li key={t}>{t}</li>)}
      </ul>
    </div>
  );
}

// What the chart says, signal by signal, with how each one worked on this stock before.
export default function ChartAnalysis({ chart }) {
  const count = (t) => chart.signals.filter((s) => s.tone === t).length;
  return (
    <section id="chart" className="card section">
      <div className="section-head">
        <h2 className="h3">อ่านกราฟให้</h2>
        <span className="tag tag-fact">จากกราฟราคาจริง</span>
      </div>
      <div className="sticker" style={{ textAlign: 'left', background: HEAD[chart.bias], fontSize: 17 }}>{chart.label}</div>
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 700 }}>
          <span style={{ color: 'var(--up-text)' }}>ฝั่งขึ้น {count('up')}</span>
          <span className="muted">กลางๆ {count('flat')}</span>
          <span style={{ color: 'var(--down-text)' }}>ฝั่งลง {count('down')}</span>
        </div>
        <div aria-hidden="true" style={{ display: 'flex', height: 12, marginTop: 4, borderRadius: 999, overflow: 'hidden', border: '1.5px solid var(--ink)' }}>
          <span style={{ flex: count('up'), background: '#12b76a' }} />
          <span style={{ flex: count('flat'), background: '#dcd6ea' }} />
          <span style={{ flex: count('down'), background: '#ff8a7a' }} />
        </div>
      </div>
      <div>
        {chart.signals.map((s) => {
          const t = TONE[s.tone];
          return (
            <div key={s.key} className="row-dash" style={{ alignItems: 'flex-start' }}>
              <span aria-hidden="true" style={{ width: 26, height: 26, flex: 'none', borderRadius: 13, background: t.bg, color: t.color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12 }}>{t.icon}</span>
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span style={{ fontSize: 14, fontWeight: 700 }}>{s.label}<span className="sr-only"> ({t.name})</span></span>
                <span style={{ fontSize: 12, lineHeight: 1.45, color: 'var(--ink-2)' }}>{s.detail}</span>
                {s.record && (
                  <span className="source">
                    สถิติหุ้นตัวนี้ (ย้อนหลังไม่เกิน 2 ปี): เกิด {s.record.n} ครั้ง อีก 1 เดือนราคาขึ้น {s.record.up} ครั้ง เฉลี่ย {s.record.avg >= 0 ? '+' : '−'}{Math.abs(s.record.avg)}% (ซื้อวันไหนก็ได้ ขึ้น {s.record.baseUpPct}%){s.record.n < 5 ? ' · ตัวอย่างน้อย ใช้ดูคร่าวๆ' : ''}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <Waits title="กราฟจะดีขึ้นถ้า" items={chart.better} bg="var(--up-bg)" />
      <Waits title="กราฟจะแย่ลงถ้า" items={chart.worse} bg="var(--down-bg)" />
      <p className="source" style={{ margin: 0 }}>คำนวณจากวันที่ตลาดปิดแล้ว ถึง {thDate(chart.asOf)} · จำนวนสัญญาณไม่ใช่โอกาสที่ราคาจะขึ้น และแต่ละสัญญาณสำคัญไม่เท่ากัน · ใช้ดูจังหวะ ไม่ได้นับในคำตัดสินด้านบน</p>
    </section>
  );
}
