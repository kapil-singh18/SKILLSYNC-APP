/**
 * Circular SVG fit score indicator using SkillSync design tokens.
 */
export function FitRing({
  score,
  confidence = 'medium',
  size = 52,
  showLabel = true,
  className = '',
}) {
  const hasScore = typeof score === 'number' && Number.isFinite(score);
  const clamped = hasScore ? Math.min(100, Math.max(0, Math.round(score))) : 0;

  const strokeWidth = 4;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = hasScore
    ? circumference - (clamped / 100) * circumference
    : circumference;

  let toneClass = 'text-muted';
  if (hasScore) {
    if (clamped >= 70) toneClass = 'text-success-foreground';
    else if (clamped >= 45) toneClass = 'text-accent-text';
    else toneClass = 'text-warning-foreground';
  }

  return (
    <div
      className={`inline-flex flex-col items-center gap-0.5 shrink-0 ${className}`}
      aria-label={
        hasScore
          ? `Fit score ${clamped} percent${confidence === 'low' ? ', low confidence' : ''}`
          : 'Fit score unavailable'
      }
    >
      <div
        className="relative inline-flex items-center justify-center"
        style={{ width: size, height: size }}
      >
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90"
          aria-hidden="true"
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            className="text-border"
          />
          {hasScore && (
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke="currentColor"
              strokeWidth={strokeWidth}
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
              className={`${toneClass} transition-all duration-200`}
            />
          )}
        </svg>
        <span
          className={`absolute text-xs font-mono tabular-nums font-semibold ${
            hasScore ? 'text-foreground' : 'text-muted'
          }`}
        >
          {hasScore ? `${clamped}%` : '—'}
        </span>
      </div>
      {showLabel && (
        <span className="text-[11px] text-muted leading-none">
          {!hasScore
            ? 'No profile'
            : confidence === 'low'
              ? 'Low conf.'
              : 'Fit'}
        </span>
      )}
    </div>
  );
}
