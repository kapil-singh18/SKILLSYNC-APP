import {
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Compass,
  FileText,
  FolderKanban,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { Avatar, Badge, ProgressBar } from '../../components/ui';

function ProgressRing({ value = 0, size = 44, stroke = 4, label = '' }) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, value));
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--color-border)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--color-accent)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <span className="absolute text-[10px] font-mono font-semibold text-foreground tabular-nums">
        {label || `${clamped}%`}
      </span>
    </div>
  );
}

/**
 * Icon-led design-system preview artwork for persona "Get started" cards.
 * Uses design tokens exclusively (no hex colors, no external images).
 */
export function PersonaCardVisual({ visualType, tone = 'accent' }) {
  const backdropClass =
    tone === 'amber'
      ? 'bg-studio-amber/12'
      : tone === 'indigo'
        ? 'bg-studio-indigo/12'
        : 'bg-accent-subtle/60';

  return (
    <div
      aria-hidden="true"
      className={`relative w-full aspect-[16/10] rounded-lg overflow-hidden border border-border-subtle ${backdropClass} flex items-center justify-center p-4 sm:p-5`}
    >
      {visualType === 'assessment' && (
        <div className="w-full max-w-[232px] rounded-lg bg-surface-raised border border-border p-3.5 shadow-sm flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="h-7 w-7 rounded-md bg-accent-subtle text-accent-text flex items-center justify-center shrink-0">
                <ShieldCheck className="h-4 w-4" />
              </span>
              <span className="text-xs font-semibold text-foreground">
                Skill check
              </span>
            </div>
            <Badge variant="success" className="text-[10px] px-1.5 py-0.5">
              Verified
            </Badge>
          </div>
          <ProgressBar value={86} />
          <div className="flex items-center justify-between text-[11px] text-muted">
            <span>Timed assessment</span>
            <span className="font-mono text-foreground tabular-nums">86%</span>
          </div>
        </div>
      )}

      {visualType === 'roadmap' && (
        <div className="w-full max-w-[232px] rounded-lg bg-surface-raised border border-border p-3.5 shadow-sm flex flex-col gap-2.5">
          {[
            { label: 'Core foundations', state: 'done' },
            { label: 'Applied patterns', state: 'current' },
            { label: 'Capstone review', state: 'upcoming' },
          ].map((step, idx) => (
            <div key={step.label} className="relative flex items-center gap-2.5">
              {idx < 2 && (
                <span
                  className={`absolute left-[9px] top-5 h-3 w-px ${
                    step.state === 'done' ? 'bg-success' : 'bg-border'
                  }`}
                />
              )}
              <span
                className={`h-5 w-5 rounded-full flex items-center justify-center shrink-0 border ${
                  step.state === 'done'
                    ? 'bg-success-subtle border-success/40 text-success-foreground'
                    : step.state === 'current'
                      ? 'bg-accent-subtle border-accent/50 text-accent-text'
                      : 'bg-surface border-border text-muted'
                }`}
              >
                {step.state === 'done' ? (
                  <CheckCircle2 className="h-3 w-3" />
                ) : (
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      step.state === 'current' ? 'bg-accent' : 'bg-muted/50'
                    }`}
                  />
                )}
              </span>
              <span
                className={`text-xs truncate flex-1 ${
                  step.state === 'current'
                    ? 'font-semibold text-foreground'
                    : 'text-muted'
                }`}
              >
                {step.label}
              </span>
            </div>
          ))}
        </div>
      )}

      {visualType === 'room' && (
        <div className="w-full max-w-[236px] flex items-center justify-center gap-2.5">
          <div className="relative flex flex-col gap-1.5 shrink-0">
            <div className="rounded-lg rounded-bl-sm bg-surface-raised border border-border px-2.5 py-2 shadow-sm flex items-center gap-1.5">
              <MessageSquare className="h-3.5 w-3.5 text-accent-text shrink-0" />
              <span className="text-[10px] font-medium text-foreground">
                Study chat
              </span>
            </div>
            <div className="rounded-lg rounded-br-sm bg-accent-subtle border border-accent/30 px-2.5 py-1.5 shadow-sm ml-3 flex items-center gap-1">
              <span className="text-[10px] font-medium text-accent-text">
                Shipped!
              </span>
            </div>
          </div>

          <div className="flex-1 rounded-lg bg-surface-raised border border-border p-2 shadow-sm grid grid-cols-3 gap-1">
            {['bg-muted/25', 'bg-accent/50', 'bg-success/50'].map((bar, i) => (
              <div
                key={i}
                className="rounded-sm bg-surface border border-border-subtle p-1 flex flex-col gap-1"
              >
                <span className={`h-1.5 w-full rounded-full ${bar}`} />
                <span className="h-3 rounded-sm bg-surface-raised border border-border-subtle" />
              </div>
            ))}
          </div>
        </div>
      )}

      {visualType === 'matching' && (
        <div className="w-full max-w-[232px] rounded-lg bg-surface-raised border border-border p-3.5 shadow-sm flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="h-7 w-7 rounded-full bg-accent-subtle text-accent-text flex items-center justify-center shrink-0">
                <Users className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-foreground truncate">
                  Peer match
                </div>
                <div className="text-[10px] text-muted truncate">
                  Shared skills &amp; hours
                </div>
              </div>
            </div>
            <ProgressRing value={92} size={36} stroke={3.5} />
          </div>
          <div className="flex items-center gap-1.5 text-[10px] text-accent-text">
            <Sparkles className="h-3 w-3 shrink-0" />
            <span className="truncate">Clear match explanation</span>
          </div>
        </div>
      )}

      {visualType === 'sessions' && (
        <div className="w-full max-w-[232px] rounded-lg bg-surface-raised border border-border p-3.5 shadow-sm flex flex-col gap-2.5">
          <div className="flex items-center gap-2">
            <span className="h-7 w-7 rounded-md bg-studio-amber/20 text-foreground flex items-center justify-center shrink-0">
              <CalendarClock className="h-4 w-4" />
            </span>
            <div>
              <div className="text-xs font-semibold text-foreground">
                1-on-1 Session
              </div>
              <div className="text-[10px] text-muted">Timezone-aware slots</div>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {['10:00', '14:30', '17:00'].map((slot, i) => (
              <span
                key={slot}
                className={`text-center text-[10px] font-mono py-1 rounded-sm border ${
                  i === 1
                    ? 'bg-accent-subtle border-accent/40 text-accent-text font-semibold'
                    : 'bg-surface border-border-subtle text-muted'
                }`}
              >
                {slot}
              </span>
            ))}
          </div>
        </div>
      )}

      {visualType === 'opportunities' && (
        <div className="w-full max-w-[232px] rounded-lg bg-surface-raised border border-border p-3.5 shadow-sm flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="h-7 w-7 rounded-md bg-studio-indigo/20 text-foreground flex items-center justify-center shrink-0">
                <Compass className="h-4 w-4" />
              </span>
              <span className="text-xs font-semibold text-foreground">
                Internship role
              </span>
            </div>
            <Badge variant="accent" className="text-[10px] px-1.5 py-0.5">
              Open
            </Badge>
          </div>
          <div className="flex items-center justify-between text-[11px] text-muted pt-1 border-t border-border-subtle">
            <span>Mentor posted</span>
            <span>Direct review</span>
          </div>
        </div>
      )}

      {visualType === 'resume' && (
        <div className="w-full max-w-[232px] rounded-lg bg-surface-raised border border-border p-3.5 shadow-sm flex flex-col gap-2.5">
          <div className="flex items-center gap-2">
            <span className="h-7 w-7 rounded-md bg-studio-indigo/20 text-foreground flex items-center justify-center shrink-0">
              <FileText className="h-4 w-4" />
            </span>
            <div>
              <div className="text-xs font-semibold text-foreground">
                Resume review
              </div>
              <div className="text-[10px] text-muted">PII redacted first</div>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Badge variant="success" className="text-[10px] px-1.5 py-0.5">
              Strengths
            </Badge>
            <Badge variant="warning" className="text-[10px] px-1.5 py-0.5">
              Gaps
            </Badge>
            <Badge variant="neutral" className="text-[10px] px-1.5 py-0.5">
              Roles
            </Badge>
          </div>
        </div>
      )}

      {visualType === 'fit' && (
        <div className="w-full max-w-[232px] rounded-lg bg-surface-raised border border-border p-3.5 shadow-sm flex items-center gap-3">
          <ProgressRing value={84} size={46} stroke={4} />
          <div className="min-w-0 flex-1 flex flex-col gap-1.5">
            <div className="text-xs font-semibold text-foreground truncate">
              Live role fit
            </div>
            <div className="flex flex-wrap gap-1">
              <span className="text-[10px] px-1.5 py-0.5 rounded-sm bg-accent-subtle text-accent-text font-medium">
                React
              </span>
              <span className="text-[10px] px-1.5 py-0.5 rounded-sm bg-surface border border-border-subtle text-muted">
                Node
              </span>
            </div>
          </div>
        </div>
      )}

      {visualType === 'tracker' && (
        <div className="w-full max-w-[232px] rounded-lg bg-surface-raised border border-border p-3.5 shadow-sm flex flex-col gap-2.5">
          <div className="flex items-center gap-2">
            <span className="h-7 w-7 rounded-md bg-studio-amber/20 text-foreground flex items-center justify-center shrink-0">
              <ClipboardList className="h-4 w-4" />
            </span>
            <span className="text-xs font-semibold text-foreground">
              Application pipeline
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-[10px]">
            {['Saved', 'Applied', 'Interview'].map((stage, i) => (
              <div key={stage} className="flex-1 flex flex-col gap-1">
                <span
                  className={`h-1.5 rounded-full ${
                    i <= 1 ? 'bg-accent' : 'bg-border'
                  }`}
                />
                <span className={i <= 1 ? 'text-foreground font-medium' : 'text-muted'}>
                  {stage}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Framed studio preview window for Connect / Learn / Build / Work feature sections.
 * Plain window title (no fake URL bar), soft accent glow, and "Illustrative preview" caption.
 */
export function FeatureStudioVisual({ visual, urlLabel }) {
  return (
    <figure className="flex flex-col gap-2">
      <div
        aria-hidden="true"
        className="rounded-xl border border-border bg-surface shadow-lg overflow-hidden relative"
      >
        {/* Subtle top accent glow using tokens only */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-accent/40" />

        {/* Plain window chrome (3 dots + title, no URL bar) */}
        <div className="h-10 px-4 border-b border-border-subtle bg-surface-raised flex items-center gap-3">
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="h-2.5 w-2.5 rounded-full bg-danger/60" />
            <span className="h-2.5 w-2.5 rounded-full bg-warning/60" />
            <span className="h-2.5 w-2.5 rounded-full bg-success/60" />
          </div>
          <span className="text-xs font-medium text-muted truncate">
            {urlLabel}
          </span>
        </div>

        {/* Studio canvas */}
        <div
          className={`p-5 sm:p-7 min-h-[260px] sm:min-h-[300px] flex items-center justify-center ${
            visual === 'build'
              ? 'bg-studio-amber/10'
              : visual === 'learn'
                ? 'bg-studio-indigo/10'
                : 'bg-accent-subtle/20'
          }`}
        >
          {visual === 'connect' && (
            <div className="w-full max-w-md flex flex-col gap-3">
              <div className="rounded-lg bg-surface-raised border border-border p-4 flex items-center justify-between gap-3 shadow-sm">
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name="Peer Match" size="sm" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-foreground truncate">
                      Peer study match
                    </div>
                    <div className="text-xs text-muted truncate">
                      TypeScript · System Design
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <ProgressRing value={92} size={38} stroke={3.5} />
                  <span className="px-2.5 py-1.5 rounded-md bg-accent text-accent-foreground text-xs font-medium">
                    Connect
                  </span>
                </div>
              </div>

              <div className="rounded-lg bg-surface-raised border border-border p-4 flex items-center justify-between gap-3 shadow-sm">
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name="Mentor" size="sm" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-foreground truncate">
                      Mentor office hours
                    </div>
                    <div className="text-xs text-muted truncate">
                      Backend Architecture · APIs
                    </div>
                  </div>
                </div>
                <span className="px-2.5 py-1.5 rounded-md bg-surface border border-border text-xs font-medium text-foreground shrink-0">
                  Request
                </span>
              </div>
            </div>
          )}

          {visual === 'learn' && (
            <div className="w-full max-w-md rounded-lg bg-surface-raised border border-border p-5 shadow-sm flex flex-col gap-4">
              <div className="flex items-center justify-between gap-3 border-b border-border-subtle pb-3">
                <div className="min-w-0">
                  <div className="text-sm font-display font-semibold text-foreground">
                    Learning Roadmap
                  </div>
                  <div className="text-xs text-muted mt-0.5">
                    Phased weekly study plan
                  </div>
                </div>
                <ProgressRing value={64} size={44} stroke={4} />
              </div>

              <div className="flex flex-col gap-2.5">
                {[
                  { title: 'Phase 1 · Core foundations', state: 'Verified', kind: 'done' },
                  { title: 'Phase 2 · Applied architecture', state: 'Current step', kind: 'current' },
                  { title: 'Phase 3 · Capstone review', state: 'Upcoming', kind: 'upcoming' },
                ].map((step, idx) => (
                  <div key={step.title} className="relative flex items-center gap-3">
                    {idx < 2 && (
                      <span
                        className={`absolute left-[11px] top-7 h-4 w-px ${
                          step.kind === 'done' ? 'bg-success' : 'bg-border'
                        }`}
                      />
                    )}
                    <span
                      className={`h-6 w-6 rounded-full flex items-center justify-center shrink-0 border ${
                        step.kind === 'done'
                          ? 'bg-success-subtle border-success/40 text-success-foreground'
                          : step.kind === 'current'
                            ? 'bg-accent-subtle border-accent/60 text-accent-text'
                            : 'bg-surface border-border text-muted'
                      }`}
                    >
                      {step.kind === 'done' ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <span
                          className={`h-2 w-2 rounded-full ${
                            step.kind === 'current' ? 'bg-accent' : 'bg-muted/40'
                          }`}
                        />
                      )}
                    </span>
                    <div
                      className={`flex-1 flex items-center justify-between gap-2 rounded-md border px-3 py-2 ${
                        step.kind === 'current'
                          ? 'bg-accent-subtle/40 border-accent/40'
                          : 'bg-surface border-border-subtle'
                      }`}
                    >
                      <span className="text-xs font-medium text-foreground truncate">
                        {step.title}
                      </span>
                      <span
                        className={`text-[10px] shrink-0 ${
                          step.kind === 'current'
                            ? 'text-accent-text font-medium'
                            : 'text-muted'
                        }`}
                      >
                        {step.state}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {visual === 'build' && (
            <div className="w-full max-w-md rounded-lg bg-surface-raised border border-border p-4 shadow-sm flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <FolderKanban className="h-4 w-4 text-accent-text shrink-0" />
                  <span className="text-xs font-semibold text-foreground truncate">
                    Sprint board
                  </span>
                </div>
                <div className="flex -space-x-2 shrink-0">
                  <Avatar name="A" size="xs" />
                  <Avatar name="B" size="xs" />
                  <Avatar name="C" size="xs" />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-md bg-surface border border-border-subtle p-2 flex flex-col gap-2">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                    To do
                  </span>
                  <div className="rounded-sm bg-surface-raised border border-border-subtle p-2 text-[10px] font-medium text-foreground">
                    API schema
                  </div>
                  <div className="rounded-sm bg-surface-raised border border-border-subtle p-2 text-[10px] text-muted">
                    Test cases
                  </div>
                </div>

                <div className="rounded-md bg-surface border border-border-subtle p-2 flex flex-col gap-2">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-accent-text">
                    Building
                  </span>
                  <div className="rounded-sm bg-surface-raised border border-accent/60 p-2 shadow-md -translate-y-0.5 rotate-1 text-[10px] font-semibold text-foreground">
                    Auth flow
                  </div>
                  <div className="rounded-sm bg-surface-raised border border-border-subtle p-2 text-[10px] text-muted">
                    Chat sync
                  </div>
                </div>

                <div className="rounded-md bg-surface border border-border-subtle p-2 flex flex-col gap-2">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-success-foreground">
                    Shipped
                  </span>
                  <div className="rounded-sm bg-success-subtle/60 border border-success/30 p-2 text-[10px] font-medium text-foreground">
                    Board UI
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <div className="flex-1">
                  <ProgressBar value={58} />
                </div>
                <span className="text-[10px] font-mono text-muted tabular-nums">
                  58%
                </span>
              </div>
            </div>
          )}

          {visual === 'work' && (
            <div className="w-full max-w-md rounded-lg bg-surface-raised border border-border p-5 shadow-sm flex flex-col gap-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-display font-semibold text-foreground">
                    Frontend Engineer
                  </div>
                  <div className="text-xs text-muted mt-0.5">
                    Matched against profile &amp; resume
                  </div>
                </div>
                <ProgressRing value={84} size={46} stroke={4} />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {['React', 'TypeScript', 'Testing'].map((skill) => (
                  <Badge key={skill} variant="accent" className="text-[11px]">
                    {skill}
                  </Badge>
                ))}
                <Badge variant="warning" className="text-[11px]">
                  Gap: GraphQL
                </Badge>
              </div>

              <div className="border-t border-border-subtle pt-3 flex items-center justify-between gap-2">
                {['Saved', 'Applied', 'Interview'].map((stage, idx) => (
                  <div key={stage} className="flex-1 flex flex-col gap-1.5">
                    <div
                      className={`h-1.5 rounded-full ${
                        idx < 2 ? 'bg-accent' : 'bg-border'
                      }`}
                    />
                    <span
                      className={`text-[11px] font-medium ${
                        idx < 2 ? 'text-foreground' : 'text-muted'
                      }`}
                    >
                      {stage}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
      <figcaption className="text-center text-xs text-muted">
        Illustrative preview
      </figcaption>
    </figure>
  );
}
