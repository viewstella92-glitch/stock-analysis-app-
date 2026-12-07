// The bull mascot. mood: happy | worried | neutral | party
const BADGE = { happy: '👍', worried: '😰', party: '🎉', neutral: null };

export default function Bull({ mood = 'neutral', size = 56, badge, className = '', onClick, label = 'น้องบูล' }) {
  const b = badge === undefined ? BADGE[mood] : badge;
  return (
    <span
      className={`bull bull-${mood} ${className}`}
      style={{ width: size, height: size, fontSize: size, cursor: onClick ? 'pointer' : undefined }}
      onClick={onClick}
      role={onClick ? 'button' : 'img'}
      aria-label={label}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/bull.png" alt="" draggable="false" />
      {b && <span className="bull-badge" aria-hidden="true">{b}</span>}
    </span>
  );
}
