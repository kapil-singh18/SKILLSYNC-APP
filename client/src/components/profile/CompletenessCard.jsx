import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ProgressBar,
} from '../ui';

export function CompletenessCard({ completeness }) {
  if (!completeness || completeness.percent >= 100) {
    return null;
  }

  const nextMissing = completeness.missing?.[0];
  const targetUrl = nextMissing?.tab
    ? `/profile?tab=${encodeURIComponent(nextMissing.tab)}`
    : '/profile';

  return (
    <Card variant="raised">
      <CardHeader>
        <CardTitle>Complete your profile</CardTitle>
        <CardDescription>
          A complete profile unlocks better matches and personalized recommendations as modules launch.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 pb-6">
        <ProgressBar
          value={completeness.percent}
          max={100}
          label="Profile completeness"
          showValue
        />

        {nextMissing && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <p className="text-sm text-foreground">
              Next step: <span className="font-medium">{nextMissing.label}</span>
            </p>
            <Link to={targetUrl} className="shrink-0">
              <Button type="button" variant="primary" size="sm">
                <span>Complete profile</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
