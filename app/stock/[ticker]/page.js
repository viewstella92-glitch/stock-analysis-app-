import { MomentumCard } from '@/components/Momentum';
import Link from 'next/link';
import BottomNav from '@/components/BottomNav';
import LongChart from '@/components/LongChart';
import HoldCard from '@/components/HoldCard';
import AnswerCard, { Basics } from '@/components/AnswerCard';
import More from '@/components/More';
import { answer } from '@/lib/answer';
import { daysUntil } from '@/lib/home';
import BusinessStory from '@/components/BusinessStory';
import ReviewCard from '@/components/ReviewCard';
import OutlookCard, { Loader as OutlookLoader } from '@/components/OutlookCard';
import { getOutlook, outlookIsOld } from '@/lib/outlook';
import FearCard from '@/components/FearCard';
import { FEARS } from '@/lib/fears';
import FutureCard from '@/components/FutureCard';
import { buildStory } from '@/lib/story';
import { reviewQuarter } from '@/lib/review';
import { future } from '@/lib/future';
import { businessSigns, HOLD_TONE } from '@/lib/hold';
import ChartAnalysis from '@/components/ChartAnalysis';
import ReversalCard from '@/components/ReversalCard';
import ValueProof from '@/components/ValueProof';
import { HealthCard, ImpliedCard } from '@/components/Decision';
import { businessHealth } from '@/lib/business';
import StockTabs from '@/components/StockTabs';
import { CompanyCard, PlainCard, Terms } from '@/components/Understand';
import { getCompany, companyIsOld } from '@/lib/company';
import { plainNumbers } from '@/lib/plain';
import { getStock } from '@/lib/stocks';
import { getStockFacts } from '@/lib/facts';
import { getMetrics } from '@/lib/finnhub';
import { analyzeStock } from '@/lib/analyze';
import { computeAuto, impliedFor } from '@/lib/auto';
import { aiConfigured } from '@/lib/ai';
import NarrativeLoader from '@/components/NarrativeLoader';
import EarningsCard from '@/components/EarningsCard';
import { getEarningsInfo } from '@/lib/earnings';
import StockMenu from '@/components/StockMenu';
import Spark from '@/components/Spark';
import { tone, toneKey } from '@/lib/tone';
import { money, bigMoney, pct, thDate, thTime, thMonth, zoneStatus, quoteDay } from '@/lib/format';

export const dynamic = 'force-dynamic';

function exchangeLabel(x) {
  const u = x.toUpperCase();
  if (u.includes('NASDAQ')) return 'NASDAQ';
  if (u.includes('NEW YORK')) return 'NYSE';
  return x.split(' ')[0];
}

const STATUS = {
  wait: { label: 'รอ', bg: 'var(--yellow)' },
  pass: { label: 'ผ่าน', bg: 'var(--lime)' },
  fail: { label: 'ไม่ผ่าน', bg: 'var(--down-bg)' },
};

function Metric({ label, value, sub, subColor, bg, source }) {
  return (
    <div className="card-flat" style={{ background: bg || 'var(--surface)', borderRadius: 18, padding: 12, display: 'flex', flexDirection: 'column', gap: 2 }}>
      <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--ink-2)' }}>{label}</span>
      <span className="num" style={{ fontSize: 22, fontWeight: 800 }}>{value}</span>
      {sub && <span className="num" style={{ fontSize: 12, fontWeight: 600, color: subColor || 'var(--ink-2)' }}>{sub}</span>}
      {source && <span className="source">{source}</span>}
    </div>
  );
}

function ZoneBar({ zones, price }) {
  const list = ['bear', 'accumulate', 'base', 'bull'].map((k) => zones[k] && { k, ...zones[k] }).filter(Boolean);
  if (!list.length) return null;
  let lo = Math.min(...list.map((z) => z.low), price || Infinity);
  let hi = Math.max(...list.map((z) => z.high), price || 0);
  const span = hi - lo;
  lo -= span * 0.05;
  hi += span * 0.05;
  const pos = (v) => ((v - lo) / (hi - lo)) * 100;
  const color = { bear: '#ff8a7a', accumulate: '#d4ff4f', base: '#8fc7ff', bull: '#b9a6ff' };
  return (
    <div style={{ position: 'relative', height: 64 }} aria-hidden="true">
      <div style={{ position: 'absolute', left: 0, right: 0, top: 30, height: 14, borderRadius: 7, background: '#edeaf5', border: '2px solid var(--ink)' }} />
      {list.map((z) => (
        <div
          key={z.k}
          style={{
            position: 'absolute', left: `${pos(z.low)}%`, width: `${Math.max(2, pos(z.high) - pos(z.low))}%`,
            top: z.k === 'accumulate' ? 26 : 32, height: z.k === 'accumulate' ? 22 : 14, borderRadius: 6, background: color[z.k],
            border: z.k === 'accumulate' ? '2px solid var(--ink)' : 'none',
          }}
        />
      ))}
      {price && (
        <div style={{ position: 'absolute', left: `${pos(price)}%`, top: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', transform: 'translateX(-50%)' }}>
          <span className="num" style={{ fontSize: 11, fontWeight: 700, background: 'var(--ink)', color: '#fff', padding: '2px 8px', borderRadius: 8, whiteSpace: 'nowrap' }}>ตอนนี้ {money(price)}</span>
          <span style={{ width: 3, height: 40, background: 'var(--ink)' }} />
        </div>
      )}
    </div>
  );
}

// Supports/resistances from the price history, nearest first, like a trader's chart notes.
function SupportLadder({ levels, zone, price }) {
  const res = (levels.resistances || []).slice(0, 2).reverse();
  const sup = (levels.supports || []).slice(0, 4);
  const dist = (v) => `${v >= price ? '+' : '−'}${Math.abs(((v - price) / price) * 100).toFixed(1)}%`;
  const chip = { 'แข็งแรงมาก': 'var(--lime)', 'แข็งแรง': '#e9ffa6', 'ปานกลาง': 'var(--yellow)', 'อ่อน': '#edeaf5' };
  const Row = ({ l, kind }) => {
    const isZone = zone && kind === 'sup' && l.level >= zone.low - 0.01 && l.level <= zone.high + 0.01;
    return (
      <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '10px 12px', borderRadius: 14, background: isZone ? 'var(--lime)' : kind === 'res' ? 'var(--down-bg)' : 'var(--bg)', border: isZone ? '2px solid var(--ink)' : '2px solid transparent' }}>
        <div style={{ minWidth: 86 }}>
          <div className="num" style={{ fontSize: 17, fontWeight: 800 }}>{money(l.level)}</div>
          <div className="num muted" style={{ fontSize: 11 }}>{dist(l.level)}</div>
        </div>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ fontSize: 12, fontWeight: 700 }}>{kind === 'res' ? 'แนวต้าน' : isZone ? 'แนวรับ · โซนซื้อ' : 'แนวรับ'}</span>
            <span className="tag" style={{ background: chip[l.strength], border: '1.5px solid var(--ink)' }}>{l.strength}</span>
          </div>
          <span style={{ fontSize: 12, lineHeight: 1.45, color: 'var(--ink-2)' }}>{l.why}</span>
        </div>
      </div>
    );
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {res.map((l) => <Row key={'r' + l.level} l={l} kind="res" />)}
      <div className="num" style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 700 }}>
        <span style={{ flex: 1, height: 2, background: 'var(--ink)' }} />ราคาตอนนี้ {money(price)}<span style={{ flex: 1, height: 2, background: 'var(--ink)' }} />
      </div>
      {sup.length ? sup.map((l) => <Row key={'s' + l.level} l={l} kind="sup" />) : <p className="warn" style={{ margin: 0 }}>ไม่มีแนวรับใต้ราคาในรอบ 2 ปี</p>}
    </div>
  );
}

function RecoveryTimeline({ recovery, earningsDate }) {
  const now = new Date();
  const startY = now.getUTCFullYear();
  const startM = now.getUTCMonth();
  const [fy, fm] = recovery.from.split('-').map(Number);
  const [ty, tm] = recovery.to.split('-').map(Number);
  const idx = (y, m) => (y - startY) * 12 + (m - 1 - startM);
  const fromI = idx(fy, fm);
  const toI = idx(ty, tm);
  const count = Math.min(12, Math.max(toI + 1, 4));
  const eI = earningsDate ? idx(Number(earningsDate.slice(0, 4)), Number(earningsDate.slice(5, 7))) : -1;
  const cells = Array.from({ length: count }, (_, i) => ({
    i,
    m: thMonth(startM + i),
    band: i >= fromI && i <= toI,
    mark: i === 0 || i === eI,
  }));
  const monthsAway = [Math.max(0, fromI), Math.max(0, toI)];
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 26, fontWeight: 800 }}>
          {thMonth(fm - 1)} {fy !== ty ? fy : ''} – {thMonth(tm - 1)} {ty}
        </span>
        <span className="muted" style={{ fontSize: 13 }}>
          {toI < 0 ? 'เลยช่วงนี้แล้ว — ควรวิเคราะห์ใหม่' : `อีก ${monthsAway[0]}–${monthsAway[1]} เดือน`}
        </span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}>
        {cells.map((c) => (
          <div key={c.i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
            <div style={{ width: '100%', height: 14, background: c.band ? 'var(--lime)' : '#edeaf5', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {c.mark && <span style={{ width: 8, height: 8, borderRadius: 4, background: 'var(--ink)' }} />}
            </div>
            <span style={{ fontSize: 11, fontWeight: c.mark ? 700 : 400 }}>{c.m}</span>
          </div>
        ))}
      </div>
      <div className="muted" style={{ display: 'flex', gap: 12, fontSize: 11, flexWrap: 'wrap' }}>
        <span>● {thMonth(startM)} = ตอนนี้</span>
        {eI >= 0 && eI < count && <span>● {thDate(earningsDate, { year: false })} = วันประกาศงบ</span>}
        <span style={{ background: 'var(--lime)', color: 'var(--ink)', padding: '0 6px', borderRadius: 4 }}>ช่วงที่จะรู้ผล</span>
      </div>
    </>
  );
}

export default async function StockPage({ params, searchParams }) {
  const ticker = params.ticker.toUpperCase();
  const [stock, facts, earningsInfo, company, outlook] = await Promise.all([getStock(ticker).catch(() => null), getStockFacts(ticker), getEarningsInfo(ticker).catch(() => null), getCompany(ticker), getOutlook(ticker)]);
  // Automatic analysis is recomputed from the live data on every visit (and saved for the watchlist/alerts).
  const auto = stock ? (await analyzeStock(ticker, { stockRow: stock, facts }).catch(() => ({ auto: computeAuto(facts) }))).auto : computeAuto(facts);
  if (earningsInfo && earningsInfo.next && facts.earnings && facts.earnings.unconfirmed) earningsInfo.next.unconfirmed = true;
  const mine = stock && stock.analysis && stock.analysis.verdict ? stock.analysis : null;
  const view = searchParams && searchParams.view === 'mine' && mine ? 'mine' : 'auto';
  const a = view === 'mine' ? mine : auto || mine;
  const isAuto = Boolean(a && a.source === 'auto');
  const narrative = isAuto ? a.narrative : null;
  const q = facts.quote;
  const s = facts.sec;
  const price = q ? q.price : null;
  const status = a ? zoneStatus(price, a.zones) : null;
  const peers = mine && mine.peers ? await Promise.all(mine.peers.map(async (p) => ({ ...p, m: await getMetrics(p.ticker) }))) : [];

  // Is the analysis stale?
  const staleReasons = [];
  if (!isAuto && a && price && a.analyzedPrice && Math.abs(price - a.analyzedPrice) / a.analyzedPrice > 0.15) {
    staleReasons.push(`ราคาเปลี่ยนจากตอนวิเคราะห์ (${money(a.analyzedPrice)}) เกิน 15%`);
  }
  if (!isAuto && a && s && s.filed && a.analyzedAt && s.filed > a.analyzedAt) staleReasons.push(`มีงบใหม่ยื่นเมื่อ ${thDate(s.filed)} หลังวันที่วิเคราะห์`);

  const health = businessHealth(s && s.annual, facts.profile && facts.profile.industry);
  const implied = impliedFor(facts, auto);
  const signs = businessSigns(s, health, facts.profile && facts.profile.industry);
  const review = reviewQuarter(s, signs, facts.earningsHistory);

  const ans = isAuto ? answer(ticker, a, price) : null;
  const upcoming = isAuto && a.basis && a.basis.nextEarnings;
  const nextDay = upcoming && daysUntil(upcoming) >= 0 ? upcoming : null;
  const hold = isAuto ? a.hold : null;
  const topKey = hold ? HOLD_TONE[hold.k] : a && a.verdict;
  const quoteOld = q && q.time && Date.now() - new Date(q.time).getTime() > 4 * 86400000;
  const plan = a && a.plan;
  const rr = plan && plan.entry > plan.stop ? (plan.target - plan.entry) / (plan.entry - plan.stop) : null;

  return (
    <main className="screen">
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '20px 16px 4px' }}>
        <Link href="/" className="icon-btn" aria-label="กลับไปหน้ารายการ">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
        </Link>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 500, background: '#fff', border: '2px solid var(--ink)', padding: '6px 12px', borderRadius: 999 }}>
          <span style={{ width: 8, height: 8, borderRadius: 4, background: quoteOld || !q ? '#9c97b0' : '#12b76a' }} />
          <span>{q ? `ราคา ณ ${thTime(q.time)}` : 'ไม่มีข้อมูลราคา'}</span>
        </div>
        <StockMenu ticker={ticker} canRemove={Boolean(stock && !stock.fallback)} />
      </header>

      <section style={{ padding: '10px 20px 0', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12 }}>
        <div style={{ minWidth: 0 }}>
          <h1 style={{ margin: 0, fontSize: 28, fontWeight: 800, lineHeight: 1.2 }}>{ticker}</h1>
          <div className="muted" style={{ fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{(facts.profile && facts.profile.name) || (stock && stock.name) || ''}</div>
        </div>
        <div className="num" style={{ flex: 'none', textAlign: 'right' }}>
          <div style={{ fontSize: 28, fontWeight: 800, lineHeight: 1.2 }}>{money(price)}</div>
          {q && <div style={{ fontSize: 13, fontWeight: 600, color: q.change >= 0 ? 'var(--up-text)' : 'var(--down-text)' }}>{pct(q.changePct, 2)} {quoteDay(q.time)}</div>}
        </div>
      </section>
      {quoteOld && <p className="warn" style={{ margin: '8px 16px 0' }}>ราคาเก่ากว่า 4 วัน</p>}

      {!a && (
        <section className="card section">
          <h2 className="h3">ข้อมูลยังไม่พอสำหรับวิเคราะห์อัตโนมัติ</h2>
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>ยังดึงราคา หรือข้อมูลกำไรและช่วงราคา 52 สัปดาห์ของหุ้นนี้ไม่ได้ เขียนบทวิเคราะห์เองได้จากปุ่มด้านล่าง</p>
          <Link className="btn-primary" href={`/stock/${ticker}/edit`}>เขียนบทวิเคราะห์</Link>
        </section>
      )}

      {a && staleReasons.length > 0 && (
        <div className="warn" style={{ margin: '6px 16px 0' }}>
          บทวิเคราะห์อาจล้าสมัย: {staleReasons.join(' · ')} — <Link href={`/stock/${ticker}/edit`}>อัพเดต</Link>
        </div>
      )}

      {isAuto && <AnswerCard ticker={ticker} data={ans} next={nextDay} price={price} closes={facts.weeks || (facts.history || []).map((b) => b.close)} years={facts.weeks ? Math.max(1, Math.round(facts.weeks.length / 52)) : 2} />}

      {a && !isAuto && (
        <section id="verdict" className="section" style={{ marginTop: 16, padding: 16, borderRadius: 22, background: tone(topKey).soft, border: '2px solid var(--ink)', boxShadow: 'var(--shadow)', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
            <span aria-hidden="true" style={{ width: 44, height: 44, borderRadius: 22, background: tone(topKey).bg, border: '2px solid var(--ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none', fontSize: 22, fontWeight: 800 }}>
              {{ go: '✓', wait: '⏳', care: '!', calm: '–' }[toneKey(topKey)]}
            </span>
            <div>
              <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800, lineHeight: 1.25 }}>{hold ? hold.label : a.verdictLabel}</h2>
              {(hold ? hold.text : a.verdictSub) && <span style={{ fontSize: 14, lineHeight: 1.5 }}>{hold ? hold.text : a.verdictSub}</span>}
            </div>
          </div>
          {hold && s && s.newer && <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5 }}>⚠️ ตัดสินจากงบถึง {thDate(s.period)} บริษัทประกาศงบใหม่แล้วเมื่อ {thDate(s.newer)} แต่ยังไม่เข้าแอพ{FEARS[ticker] && FEARS[ticker].period > s.period ? <> ดู <a href="#fear">ตลาดกลัวอะไร</a></> : ''}</p>}
          {!hold && status && (
            <span className="num" style={{ fontSize: 13, fontWeight: 600 }}>{status === 'in' ? 'อยู่ที่แนวรับ' : status === 'below' ? 'หลุดแนวรับ' : 'แนวรับใกล้สุด'} ${a.zones.accumulate.low}–{a.zones.accumulate.high}</span>
          )}
          <details open={!isAuto}>
            <summary style={{ fontSize: 14, fontWeight: 700, cursor: 'pointer', padding: '6px 0' }}>{hold ? 'ดูราคา จังหวะ และที่มา' : 'ทำไมถึงตัดสินแบบนี้'}</summary>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 4 }}>
              {hold && <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}><strong>จังหวะราคา:</strong> {a.verdictLabel} · {a.verdictSub}{status ? ` · แนวรับใกล้สุด $${a.zones.accumulate.low}–${a.zones.accumulate.high}` : ''} ถ้าถือหลายปี ให้น้ำหนักเรื่องนี้น้อยสุด</p>}
              {a.summary && <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>{a.summary}</p>}
              {narrative && narrative.summary && <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}><strong>AI สรุป:</strong> {narrative.summary}</p>}
              {isAuto && (!narrative || !narrative.v || narrative.v < 2) && stock && aiConfigured() && <NarrativeLoader ticker={ticker} />}
              <span style={{ fontSize: 12, color: 'var(--ink-2)' }}>
                {a.confidence ? `ความมั่นใจ ${a.confidence} · ` : ''}{isAuto ? `คำนวณจากข้อมูลล่าสุด ${thTime(a.computedAt)}` : `วิเคราะห์เมื่อ ${thDate(a.analyzedAt)}${a.analyzedPrice ? ` ที่ราคา ${money(a.analyzedPrice)}` : ''}`}
              </span>
            </div>
          </details>
          {mine && auto && (
            <div style={{ display: 'flex', gap: 8 }}>
              <Link href={`/stock/${ticker}`} className={'chip' + (view === 'auto' ? ' active' : '')}>อัตโนมัติ</Link>
              <Link href={`/stock/${ticker}?view=mine`} className={'chip' + (view === 'mine' ? ' active' : '')}>บทวิเคราะห์ของฉัน</Link>
            </div>
          )}
        </section>
      )}

      {/* a stock that was just added starts reading right away, without opening the details */}
      {!(outlook && outlook.data) && stock && !stock.fallback && aiConfigured() && <OutlookLoader ticker={ticker} quiet />}
      <More open={!isAuto}>
      <StockTabs
        tabs={[
          { k: 'sum', label: 'สรุป', node: (<>
      <Basics data={ans} />
      {/* read by hand while still current; from the next report on, the app reads it itself */}
      {FEARS[ticker] && !(signs.period > FEARS[ticker].period) ? <FearCard data={FEARS[ticker]} /> : <OutlookCard ticker={ticker} data={outlook && outlook.data} old={outlookIsOld(outlook)} canLoad={Boolean(stock) && aiConfigured()} />}
      <HoldCard ticker={ticker} signs={signs} top={facts.history && facts.history.length >= 200 ? Math.max(...facts.history.map((b) => b.close)) : null} price={price} />
      {review && (
        <a href="#review" className="card num" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, margin: '16px 16px 0', padding: '14px 18px', textDecoration: 'none', fontSize: 14 }}>
          <span><strong style={{ fontSize: 16 }}>งบล่าสุด: ดีขึ้น {review.up} แย่ลง {review.down}</strong><br />{review.verdict}</span><span aria-hidden="true" style={{ fontSize: 20 }}>›</span>
        </a>
      )}
      {isAuto && (
        <section className="card section" style={{ gap: 8 }}>
          <h2 className="h3">กราฟและสรุปจาก AI</h2>
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}><strong>กราฟ:</strong> {a.verdictLabel} · {a.verdictSub}</p>
          {narrative && narrative.summary && <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}><strong>AI สรุป:</strong> {narrative.summary}</p>}
          {(!narrative || !narrative.v || narrative.v < 2) && stock && aiConfigured() && <NarrativeLoader ticker={ticker} />}
        </section>
      )}
          </>) },
          { k: 'know', label: 'ธุรกิจ', node: (<>
      <CompanyCard ticker={ticker} company={company} old={companyIsOld(company)} />
      <BusinessStory ticker={ticker} story={buildStory(s && s.annual10)} />
      <HealthCard health={health} />
      <PlainCard items={plainNumbers(facts)} annual={s && s.annual} />
      <Terms />
          </>) },
          { k: 'chart', label: 'กราฟ', node: (<>
      <LongChart ticker={ticker} history={facts.history} source={facts.historySource} levels={facts.levels} pattern={facts.chart && facts.chart.reversal ? facts.chart.reversal.pattern : null} />
      <MomentumCard ticker={ticker} />

      {facts.chart && facts.chart.reversal && <ReversalCard rev={facts.chart.reversal} />}
      {facts.chart && <ChartAnalysis chart={facts.chart} />}

      {isAuto && (
        <section id="zone" className="card section">
          <div className="section-head">
            <h2 className="h3">แนวรับ–แนวต้าน & โซนซื้อ</h2>
            <span className="tag tag-fact">จากกราฟราคาจริง</span>
          </div>
          {a.zones && a.zones.accumulate ? (
            <div className="sticker" style={{ textAlign: 'left', background: a.levels && a.levels.trend === 'down' ? 'var(--yellow)' : 'var(--sky)' }}>
              โซนซื้อ (แนวรับ) ${a.zones.accumulate.low}–{a.zones.accumulate.high} ({a.zones.accumulate.strength})
              <div style={{ fontSize: 12, fontWeight: 500, marginTop: 4 }}>{a.zones.accumulate.note}</div>
            </div>
          ) : (
            <p className="warn" style={{ margin: 0, fontSize: 13 }}>ยังไม่มีโซนซื้อ: {a.zoneNote || 'ข้อมูลไม่พอ'}</p>
          )}
          {a.levels && a.levels.trend && a.levels.trend !== 'unknown' && (
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '10px 12px', borderRadius: 14, background: a.levels.trend === 'up' ? 'var(--up-bg)' : a.levels.trend === 'down' ? 'var(--down-bg)' : 'var(--bg)' }}>
              <span style={{ fontSize: 22 }} aria-hidden="true">{a.levels.trend === 'up' ? '📈' : a.levels.trend === 'down' ? '📉' : '↔️'}</span>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <strong style={{ fontSize: 14 }}>แนวโน้ม: {a.levels.trend === 'up' ? 'ขาขึ้น' : a.levels.trend === 'down' ? 'ขาลง' : 'ไซด์เวย์ / ยังไม่ชัด'}</strong>
                <span style={{ fontSize: 12, color: 'var(--ink-2)', lineHeight: 1.4 }}>
                  {a.levels.trendWhy}{a.levels.trend === 'down' ? ' · แนวรับในขาลงหลุดง่ายกว่าปกติ' : ''}
                </span>
              </div>
            </div>
          )}
          {a.levels && <SupportLadder levels={a.levels} zone={a.zones && a.zones.accumulate} price={price} />}
          {a.zones && (a.zones.base || a.zones.bull) && (
            <div className="grid-2">
              {[['มูลค่าเหมาะสม (Base)', a.zones.base, 'var(--sky)'], ['ถ้าตลาดกลับมาชอบ (Bull)', a.zones.bull, 'var(--violet-soft)']].filter(([, z]) => z).map(([name, z, bg]) => (
                <div key={name} className="card-flat" style={{ borderRadius: 16, padding: 10, background: bg, display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <span style={{ fontSize: 12, fontWeight: 700 }}>{name}</span>
                  <span className="num" style={{ fontSize: 16, fontWeight: 800 }}>${z.low}–{z.high}</span>
                  {z.note && <span style={{ fontSize: 11, lineHeight: 1.4, color: 'var(--ink-2)' }}>{z.note}</span>}
                </div>
              ))}
            </div>
          )}
          {a.levels && (
            <p className="source" style={{ margin: 0 }}>
              วิธีหา: จุดกลับตัว (swing low/high) ในกราฟรายวัน 2 ปี จัดกลุ่มระดับที่ห่างกันไม่เกิน ~0.6 ATR · ยิ่งแตะบ่อย/เคยเป็นแนวต้าน/ตรงเส้นเฉลี่ย 50–200 วัน ยิ่งแข็งแรง · ATR {money(a.levels.atr)} · MA50 {money(a.levels.ma50)} · MA200 {money(a.levels.ma200)} · ข้อมูลถึง {thDate(a.levels.asOf)} ({a.levels.source})
            </p>
          )}
          <Link href={`/alerts?ticker=${ticker}`} className="btn-primary">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M6 8a6 6 0 1112 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10 21h4" /></svg>
            ตั้งแจ้งเตือนราคา
          </Link>
        </section>
      )}

      {!isAuto && a && a.zones && (
        <section id="zone" className="card section">
          <div className="section-head">
            <h2 className="h3">โซนราคา & เป้า 12 เดือน</h2>
            <span className="tag tag-opinion">{isAuto ? 'คำนวณจากสูตร' : 'ความเห็น'}</span>
          </div>
          <ZoneBar zones={a.zones} price={price} />
          <div className="grid-3">
            {[
              ['Bear', a.zones.bear, 'var(--down-bg)'],
              ['Base', a.zones.base, 'var(--sky)'],
              ['Bull', a.zones.bull, 'var(--violet-soft)'],
            ].filter(([, z]) => z).map(([name, z, bg]) => (
              <div key={name} className="card-flat" style={{ borderRadius: 16, padding: 10, background: bg, display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span style={{ fontSize: 12, fontWeight: 700 }}>{name}</span>
                <span className="num" style={{ fontSize: 16, fontWeight: 800 }}>${z.low}–{z.high}</span>
                {z.note && <span style={{ fontSize: 11, lineHeight: 1.4, color: 'var(--ink-2)' }}>{z.note}</span>}
              </div>
            ))}
          </div>
          {rr && (
            <div style={{ background: 'var(--bg)', borderRadius: 14, padding: '10px 12px', fontSize: 13, lineHeight: 1.5 }}>
              ซื้อ ${plan.entry} · ตัดขาดทุน ${plan.stop} · เป้า ${plan.target} = <b>Risk/Reward 1 : {rr.toFixed(1)}</b>
            </div>
          )}
          <Link href={`/alerts?ticker=${ticker}`} className="btn-primary">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M6 8a6 6 0 1112 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10 21h4" /></svg>
            ตั้งแจ้งเตือนราคา
          </Link>
        </section>
      )}

          </>) },
          { k: 'value', label: 'มูลค่า', node: (<>
      <FutureCard data={future({ pe: facts.pe && facts.pe.val, annual: s && s.annual, peak: implied && implied.peak })} weak={signs.status === 'bad'} />
      <ImpliedCard data={implied} />
      <ValueProof brief />
      {isAuto && a.checks && (
        <section id="checks" className="card section">
          <div className="section-head">
            <h2 className="h3">เช็คลิสต์พื้นฐาน</h2>
            <span className="tag tag-fact">ผ่าน {a.checks.filter((c) => c.ok === true).length}/{a.checks.filter((c) => c.ok !== null).length}</span>
          </div>
          <div>
            {a.checks.map((c) => (
              <div key={c.key} className="row-dash">
                <span aria-hidden="true" style={{ width: 26, height: 26, flex: 'none', borderRadius: 13, border: '2px solid var(--ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 13, background: c.ok === true ? 'var(--lime)' : c.ok === false ? 'var(--down-bg)' : '#edeaf5' }}>{c.ok === true ? '✓' : c.ok === false ? '✗' : '?'}</span>
                <span style={{ fontSize: 14, flex: 1 }}>{c.label}<span className="sr-only">{c.ok === true ? ' ผ่าน' : c.ok === false ? ' ไม่ผ่าน' : ' ไม่มีข้อมูล'}</span></span>
                <span className="num muted" style={{ fontSize: 13 }}>{c.value}</span>
              </div>
            ))}
          </div>
          <details>
            <summary style={{ fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>วิธีคิดมูลค่าเหมาะสมและคำตัดสิน</summary>
            <p style={{ margin: '8px 0 0', fontSize: 13, lineHeight: 1.6, color: 'var(--ink-2)' }}>
              {a.methodNote}. {a.zones && a.zones.accumulate && a.zones.accumulate.source === 'support' ? 'โซนสะสม = แนวรับจริงจากกราฟราคา (ไม่ได้มาจากสูตรมูลค่า)' : 'โซนสะสม = ต่ำกว่ามูลค่าเหมาะสม 15–30%'} · Base/Bull = 95–105% / 125–140% ของมูลค่าเหมาะสม · “ผ่านเงื่อนไข” เมื่อราคาต่ำกว่ามูลค่าตามสูตรอย่างน้อย 15% พื้นฐานผ่านอย่างน้อย 3 ข้อ ราคาอยู่ใกล้แนวรับ และไม่ใช่ขาลง · “ตัวเลขผ่าน” เมื่อราคาและพื้นฐานผ่าน แต่กราฟยังไม่ผ่าน · “กับดัก” เมื่อราคาถูกแต่ธุรกิจแย่ลง · “แพงตามสูตร” เมื่อราคาสูงกว่ามูลค่าเหมาะสมเกิน 20%
            </p>
          </details>
        </section>
      )}

      {isAuto && (a.multiple || a.peers) && (
        <section id="value" className="card section">
          <div className="section-head">
            <h2 className="h3">วัดมูลค่าแบบไหน</h2>
            {a.kind && <span className="tag tag-fact">{a.kind.label}</span>}
          </div>
          {a.multiple && (
            <div className="grid-2">
              <Metric label={`${a.multiple.name} ตอนนี้`} value={`${a.multiple.now}x`} source="คำนวณจากราคาล่าสุด" />
              <Metric label={`${a.multiple.name} เหมาะสม`} value={a.multiple.fair ? `${a.multiple.fair}x` : 'เป็นช่วง'} sub={a.fairRange ? `มูลค่า ${money(a.fairRange.low)}–${money(a.fairRange.high)}` : a.fair ? `มูลค่าเหมาะสม ${money(a.fair)}` : null} bg="var(--sky)" source="ดู “วิธีคิด” ด้านบน" />
            </div>
          )}
          {a.peers && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 14, fontWeight: 700, flex: 1 }}>เทียบบริษัทกลุ่มเดียวกัน</span>
                <span className="tag" style={{ fontWeight: 700, background: a.peers.label === 'ถูกกว่ากลุ่ม' ? 'var(--lime)' : a.peers.label === 'แพงกว่ากลุ่ม' ? 'var(--down-bg)' : '#edeaf5' }}>{a.peers.label}</span>
              </div>
              <div className="row-dash">
                <span style={{ fontSize: 14, fontWeight: 800, minWidth: 56 }}>{ticker}</span>
                <span className="muted" style={{ fontSize: 12, flex: 1 }}>หุ้นตัวนี้</span>
                <span className="num" style={{ fontSize: 14, fontWeight: 800 }}>{a.peers.name} {a.peers.self}x</span>
              </div>
              {a.peers.list.map((p) => (
                <Link key={p.symbol} href={`/stock/${p.symbol}`} className="row-dash" style={{ textDecoration: 'none' }}>
                  <span style={{ fontSize: 14, fontWeight: 700, minWidth: 56 }}>{p.symbol}</span>
                  <span className="muted" style={{ fontSize: 12, flex: 1 }} />
                  <span className="num" style={{ fontSize: 14 }}>{p.v}x</span>
                </Link>
              ))}
              <div className="row-dash">
                <span style={{ fontSize: 13, fontWeight: 700, flex: 1 }}>ค่ากลางของกลุ่ม ({a.peers.n} บริษัท)</span>
                <span className="num" style={{ fontSize: 14, fontWeight: 700 }}>{a.peers.median}x</span>
              </div>
              {a.peers.note && <p className="warn" style={{ margin: 0 }}>{a.peers.note}</p>}
              <span className="source">{a.peers.source} · ใช้เป็นข้อมูลประกอบ ไม่ได้นับในคำตัดสิน เพราะบริษัทในกลุ่มอาจทำธุรกิจต่างกันมาก</span>
            </div>
          )}
        </section>
      )}

      {isAuto && a.basis && a.basis.unconfirmedEarnings && (
        <p className="warn" style={{ margin: '20px 16px 0', fontSize: 13, lineHeight: 1.5 }}>
          วันงบรอบหน้ายังไม่ยืนยัน: ปฏิทินบอก {thDate(a.basis.unconfirmedEarnings)} ซึ่งห่างจากงบล่าสุดผิดปกติ น่าจะข้ามไปหนึ่งรอบ จึงยังไม่คำนวณช่วงรอพิสูจน์
        </p>
      )}
      {a && a.recovery && a.recovery.from && a.recovery.to && (
        <section id="recovery" className="card section">
          <div className="section-head">
            <h2 className="h3">{isAuto ? 'ช่วงรอพิสูจน์' : 'ช่วงที่คาดว่าจะฟื้นตัว'}</h2>
            <span className="tag tag-opinion">{isAuto ? 'อิงวันประกาศงบ · ไม่ใช่การทำนายราคา' : 'ความเห็น'}</span>
          </div>
          <RecoveryTimeline recovery={a.recovery} earningsDate={facts.earnings && facts.earnings.date} />
          {a.recovery.why && <p style={{ margin: 0, fontSize: 13, lineHeight: 1.6, color: 'var(--ink-2)' }}>{a.recovery.why}</p>}
          {a.recovery.conditions && a.recovery.conditions.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span style={{ fontSize: 13, fontWeight: 700 }}>{isAuto ? 'ต้องเห็นสิ่งเหล่านี้ก่อน…' : 'ราคาจะฟื้นได้ถ้า…'}</span>
              {a.recovery.conditions.map((c, i) => {
                const st = STATUS[c.status] || STATUS.wait;
                return (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 14, background: 'var(--bg)' }}>
                    <span style={{ fontSize: 14, lineHeight: 1.45, flex: 1 }}>{c.text}</span>
                    <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 999, background: st.bg, border: '2px solid var(--ink)', whiteSpace: 'nowrap' }}>{st.label}</span>
                  </div>
                );
              })}
            </div>
          )}
          {facts.earnings && (
            <span className="source">งบครั้งถัดไป: {thDate(facts.earnings.date)} (Finnhub){facts.earnings.revenueEstimate ? ` · คาดรายได้ ${bigMoney(facts.earnings.revenueEstimate)}` : ''}</span>
          )}
        </section>
      )}

      {!a && <p className="muted" style={{ margin: 20, fontSize: 14 }}>ข้อมูลยังไม่พอสำหรับประเมินมูลค่า</p>}
          </>) },
          { k: 'money', label: 'งบ/ข่าว', node: (<>
      <ReviewCard data={review} />
      {earningsInfo && (earningsInfo.next || earningsInfo.past.length > 0) && <EarningsCard ticker={ticker} info={earningsInfo} />}

      <section id="numbers" style={{ padding: '26px 16px 0', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="section-head" style={{ margin: '0 4px' }}>
          <h2 className="h3">ตัวเลขสำคัญ</h2>
          <span className="tag tag-fact">ข้อเท็จจริง{s && s.period ? ` · งวด ${thDate(s.period)}` : ''}</span>
        </div>
        {!s && <p className="warn" style={{ margin: 0 }}>ดึงงบจาก SEC ไม่ได้ (หุ้นนี้อาจไม่ได้ยื่นงบกับ SEC)</p>}
        {s && s.stale && <p className="warn" style={{ margin: 0 }}>งบไตรมาสล่าสุดยังไม่เข้าระบบ SEC ตัวเลขงบด้านล่างเป็นงวด {thDate(s.period)} ส่วน P/E และการวิเคราะห์ใช้ข้อมูล Finnhub ที่ใหม่กว่า</p>}
        <div className="grid-2">
          <Metric
            label="P/E ย้อนหลัง 12 เดือน"
            value={facts.pe ? `${facts.pe.val.toFixed(1)}x` : '—'}
            sub={facts.pe && facts.pe.check ? (facts.pe.check.ok ? `✓ ตรงกับ Finnhub (${facts.pe.check.other.toFixed(1)}x)` : `ต่างจาก Finnhub (${facts.pe.check.other.toFixed(1)}x)`) : null}
            subColor={facts.pe && facts.pe.check && !facts.pe.check.ok ? 'var(--down-text)' : 'var(--up-text)'}
            source={facts.pe ? facts.pe.source : null}
          />
          {s && s.revenue && <Metric label="รายได้ (ไตรมาส)" value={bigMoney(s.revenue.val)} sub={s.revenue.yoy !== null ? `${pct(s.revenue.yoy)} YoY` : null} subColor={s.revenue.yoy >= 0 ? 'var(--up-text)' : 'var(--down-text)'} bg={s.revenue.yoy >= 0 ? 'var(--up-bg)' : 'var(--down-bg)'} source={s.source} />}
          {s && s.netIncome && <Metric label="กำไรสุทธิ (ไตรมาส)" value={bigMoney(s.netIncome.val)} sub={s.netIncome.yoy !== null ? `${pct(s.netIncome.yoy)} YoY` : null} subColor={s.netIncome.yoy >= 0 ? 'var(--up-text)' : 'var(--down-text)'} bg={s.netIncome.yoy >= 0 ? 'var(--up-bg)' : 'var(--down-bg)'} source={s.source} />}
          {s && s.grossMargin && <Metric label="Gross Margin" value={`${s.grossMargin.pct.toFixed(1)}%`} source={s.source} />}
          {s && s.fcf && <Metric label="Free Cash Flow (ไตรมาส)" value={bigMoney(s.fcf.val)} sub={s.fcf.yoy !== null ? `${pct(s.fcf.yoy)} YoY` : null} subColor={s.fcf.yoy >= 0 ? 'var(--up-text)' : 'var(--down-text)'} source={`${s.source} · กระแสเงินสดดำเนินงาน − CapEx`} />}
          {s && s.cash && <Metric label={s.cash.includesSecurities ? 'เงินสด + หลักทรัพย์' : 'เงินสด'} value={bigMoney(s.cash.val)} sub={s.debt && !s.debt.notReported ? `หนี้ระยะยาว ${bigMoney(s.debt.val)}` : 'ไม่มีหนี้ระยะยาวในงบ'} source={`${s.source} · ณ ${thDate(s.cash.end)}`} />}
        </div>
        {s && <a className="source" href={s.url} target="_blank" rel="noreferrer">ดูงบต้นฉบับที่ SEC (ยื่นเมื่อ {thDate(s.filed)}) ↗</a>}

        {peers.length > 0 && (
          <div className="card-flat" style={{ padding: '4px 14px' }}>
            <div className="row-dash">
              <span style={{ fontSize: 14, fontWeight: 700, minWidth: 56 }}>{ticker}</span>
              <span className="muted" style={{ fontSize: 12, flex: 1 }}>หุ้นตัวนี้</span>
              <span className="num" style={{ fontSize: 14, fontWeight: 700 }}>P/E {facts.pe ? facts.pe.val.toFixed(1) + 'x' : '—'}</span>
            </div>
            {peers.map((p) => (
              <Link key={p.ticker} href={`/stock/${p.ticker}`} className="row-dash" style={{ textDecoration: 'none' }}>
                <span style={{ fontSize: 14, fontWeight: 700, minWidth: 56 }}>{p.ticker}</span>
                <span className="muted" style={{ fontSize: 12, flex: 1 }}>{p.note}</span>
                <span className="num" style={{ fontSize: 14, fontWeight: 700 }}>P/E {p.m && p.m.peTTM ? p.m.peTTM.toFixed(1) + 'x' : '—'}</span>
              </Link>
            ))}
            <p className="source" style={{ margin: '0 0 8px' }}>P/E หุ้นเทียบ: Finnhub</p>
          </div>
        )}
      </section>

      {a && ((a.reasons && a.reasons.length > 0) || (narrative && (narrative.whyDown.length || narrative.catalysts.length))) && (
        <section id="why" style={{ padding: '26px 16px 0', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="section-head" style={{ margin: '0 4px' }}>
            <h2 className="h3">ทำไมหุ้นร่วง & อะไรจะพลิก</h2>
            <span className="tag tag-opinion">{isAuto ? 'จากตัวเลขจริง' : 'ความเห็น'}</span>
          </div>
          {narrative && [...narrative.whyDown.map((t) => ({ type: 'down', ...(typeof t === 'string' ? { text: t } : t) })), ...narrative.catalysts.map((t) => ({ type: 'up', ...(typeof t === 'string' ? { text: t } : t) }))].map((r, i) => (
            <div key={'ai' + i} className="card-flat" style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '12px 14px' }}>
              <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                <span className="tag" style={{ fontWeight: 700, background: r.type === 'up' ? 'var(--lime)' : 'var(--down-bg)' }}>{r.type === 'up' ? 'อาจพลิกถ้า' : 'ความเสี่ยง'}</span>
                <span style={{ fontSize: 14, lineHeight: 1.5, flex: 1 }}>{r.text}</span>
                <span className="tag tag-opinion">AI</span>
              </div>
              {(r.news && r.news.length > 0) || r.data ? (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', paddingLeft: 2 }}>
                  {(r.news || []).map((k) => {
                    const n = narrative.news && narrative.news[k - 1];
                    return n ? (
                      <a key={k} href={n.url} target="_blank" rel="noreferrer" className="source" style={{ textDecoration: 'underline' }}>ข่าว {k}: {n.source} {n.date} ↗</a>
                    ) : null;
                  })}
                  {r.data && <span className="source">ที่มา: ตัวเลขในแอพ</span>}
                </div>
              ) : null}
            </div>
          ))}
          {(a.reasons || []).map((r, i) => (
            <div key={i} className="card-flat" style={{ display: 'flex', gap: 12, alignItems: 'flex-start', padding: '12px 14px' }}>
              <span className="tag" style={{ fontWeight: 700, background: r.type === 'up' ? 'var(--lime)' : 'var(--down-bg)' }}>{r.type === 'up' ? (isAuto ? 'จุดแข็ง' : 'จะพลิกถ้า') : isAuto ? 'จุดอ่อน' : 'ร่วงเพราะ'}</span>
              <span style={{ fontSize: 14, lineHeight: 1.5 }}>{r.text}</span>
            </div>
          ))}
          {narrative && narrative.news && narrative.news.length > 0 && (
            <div className="card-flat" style={{ padding: '10px 14px' }}>
              <span style={{ fontSize: 13, fontWeight: 700 }}>ข่าวที่ AI อ่าน (กดเพื่อตรวจเองได้)</span>
              {narrative.news.map((n, i) => (
                <a key={i} href={n.url} target="_blank" rel="noreferrer" className="row-dash" style={{ textDecoration: 'none', fontSize: 13, lineHeight: 1.45 }}>
                  <span className="muted" style={{ flex: 'none', fontSize: 11 }}>{narrative.v >= 2 ? `ข่าว ${i + 1} · ` : ''}{n.date}</span>
                  <span>{n.headline}</span>
                </a>
              ))}
              <p className="source" style={{ margin: '4px 0 0' }}>ข่าว: Finnhub · AI: {narrative.model} (ฟรี) · เขียนเมื่อ {thTime(narrative.generatedAt)}{narrative.dropped ? ` · ตัดประโยคที่มีตัวเลขไม่ตรงข้อมูลออก ${narrative.dropped} ข้อ` : ''}{narrative.unsourced ? ` · ตัดข้อที่ไม่บอกที่มาออก ${narrative.unsourced} ข้อ` : ''}</p>
            </div>
          )}
        </section>
      )}

      {a && a.sources && a.sources.length > 0 && (
        <section style={{ padding: '18px 20px 0', display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
          <span className="source">ที่มาของบทวิเคราะห์:</span>
          {a.sources.map((src, i) =>
            src.url ? (
              <a key={i} href={src.url} target="_blank" rel="noreferrer" className="tag" style={{ border: '1.5px solid var(--ink)', textDecoration: 'none' }}>{src.name}</a>
            ) : (
              <span key={i} className="tag" style={{ border: '1.5px solid var(--ink)' }}>{src.name}</span>
            )
          )}
        </section>
      )}
          </>) },
        ]}
      />
      </More>
      <p className="source" style={{ margin: '12px 20px 0' }}>ข้อมูลเพื่อประกอบการตัดสินใจ ไม่ใช่คำแนะนำการลงทุน</p>
      <BottomNav active="stocks" />
    </main>
  );
}
