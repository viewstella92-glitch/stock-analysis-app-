'use client';
import { useEffect, useState } from 'react';
import Bull from './Bull';
import Confetti from './Confetti';

const TH_M = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const TH_D = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัส', 'ศุกร์', 'เสาร์'];

function thaiWhen(iso) {
  const d = new Date(new Date(iso).toLocaleString('en-US', { timeZone: 'Asia/Bangkok' }));
  return `วัน${TH_D[d.getDay()]} ${d.getDate()} ${TH_M[d.getMonth()]} ≈ ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} น.`;
}
function money(v) {
  if (v === null || v === undefined) return '—';
  const a = Math.abs(v);
  if (a >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
  return `$${Number(v).toFixed(2)}`;
}
const sign = (v, d = 1) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(d)}%`;

function useCountdown(at) {
  const [now, setNow] = useState(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!at || now === null) return null;
  const ms = new Date(at).getTime() - now;
  if (ms <= 0) return { done: true };
  const s = Math.floor(ms / 1000);
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60, soon: ms < 86400000 };
}

function Tile({ v, label }) {
  return (
    <div style={{ flex: 1, background: '#2a2150', borderRadius: 14, padding: '8px 0', textAlign: 'center', border: '2px solid #000' }}>
      <div className="num" style={{ fontSize: 28, fontWeight: 800, color: 'var(--lime)', lineHeight: 1.1 }}>{String(v).padStart(2, '0')}</div>
      <div style={{ fontSize: 11, color: '#c9c3dd' }}>{label}</div>
    </div>
  );
}

export default function EarningsCard({ ticker, info }) {
  const { past, stats } = info;
  const skipped = info.next && info.next.unconfirmed ? info.next : null; // calendar probably missed a quarter
  const next = skipped ? null : info.next;
  const cd = useCountdown(next && next.at);
  const [guess, setGuess] = useState(info.guess);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const [fire, setFire] = useState(0);

  const resolved = guess && guess.result;
  const correct = resolved && guess.guess === guess.result;
  useEffect(() => {
    if (!correct) return;
    const key = `sa_reveal_${ticker}_${guess.report_date}`;
    try {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, '1');
    } catch {}
    setFire(Date.now());
  }, [correct, ticker, guess]);

  async function pick(g) {
    setSaving(g);
    setErr('');
    const res = await fetch('/api/earnings/guess', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ticker, guess: g }) }).catch(() => null);
    const d = res ? await res.json().catch(() => ({})) : {};
    setSaving(false);
    if (!res || !res.ok) return setErr(d.error || 'บันทึกไม่สำเร็จ');
    setGuess(d.guess);
  }

  // The bull's hype line, from the track record.
  let hype = null;
  if (stats.streak >= 2 && stats.streakKind === true) hype = `ชนะคาดติดกัน ${stats.streak} ไตรมาส 🔥 รอบนี้จะต่อสถิติได้ไหม?`;
  else if (stats.streak >= 2 && stats.streakKind === false) hype = `พลาดคาดมา ${stats.streak} รอบติด 😬 รอบนี้จะแก้มือได้ไหม?`;
  else if (stats.total) hype = `ชนะคาด ${stats.beats} จาก ${stats.total} ไตรมาสล่าสุด`;
  if (stats.avgMove !== null && stats.moveCount >= 2) hype = `${hype ? hype + ' · ' : ''}หลังงบราคามักขยับ ±${stats.avgMove.toFixed(1)}%`;
  const lastMove = past.find((e) => e.move !== null);
  if (lastMove && stats.moveCount === 1) hype = `${hype ? hype + ' · ' : ''}งบรอบที่แล้วราคา ${lastMove.move >= 0 ? 'ขึ้น' : 'ลง'} ${Math.abs(lastMove.move).toFixed(1)}%${lastMove.beat ? ' ทั้งที่ชนะคาด' : ''}`;

  const ordered = [...past].reverse(); // oldest → newest
  const lockedOrPast = cd && cd.done;

  return (
    <section id="earnings" className="card section">
      <div className="section-head">
        <h2 className="h3">📅 ฤดูงบ {ticker}</h2>
        <span className="tag tag-fact">Finnhub</span>
      </div>

      {next ? (
        <div style={{ background: 'var(--ink)', color: '#fff', borderRadius: 20, padding: 14, display: 'flex', flexDirection: 'column', gap: 10, border: '2px solid var(--ink)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
            <strong style={{ fontSize: 15 }}>งบ {next.label} {next.hour === 'amc' ? '🌙' : next.hour === 'bmo' ? '🌅' : '🕛'} {next.hourTh}</strong>
            {cd && cd.soon && !cd.done && <span className="changed-badge" style={{ color: 'var(--ink)' }}>🔥 ใกล้แล้ว!</span>}
          </div>
          {cd && !cd.done ? (
            <div style={{ display: 'flex', gap: 6 }} aria-label={`อีก ${cd.d} วัน ${cd.h} ชั่วโมง ${cd.m} นาที`}>
              <Tile v={cd.d} label="วัน" />
              <Tile v={cd.h} label="ชม." />
              <Tile v={cd.m} label="นาที" />
              <Tile v={cd.s} label="วินาที" />
            </div>
          ) : cd && cd.done ? (
            <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--yellow)' }}>⏳ งบออกแล้ว รอตัวเลขเข้าระบบ</div>
          ) : (
            <div style={{ height: 58 }} />
          )}
          <span style={{ fontSize: 12, color: '#d9d4ea' }}>{thaiWhen(next.at)} (เวลาไทย, ประมาณ)</span>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <span className="tag" style={{ background: 'var(--lime)', color: 'var(--ink)', fontSize: 12 }}>ตลาดคาด EPS {money(next.epsEstimate)}</span>
            {next.revenueEstimate ? <span className="tag" style={{ background: '#fff', color: 'var(--ink)', fontSize: 12 }}>รายได้ {money(next.revenueEstimate)}</span> : null}
          </div>
        </div>
      ) : (
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>{skipped ? 'วันงบรอบหน้ายังไม่ยืนยัน (ปฏิทินน่าจะข้ามไปหนึ่งรอบ) จะขึ้นเองเมื่อมีวันจริง' : 'ยังไม่มีวันประกาศงบครั้งถัดไป'}</p>
      )}

      {hype && (
        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
          <Bull mood={stats.streakKind === false && stats.streak >= 2 ? 'worried' : 'happy'} size={48} />
          <div className="bubble" style={{ flex: 1, fontSize: 14 }}>{hype}</div>
        </div>
      )}

      {/* Guess game */}
      {(next || guess) && (
        <div style={{ background: 'var(--bg)', borderRadius: 18, padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <strong style={{ fontSize: 15 }}>🎯 ทายผลงบรอบนี้</strong>
          {resolved ? (
            <div className="sticker" style={{ background: correct ? 'var(--lime)' : '#ffb3a7', textAlign: 'left' }}>
              {correct ? 'ทายถูก! 🎉' : 'พลาดไปนิด 😅'} งบ{guess.result === 'beat' ? 'ชนะคาด' : 'พลาดคาด'}
              {guess.eps_actual != null && (
                <div style={{ fontSize: 12, fontWeight: 500, marginTop: 4 }}>
                  EPS จริง ${Number(guess.eps_actual).toFixed(2)} vs คาด ${Number(guess.eps_estimate).toFixed(2)}
                  {guess.surprise_pct != null ? ` (${sign(Number(guess.surprise_pct))})` : ''} · คุณทาย{guess.guess === 'beat' ? 'ชนะคาด' : 'พลาดคาด'}
                </div>
              )}
            </div>
          ) : guess && guess.pending ? (
            <p style={{ margin: 0, fontSize: 14 }}>คุณทาย<b>{guess.guess === 'beat' ? 'ชนะคาด 👍' : 'พลาดคาด 😬'}</b> · งบออกแล้ว รอตัวเลขเข้าระบบ บูลจะแจ้งผลให้ ⏳</p>
          ) : lockedOrPast ? (
            <p style={{ margin: 0, fontSize: 13 }} className="muted">ปิดรับทายแล้ว</p>
          ) : (
            <>
              <div className="grid-2">
                {[
                  ['beat', '👍 ชนะคาด'],
                  ['miss', '😬 พลาดคาด'],
                ].map(([k, label]) => (
                  <button
                    key={k}
                    onClick={() => pick(k)}
                    disabled={Boolean(saving)}
                    className="btn-ghost"
                    style={{ height: 52, fontSize: 16, background: guess && guess.guess === k ? (k === 'beat' ? 'var(--lime)' : '#ffb3a7') : '#fff', boxShadow: guess && guess.guess === k ? '3px 3px 0 var(--ink)' : 'none' }}
                    aria-pressed={Boolean(guess && guess.guess === k)}
                  >
                    {saving === k ? '…' : label}
                  </button>
                ))}
              </div>
              <span className="source">
                {guess ? 'บูลจดไว้แล้ว! เปลี่ยนใจได้จนถึงเวลาประกาศงบ แล้วรอลุ้นพร้อมกัน' : 'ทายว่า EPS จะชนะหรือพลาดตัวเลขที่ตลาดคาด · บูลจะแจ้งผลเมื่องบออก'}
              </span>
            </>
          )}
          {err && <p className="warn" style={{ margin: 0 }}>{err}</p>}
        </div>
      )}

      {/* Report card */}
      {ordered.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <strong style={{ fontSize: 14 }}>สมุดพกงบ</strong>
            <span className="muted" style={{ fontSize: 12 }}>
              ชนะคาด {stats.beats}/{stats.total}
              {stats.moveCount >= 2 ? ` · ขึ้นหลังงบ ${stats.upAfter}/${stats.moveCount} ครั้ง` : ''}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
            {ordered.map((e, i) => (
              <div
                key={e.label + i}
                className="card-flat"
                style={{ flex: '0 0 92px', borderRadius: 16, padding: '10px 8px', textAlign: 'center', background: e.beat === null ? '#fff' : e.beat ? '#eaffb8' : 'var(--down-bg)', display: 'flex', flexDirection: 'column', gap: 3 }}
              >
                <span style={{ fontSize: 12, fontWeight: 700 }}>{e.label}</span>
                <span style={{ fontSize: 22 }} aria-label={e.beat ? 'ชนะคาด' : e.beat === false ? 'พลาดคาด' : 'ไม่มีตัวคาด'}>{e.beat === null ? '➖' : e.beat ? '✅' : '❌'}</span>
                {e.surprisePct !== null && <span className="num" style={{ fontSize: 12, fontWeight: 700 }}>{sign(e.surprisePct)}</span>}
                {e.move !== null && (
                  <span className="num" style={{ fontSize: 11, color: e.move >= 0 ? 'var(--up-text)' : 'var(--down-text)' }}>
                    ราคา {e.move >= 0 ? '▲' : '▼'}{Math.abs(e.move).toFixed(1)}%{e.estimatedDate ? '~' : ''}
                  </span>
                )}
              </div>
            ))}
          </div>
          <span className="source">
            % ใต้ ✅/❌ = EPS จริงต่างจากที่คาด · ราคา ▲▼ = ราคาวันแรกหลังงบ
            {past.some((e) => e.move === null) ? ' · การขยับของราคาแสดงเฉพาะรอบที่รู้วันประกาศงบจริง' : ''}
            {stats.biggest !== null && stats.moveCount >= 2 ? ` · ขยับแรงสุด ${sign(stats.biggest)}` : ''}
          </span>
        </div>
      )}
      <Confetti fire={fire} />
    </section>
  );
}
