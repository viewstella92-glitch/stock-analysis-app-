// One colour language everywhere: green = passed every check (worth studying, not a buy signal), yellow = wait and see, red = be careful, grey = nothing special.
const MAP = { opportunity: 'go', watch: 'wait', expensive: 'care', trap: 'care', wait: 'care' };
export const TONES = {
  go: { bg: 'var(--lime)', soft: 'var(--lime)' },
  wait: { bg: 'var(--yellow)', soft: '#fff6cc' },
  care: { bg: '#ffb3a7', soft: 'var(--down-bg)' },
  calm: { bg: '#edeaf5', soft: '#fff' },
};
export const toneKey = (verdict) => MAP[verdict] || 'calm';
export const tone = (verdict) => TONES[toneKey(verdict)];
