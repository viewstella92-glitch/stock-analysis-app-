// Keeps the verdict from flipping back and forth when a price sits right on a threshold.
// A new verdict must show up after the close on 2 different trading days before it replaces the old one.
// Exception: a broken support ("wait") is a risk warning, so it applies immediately.
export function tradingDay(quoteTime) {
  const d = quoteTime ? new Date(quoteTime) : new Date();
  return d.toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
}

// auto: fresh result (modified in place). prev: saved result. nightly: true only in the after-close job.
// Returns { changed, from } — whether the owner should be told, compared with what she was last told.
export function settleVerdict(auto, prev, { nightly = false, day }) {
  const now = { verdict: auto.verdict, label: auto.verdictLabel };
  auto.pending = null;
  if (!prev || !prev.verdict || prev.v !== auto.v) {
    auto.announced = now; // first analysis, or the method itself changed: nothing to announce
    return { changed: false, from: null };
  }
  const told = prev.announced || { verdict: prev.verdict, label: prev.verdictLabel };
  if (auto.verdict !== prev.verdict && auto.verdict !== 'wait') {
    const p = prev.pending && prev.pending.verdict === auto.verdict ? prev.pending : { ...now, day: null };
    const confirmed = nightly && p.day && p.day < day;
    if (!confirmed) {
      auto.pending = { ...p, label: now.label, day: p.day || (nightly ? day : null) };
      auto.verdict = prev.verdict;
      auto.verdictLabel = prev.verdictLabel;
      auto.verdictSub = prev.verdictSub;
    }
  }
  const changed = nightly && told.verdict !== auto.verdict;
  auto.announced = changed ? { verdict: auto.verdict, label: auto.verdictLabel } : told;
  return { changed, from: told.label };
}
