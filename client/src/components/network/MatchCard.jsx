import { CheckCircle2, Clock, Globe, Sparkles, UserPlus, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Avatar, Badge, Button, Card, CardContent } from '../ui';

function MatchScoreRing({ score = 0 }) {
  const size = 56;
  const strokeWidth = 5;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      aria-label={`${clamped}% match`}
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
          stroke="var(--color-border)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--color-accent)"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="font-mono text-xs font-semibold tabular-nums text-foreground">
          {clamped}%
        </span>
      </div>
    </div>
  );
}

function SkillBadge({ skill }) {
  return (
    <Badge variant={skill.verified ? 'success' : 'neutral'}>
      {skill.verified && (
        <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
      )}
      <span className="truncate max-w-[140px]">{skill.name}</span>
      {skill.verified && <span className="sr-only">(Verified)</span>}
    </Badge>
  );
}

export function MatchCard({
  match,
  mode = 'peer',
  onConnect,
  onDismiss,
  dismissing = false,
}) {
  const sharedSkills = Array.isArray(match.sharedSkills) ? match.sharedSkills : [];
  const canHelpMe = Array.isArray(match.canHelpMe) ? match.canHelpMe : [];
  const sharedInterests = Array.isArray(match.sharedInterests)
    ? match.sharedInterests
    : [];
  const overlappingCount = Array.isArray(match.overlappingSlots)
    ? match.overlappingSlots.length
    : 0;
  const tzDiff = match.timezoneOffsetDiffHours;

  return (
    <Card variant="interactive" className="flex flex-col justify-between h-full">
      <CardContent className="p-5 flex flex-col gap-4 flex-1">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <Avatar
              src={match.avatar?.url || ''}
              name={match.name}
              size="lg"
            />
            <div className="flex flex-col gap-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <Link
                  to={`/u/${match.id}`}
                  className="font-display text-base font-semibold text-foreground hover:text-accent-text truncate transition-colors"
                >
                  {match.name}
                </Link>
                <Badge variant="accent" className="capitalize">
                  {match.role}
                </Badge>
              </div>

              {match.headline && (
                <p className="text-sm text-muted line-clamp-2">
                  {match.headline}
                </p>
              )}

              {mode === 'mentor' &&
                match.mentor?.yearsOfExperience !== null &&
                match.mentor?.yearsOfExperience !== undefined && (
                  <p className="text-xs text-muted font-mono tabular-nums">
                    {match.mentor.yearsOfExperience} yr
                    {match.mentor.yearsOfExperience === 1 ? '' : 's'} mentoring
                    experience
                  </p>
                )}
            </div>
          </div>

          <MatchScoreRing score={match.score} />
        </div>

        {match.insight && (
          <div className="flex flex-col gap-1.5 text-sm text-foreground leading-relaxed">
            <p>{match.insight}</p>
            {match.insightSource === 'ai' && (
              <div className="inline-flex items-center gap-1 text-xs font-medium text-accent-text self-start">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                <span>AI-written</span>
              </div>
            )}
          </div>
        )}

        {(sharedSkills.length > 0 || canHelpMe.length > 0 || sharedInterests.length > 0) && (
          <div className="flex flex-col gap-2.5 pt-1 border-t border-border-subtle">
            {canHelpMe.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted">
                  Can help you with
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {canHelpMe.slice(0, 4).map((skill) => (
                    <SkillBadge
                      key={`help-${skill.key || skill.name}`}
                      skill={skill}
                    />
                  ))}
                </div>
              </div>
            )}

            {sharedSkills.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted">
                  Shared skills
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {sharedSkills.slice(0, 4).map((skill) => (
                    <SkillBadge
                      key={`shared-${skill.key || skill.name}`}
                      skill={skill}
                    />
                  ))}
                </div>
              </div>
            )}

            {sharedSkills.length === 0 &&
              canHelpMe.length === 0 &&
              sharedInterests.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-muted">
                    Shared interests
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {sharedInterests.slice(0, 4).map((topic) => (
                      <Badge key={topic} variant="neutral">
                        {topic}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
          </div>
        )}

        <div className="mt-auto pt-3 border-t border-border-subtle flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
              <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                {overlappingCount} overlapping time slot
                {overlappingCount === 1 ? '' : 's'}
              </span>
            </span>
            {typeof tzDiff === 'number' && tzDiff > 4 && (
              <span className="inline-flex items-center gap-1 text-warning-foreground">
                <Globe className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{Math.round(tzDiff)}h timezone difference</span>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="primary"
              size="sm"
              className="flex-1 min-w-[130px]"
              onClick={() => onConnect?.(match)}
            >
              <UserPlus className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {mode === 'mentor' ? 'Request mentorship' : 'Connect'}
              </span>
            </Button>

            <Link to={`/u/${match.id}`} className="shrink-0">
              <Button type="button" variant="secondary" size="sm">
                View profile
              </Button>
            </Link>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={dismissing}
              aria-label={`Dismiss ${match.name}`}
              onClick={() => onDismiss?.(match)}
            >
              <X className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Dismiss</span>
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
