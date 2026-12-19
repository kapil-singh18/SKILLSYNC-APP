import { useId } from 'react';

const SIZE_MAP = {
  sm: { icon: 24, text: 'text-[1.05rem]', gap: 'gap-2', stackedGap: 'gap-1.5' },
  md: { icon: 32, text: 'text-[1.25rem]', gap: 'gap-2.5', stackedGap: 'gap-2' },
  lg: { icon: 60, text: 'text-[2.1rem]', gap: 'gap-3.5', stackedGap: 'gap-3' },
};

/**
 * Single SkillSync brand logo component.
 * Renders a tilted orbital globe built from tapered filled SVG arcs (no gradients).
 * Automatically uses the simplified 5-arc mark below 32px so it remains legible at 16px+.
 *
 * Variants:
 * - "inline": mark left, wordmark right (headers, footers, expanded sidebar)
 * - "stacked": mark above wordmark (auth pages, splash, 404, error boundary)
 * - "mark": orbital globe mark only (collapsed sidebar, compact slots)
 */
export function Logo({
  variant,
  size = 'md',
  markSize,
  collapsed = false,
  className = '',
}) {
  const clipId = useId();
  const resolvedVariant = variant || (collapsed ? 'mark' : 'inline');
  const preset = SIZE_MAP[size] || SIZE_MAP.md;
  const iconPx = typeof markSize === 'number' ? markSize : preset.icon;
  const useSimplified = iconPx < 32;
  const showWordmark = resolvedVariant !== 'mark';
  const isStacked = resolvedVariant === 'stacked';

  return (
    <span
      role="img"
      aria-label="SkillSync"
      data-logo-variant={resolvedVariant}
      data-logo-simplified={useSimplified ? 'true' : 'false'}
      className={`inline-flex items-center justify-center select-none whitespace-nowrap shrink-0 ${
        isStacked ? `flex-col ${preset.stackedGap}` : preset.gap
      } ${className}`}
    >
      <svg
        width={iconPx}
        height={iconPx}
        viewBox="0 0 100 100"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <clipPath id={clipId}>
            <circle cx="50" cy="50" r="44" />
          </clipPath>
        </defs>
        <g clipPath={`url(#${clipId})`}>
          <g transform="rotate(-20 50 50)">
            {useSimplified ? (
              <>
                {/* Simplified 5-arc mark for < 32px legibility */}
                <path
                  fill="var(--logo-deep)"
                  opacity="0.55"
                  d="M12 31 C30 19, 70 19, 88 31 C70 25, 30 25, 12 31 Z"
                />
                <path
                  fill="var(--logo-light)"
                  opacity="0.96"
                  d="M7 42 C28 24, 72 24, 93 42 C72 34, 28 34, 7 42 Z"
                />
                <path
                  fill="var(--logo-deep)"
                  opacity="0.88"
                  d="M6 54 C28 36, 72 36, 94 54 C72 47, 28 47, 6 54 Z"
                />
                <path
                  fill="var(--logo-light)"
                  opacity="0.98"
                  d="M8 67 C29 50, 71 50, 92 67 C71 60, 29 60, 8 67 Z"
                />
                <path
                  fill="var(--logo-deep)"
                  opacity="0.72"
                  d="M15 79 C32 66, 68 66, 85 79 C68 74, 32 74, 15 79 Z"
                />
              </>
            ) : (
              <>
                {/* Back receding orbital arcs (opacity steps, no gradients) */}
                <ellipse
                  cx="50"
                  cy="24"
                  rx="24"
                  ry="8.5"
                  stroke="var(--logo-deep)"
                  strokeWidth="1.2"
                  strokeDasharray="6 5"
                  opacity="0.4"
                />
                <path
                  fill="var(--logo-deep)"
                  opacity="0.42"
                  d="M21 26 C35 12, 65 12, 79 26 C64 17, 36 17, 21 26 Z"
                />
                <path
                  fill="var(--logo-deep)"
                  opacity="0.52"
                  d="M11 40 C28 20, 72 20, 89 40 C70 28, 30 28, 11 40 Z"
                />
                <path
                  fill="var(--logo-deep)"
                  opacity="0.48"
                  d="M9 56 C27 36, 73 36, 91 56 C71 45, 29 45, 9 56 Z"
                />
                <ellipse
                  cx="50"
                  cy="63"
                  rx="39"
                  ry="14"
                  stroke="var(--logo-light)"
                  strokeWidth="1.15"
                  strokeDasharray="8 6"
                  opacity="0.38"
                />
                <path
                  fill="var(--logo-deep)"
                  opacity="0.58"
                  d="M16 74 C32 58, 68 58, 84 74 C66 66, 34 66, 16 74 Z"
                />
                {/* Foreground tapered brush-like orbital stripes (9 total filled arcs) */}
                <path
                  fill="var(--logo-light)"
                  opacity="0.94"
                  d="M24 22 C37 11, 63 11, 76 22 C65 14, 35 14, 24 22 Z"
                />
                <path
                  fill="var(--logo-light)"
                  opacity="0.98"
                  d="M10 35 C29 19, 71 19, 90 35 C72 26, 28 26, 10 35 Z"
                />
                <path
                  fill="var(--logo-deep)"
                  opacity="0.86"
                  d="M6 48 C27 31, 73 31, 94 48 C74 39, 26 39, 6 48 Z"
                />
                <path
                  fill="var(--logo-light)"
                  opacity="1"
                  d="M7 61 C28 45, 72 45, 93 61 C72 54, 28 54, 7 61 Z"
                />
                <path
                  fill="var(--logo-deep)"
                  opacity="0.9"
                  d="M14 75 C32 61, 68 61, 86 75 C67 69, 33 69, 14 75 Z"
                />
                <path
                  fill="var(--logo-light)"
                  opacity="0.92"
                  d="M24 85 C38 76, 62 76, 76 85 C62 81, 38 81, 24 85 Z"
                />
                {/* Fine orbital rim arc */}
                <ellipse
                  cx="50"
                  cy="50"
                  rx="43"
                  ry="43"
                  stroke="var(--logo-light)"
                  strokeWidth="1"
                  strokeDasharray="18 14 6 12"
                  opacity="0.45"
                />
              </>
            )}
          </g>
        </g>
      </svg>

      {showWordmark && (
        <span
          className={`font-wordmark font-medium tracking-[0.01em] leading-none text-foreground ${preset.text}`}
        >
          SkillSync
        </span>
      )}
    </span>
  );
}

export default Logo;
