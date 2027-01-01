'use client';
import { useEffect, useState } from 'react';

// Four short pages instead of one very long one. Old links such as #earnings still land in the right place.
const HOME = { decision: 'sum', note: 'sum', company: 'know', story: 'know', review: 'money', future: 'value', health: 'know', implied: 'value', earnings: 'money', numbers: 'money', why: 'money', chart: 'chart', price: 'chart', momentum: 'chart', hold: 'sum', when: 'sum', fear: 'sum', reversal: 'chart', zone: 'chart', value: 'value', recovery: 'value', checks: 'value' };

export default function StockTabs({ tabs }) {
  const [on, setOn] = useState(tabs[0].k);
  useEffect(() => {
    const go = () => {
      const id = window.location.hash.slice(1);
      if (!HOME[id]) return;
      setOn(HOME[id]);
      setTimeout(() => { const el = document.getElementById(id); if (el) el.scrollIntoView(); }, 60);
    };
    go();
    window.addEventListener('hashchange', go);
    return () => window.removeEventListener('hashchange', go);
  }, []);
  function pick(k) {
    setOn(k);
    const bar = document.getElementById('stock-tabs');
    if (bar && bar.getBoundingClientRect().top <= 1) window.scrollTo({ top: bar.offsetTop, behavior: 'instant' });
  }
  function keys(e) {
    const i = tabs.findIndex((t) => t.k === on);
    const j = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : null;
    if (j === null || !tabs[j]) return;
    pick(tabs[j].k);
    document.getElementById('tab-' + tabs[j].k).focus();
  }
  return (
    <>
      <div id="stock-tabs" className="stock-tabs" role="tablist" aria-label="หมวดข้อมูล" onKeyDown={keys}>
        {tabs.map((t) => (
          <button key={t.k} id={'tab-' + t.k} role="tab" aria-selected={on === t.k} aria-controls={'panel-' + t.k} tabIndex={on === t.k ? 0 : -1} className={on === t.k ? 'on' : ''} onClick={() => pick(t.k)}>{t.label}</button>
        ))}
      </div>
      {tabs.map((t) => (
        <div key={t.k} id={'panel-' + t.k} role="tabpanel" aria-labelledby={'tab-' + t.k} hidden={on !== t.k}>{t.node}</div>
      ))}
    </>
  );
}
