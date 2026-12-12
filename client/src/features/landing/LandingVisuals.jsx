/**
 * Abstract CSS/SVG studio artwork for persona "Get started" cards.
 * Uses design tokens exclusively (no hardcoded colors, no fake user data).
 */
export function PersonaCardVisual({ visualType, tone = 'accent' }) {
  const backdropClass =
    tone === 'amber'
      ? 'bg-studio-amber/15'
      : tone === 'indigo'
        ? 'bg-studio-indigo/15'
        : 'bg-accent-subtle';

  return (
    <div
      aria-hidden="true"
      className={`relative w-full aspect-[16/10] rounded-lg overflow-hidden border border-border-subtle ${backdropClass} flex items-center justify-center p-5`}
    >
      {visualType === 'assessment' || visualType === 'fit' ? (
        <div className="w-full max-w-[220px] rounded-md bg-surface-raised border border-border p-3.5 shadow-sm flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <span className="h-2.5 w-20 rounded-full bg-foreground/20" />
            <span className="h-2.5 w-8 rounded-full bg-accent/60" />
          </div>
          <div className="h-2 w-full rounded-full bg-surface overflow-hidden">
            <div className="h-full w-3/4 rounded-full bg-accent" />
          </div>
          <div className="flex gap-2 pt-1">
            <span className="h-6 flex-1 rounded-sm bg-surface border border-border-subtle" />
            <span className="h-6 flex-1 rounded-sm bg-accent-subtle border border-accent/30" />
          </div>
        </div>
      ) : visualType === 'roadmap' || visualType === 'resume' ? (
        <div className="w-full max-w-[220px] flex flex-col gap-2">
          {[0.85, 0.65, 0.5].map((width, idx) => (
            <div
              key={idx}
              className="rounded-md bg-surface-raised border border-border px-3 py-2 flex items-center gap-2.5 shadow-sm"
            >
              <span
                className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                  idx === 0 ? 'bg-accent' : 'bg-muted/40'
                }`}
              />
              <span
                className="h-2 rounded-full bg-foreground/20"
                style={{ width: `${width * 100}%` }}
              />
            </div>
          ))}
        </div>
      ) : (
        <div className="w-full max-w-[220px] grid grid-cols-2 gap-2">
          {[0, 1, 2, 3].map((slot) => (
            <div
              key={slot}
              className={`rounded-md border p-2.5 flex flex-col gap-1.5 shadow-sm ${
                slot === 1
                  ? 'bg-surface-raised border-accent/40'
                  : 'bg-surface-raised border-border'
              }`}
            >
              <span className="h-2 w-10 rounded-full bg-foreground/25" />
              <span className="h-1.5 w-full rounded-full bg-muted/30" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Framed studio preview window for the Connect / Learn / Build / Work feature sections.
 */
export function FeatureStudioVisual({ visual, urlLabel }) {
  return (
    <div
      aria-hidden="true"
      className="rounded-xl border border-border bg-surface shadow-md overflow-hidden"
    >
      {/* Window chrome */}
      <div className="h-10 px-4 border-b border-border-subtle bg-surface-raised flex items-center gap-4">
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="h-2.5 w-2.5 rounded-full bg-danger/70" />
          <span className="h-2.5 w-2.5 rounded-full bg-warning/70" />
          <span className="h-2.5 w-2.5 rounded-full bg-success/70" />
        </div>
        <div className="flex-1 max-w-xs h-6 rounded-sm bg-surface border border-border-subtle px-2.5 flex items-center">
          <span className="text-[11px] font-mono text-muted truncate">
            {urlLabel}
          </span>
        </div>
      </div>

      {/* Studio canvas */}
      <div
        className={`p-6 sm:p-8 min-h-[260px] sm:min-h-[300px] flex items-center justify-center ${
          visual === 'build'
            ? 'bg-studio-amber/15'
            : visual === 'learn'
              ? 'bg-studio-indigo/12'
              : 'bg-surface'
        }`}
      >
        {visual === 'connect' && (
          <div className="w-full max-w-md flex flex-col gap-3">
            <div className="rounded-lg bg-surface-raised border border-border p-4 flex items-center justify-between gap-4 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-accent-subtle border border-accent/30 flex items-center justify-center">
                  <span className="h-3 w-3 rounded-full bg-accent" />
                </div>
                <div className="flex flex-col gap-1.5">
                  <span className="text-sm font-medium text-foreground">
                    Peer study match
                  </span>
                  <span className="text-xs text-muted">
                    TypeScript · System Design
                  </span>
                </div>
              </div>
              <span className="px-3 py-1.5 rounded-md bg-accent text-accent-foreground text-xs font-medium">
                Connect
              </span>
            </div>
            <div className="rounded-lg bg-surface-raised border border-border p-4 flex items-center justify-between gap-4 opacity-85">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-surface border border-border flex items-center justify-center">
                  <span className="h-3 w-3 rounded-full bg-muted/50" />
                </div>
                <div className="flex flex-col gap-1.5">
                  <span className="text-sm font-medium text-foreground">
                    Mentor office hours
                  </span>
                  <span className="text-xs text-muted">
                    Backend Architecture · APIs
                  </span>
                </div>
              </div>
              <span className="px-3 py-1.5 rounded-md bg-surface border border-border text-xs font-medium text-muted">
                Request
              </span>
            </div>
          </div>
        )}

        {visual === 'learn' && (
          <div className="w-full max-w-md rounded-lg bg-surface-raised border border-border p-5 shadow-sm flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-border-subtle pb-3">
              <span className="text-sm font-display font-semibold text-foreground">
                Learning Roadmap
              </span>
              <span className="text-xs font-mono text-accent-text">
                Active track
              </span>
            </div>
            <div className="flex flex-col gap-3">
              {[
                { title: 'Core foundations', state: 'Verified' },
                { title: 'Applied architecture', state: 'In progress' },
                { title: 'Capstone review', state: 'Upcoming' },
              ].map((step, index) => (
                <div
                  key={step.title}
                  className="flex items-center justify-between gap-3 rounded-md bg-surface border border-border-subtle px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${
                        index === 0
                          ? 'bg-success'
                          : index === 1
                            ? 'bg-accent'
                            : 'bg-muted/40'
                      }`}
                    />
                    <span className="text-xs font-medium text-foreground">
                      {step.title}
                    </span>
                  </div>
                  <span className="text-[11px] text-muted">{step.state}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {visual === 'build' && (
          <div className="w-full max-w-md rounded-lg bg-surface-raised border border-border p-4 shadow-md grid grid-cols-3 gap-2.5">
            {[
              { col: 'To do', accent: false },
              { col: 'Building', accent: true },
              { col: 'Shipped', accent: false },
            ].map((column) => (
              <div
                key={column.col}
                className="rounded-md bg-surface border border-border-subtle p-2.5 flex flex-col gap-2"
              >
                <span className="text-[11px] font-medium text-muted">
                  {column.col}
                </span>
                <div
                  className={`rounded-sm p-2 border ${
                    column.accent
                      ? 'bg-accent-subtle border-accent/40'
                      : 'bg-surface-raised border-border-subtle'
                  }`}
                >
                  <div className="h-2 w-full rounded-full bg-foreground/20 mb-1.5" />
                  <div className="h-1.5 w-2/3 rounded-full bg-muted/35" />
                </div>
                <div className="rounded-sm p-2 bg-surface-raised border border-border-subtle">
                  <div className="h-2 w-4/5 rounded-full bg-foreground/15 mb-1.5" />
                  <div className="h-1.5 w-1/2 rounded-full bg-muted/30" />
                </div>
              </div>
            ))}
          </div>
        )}

        {visual === 'work' && (
          <div className="w-full max-w-md rounded-lg bg-surface-raised border border-border p-5 shadow-sm flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-display font-semibold text-foreground">
                Role alignment
              </span>
              <span className="text-xs text-muted">Application pipeline</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-md bg-surface border border-border-subtle p-3 flex flex-col gap-2">
                <span className="text-xs font-medium text-foreground">
                  Verified skills
                </span>
                <div className="h-2 w-full rounded-full bg-surface-raised overflow-hidden">
                  <div className="h-full w-4/5 rounded-full bg-accent" />
                </div>
              </div>
              <div className="rounded-md bg-surface border border-border-subtle p-3 flex flex-col gap-2">
                <span className="text-xs font-medium text-foreground">
                  Gap focus
                </span>
                <div className="h-2 w-full rounded-full bg-surface-raised overflow-hidden">
                  <div className="h-full w-2/5 rounded-full bg-warning" />
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between text-xs text-muted border-t border-border-subtle pt-3">
              <span>Saved</span>
              <span>·</span>
              <span>Applied</span>
              <span>·</span>
              <span>Interview</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
