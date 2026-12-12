/**
 * Theme-aware SkillSync wordmark + geometric mark.
 */
export function Logo({ collapsed = false, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
      <svg
        width="26"
        height="26"
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="2"
          y="2"
          width="24"
          height="24"
          rx="7"
          className="fill-surface-raised stroke-border"
          strokeWidth="1.5"
        />
        <path
          d="M9.5 17.5C9.5 14.5 12 13 14.5 13C17 13 18.5 11.5 18.5 9.5"
          className="stroke-accent-text"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <circle cx="9.5" cy="18" r="2.2" className="fill-foreground" />
        <circle cx="18.5" cy="9.5" r="2.2" className="fill-accent-text" />
      </svg>
      {!collapsed && (
        <span className="font-display text-lg font-bold tracking-tight text-foreground">
          SkillSync
        </span>
      )}
    </span>
  );
}
