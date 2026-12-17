import { useEffect, useState } from 'react';
import {
  Bookmark,
  Briefcase,
  ExternalLink,
  Search,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CONTRACT_OPTIONS,
  SORT_OPTIONS,
  SUPPORTED_JOB_COUNTRIES,
} from '../api/jobs';
import { JobCard } from '../components/jobs/JobCard';
import { JobDrawer } from '../components/jobs/JobDrawer';
import {
  Button,
  Card,
  CardContent,
  EmptyState,
  ErrorState,
  Input,
  PageHeader,
  Pagination,
  Select,
  Skeleton,
  SkeletonText,
  Tabs,
} from '../components/ui';
import { useJobStore } from '../store/jobStore';
import { useToastStore } from '../store/toastStore';

const VALID_TABS = new Set(['for-you', 'search', 'saved']);

const COUNTRY_OPTIONS = SUPPORTED_JOB_COUNTRIES.map((c) => ({
  value: c.code,
  label: `${c.name} (${c.code.toUpperCase()})`,
}));

function makeJobKey(job) {
  if (!job) return '';
  if (job.source && job.country && job.externalId) {
    return `${job.source}:${job.country}:${job.externalId}`;
  }
  return String(job.id || job.jobId || '');
}

function JobsGridSkeleton() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {[0, 1, 2, 3].map((i) => (
        <Card key={i}>
          <CardContent className="py-5 flex flex-col gap-3">
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-3.5 w-1/2" />
            <SkeletonText lines={2} />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function AdzunaFooter() {
  return (
    <footer className="pt-4 border-t border-border-subtle flex items-center justify-between text-xs text-muted">
      <span>Live job listings and salary estimates are retrieved from Adzuna.</span>
      <a
        href="https://www.adzuna.com"
        target="_blank"
        rel="noopener noreferrer nofollow"
        className="font-medium hover:text-foreground hover:underline inline-flex items-center gap-1 shrink-0"
      >
        <span>Jobs by Adzuna</span>
        <ExternalLink className="h-3 w-3" aria-hidden="true" />
      </a>
    </footer>
  );
}

export default function JobsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = VALID_TABS.has(searchParams.get('tab'))
    ? searchParams.get('tab')
    : 'for-you';

  const addToast = useToastStore((s) => s.addToast);

  const searchResults = useJobStore((s) => s.searchResults);
  const searchTotal = useJobStore((s) => s.searchTotal);
  const searchPage = useJobStore((s) => s.searchPage);
  const searchHasMore = useJobStore((s) => s.searchHasMore);
  const searchStatus = useJobStore((s) => s.searchStatus);
  const searchLoadingMore = useJobStore((s) => s.searchLoadingMore);
  const searchError = useJobStore((s) => s.searchError);
  const hasSearched = useJobStore((s) => s.hasSearched);

  const suggestedResults = useJobStore((s) => s.suggestedResults);
  const suggestedStatus = useJobStore((s) => s.suggestedStatus);
  const suggestedError = useJobStore((s) => s.suggestedError);
  const suggestedNeedsProfile = useJobStore((s) => s.suggestedNeedsProfile);
  const suggestedQueries = useJobStore((s) => s.suggestedQueries);

  const savedJobs = useJobStore((s) => s.savedJobs);
  const savedPagination = useJobStore((s) => s.savedPagination);
  const savedStatus = useJobStore((s) => s.savedStatus);
  const savedError = useJobStore((s) => s.savedError);

  const preferences = useJobStore((s) => s.preferences);
  const loadPreferences = useJobStore((s) => s.loadPreferences);
  const savePreferences = useJobStore((s) => s.savePreferences);

  const activeJob = useJobStore((s) => s.activeJob);
  const detailStatus = useJobStore((s) => s.detailStatus);
  const detailError = useJobStore((s) => s.detailError);
  const explanationsByJobKey = useJobStore((s) => s.explanationsByJobKey);
  const explainingJobId = useJobStore((s) => s.explainingJobId);
  const explainError = useJobStore((s) => s.explainError);
  const savingIds = useJobStore((s) => s.savingIds);
  const trackingIds = useJobStore((s) => s.trackingIds);

  const searchJobs = useJobStore((s) => s.searchJobs);
  const fetchSuggested = useJobStore((s) => s.fetchSuggested);
  const fetchSaved = useJobStore((s) => s.fetchSaved);
  const openJobDetail = useJobStore((s) => s.openJobDetail);
  const closeJobDetail = useJobStore((s) => s.closeJobDetail);
  const explainFit = useJobStore((s) => s.explainFit);
  const toggleSaveJob = useJobStore((s) => s.toggleSaveJob);
  const trackJob = useJobStore((s) => s.trackJob);

  const [activeTab, setActiveTab] = useState(initialTab);
  const [queryInput, setQueryInput] = useState('');
  const [countryDraft, setCountryDraft] = useState(null);
  const [locationDraft, setLocationDraft] = useState(null);
  const [contractFilter, setContractFilter] = useState('');
  const [sortOrder, setSortOrder] = useState('relevance');

  const country = countryDraft ?? (preferences.country || 'in');
  const location = locationDraft ?? (preferences.location || '');

  useEffect(() => {
    loadPreferences().catch(() => {});
  }, [loadPreferences]);

  useEffect(() => {
    if (activeTab === 'for-you') {
      fetchSuggested().catch(() => {});
    } else if (activeTab === 'saved') {
      fetchSaved({ page: 1 }).catch(() => {});
    }
  }, [activeTab, fetchSuggested, fetchSaved]);

  const handleTabChange = (nextTab) => {
    setActiveTab(nextTab);
    setSearchParams({ tab: nextTab }, { replace: true });
  };

  const handleCountryChange = (nextCountry) => {
    setCountryDraft(nextCountry);
    savePreferences({ country: nextCountry }).catch(() => {});
  };

  const handleLocationBlur = () => {
    const cleaned = location.trim();
    if (cleaned !== (preferences.location || '')) {
      savePreferences({ location: cleaned }).catch(() => {});
    }
  };

  const runSearch = (page = 1, append = false) => {
    const cleanedLocation = location.trim();
    if (
      country !== preferences.country ||
      cleanedLocation !== (preferences.location || '')
    ) {
      savePreferences({ country, location: cleanedLocation }).catch(() => {});
    }
    searchJobs(
      {
        q: queryInput.trim(),
        country,
        location: cleanedLocation,
        page,
        sort: sortOrder,
        contract: contractFilter,
      },
      { append },
    ).catch(() => {});
  };

  const handleSearchSubmit = (event) => {
    event.preventDefault();
    runSearch(1, false);
  };

  const handleToggleSave = async (job) => {
    try {
      const res = await toggleSaveJob(job);
      if (res) {
        addToast({
          variant: res.saved ? 'success' : 'info',
          title: res.saved ? 'Job saved' : 'Removed from saved jobs',
        });
      }
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Could not update saved job',
        description: err.message || 'Please try again.',
      });
    }
  };

  const handleTrackJob = async (job) => {
    try {
      const res = await trackJob(job);
      if (res?.tracked) {
        addToast({
          variant: 'success',
          title: 'Added to application tracker',
          description: 'Manage this role in Applications → Tracker.',
        });
      }
    } catch (err) {
      addToast({
        variant: err.code === 'DUPLICATE_TRACKED_JOB' ? 'info' : 'error',
        title:
          err.code === 'DUPLICATE_TRACKED_JOB'
            ? 'Already in your tracker'
            : 'Could not track application',
        description: err.message || 'Please try again.',
      });
    }
  };

  const handleExplainFit = async (job) => {
    try {
      await explainFit(job);
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Could not explain job fit',
        description: err.message || 'Please try again.',
      });
    }
  };

  const renderForYouTab = () => {
    if (suggestedStatus === 'loading' && suggestedResults.length === 0) {
      return <JobsGridSkeleton />;
    }

    if (suggestedStatus === 'error' && suggestedResults.length === 0) {
      return (
        <ErrorState
          title="Could not load suggested jobs"
          description={
            suggestedError?.message || 'Live job search is currently unavailable.'
          }
          onRetry={() => fetchSuggested({}, { force: true }).catch(() => {})}
        />
      );
    }

    if (suggestedNeedsProfile) {
      return (
        <EmptyState
          icon={<Briefcase className="h-6 w-6" />}
          title="Complete your profile or upload a resume"
          description="Add skills to your profile or analyze a primary resume so we can match live roles and calculate your fit score."
          action={
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Link to="/profile?tab=skills">
                <Button type="button" variant="primary" size="sm">
                  Add profile skills
                </Button>
              </Link>
              <Link to="/resume">
                <Button type="button" variant="secondary" size="sm">
                  Upload resume
                </Button>
              </Link>
            </div>
          }
        />
      );
    }

    if (suggestedResults.length === 0) {
      return (
        <EmptyState
          icon={<Briefcase className="h-6 w-6" />}
          title="No matching openings found yet"
          description="Try broadening your location preference or run a custom keyword search to explore more roles."
          action={
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => handleTabChange('search')}
            >
              Search jobs
            </Button>
          }
        />
      );
    }

    return (
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm text-muted">
            Ranked by deterministic skill and role fit
            {suggestedQueries.length > 0 && (
              <span> · Based on {suggestedQueries.join(', ')}</span>
            )}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() =>
              fetchSuggested({ country, location: location.trim() }, { force: true }).catch(
                () => {},
              )
            }
          >
            Refresh recommendations
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {suggestedResults.map((job) => (
            <JobCard
              key={makeJobKey(job)}
              job={job}
              onOpenDetail={openJobDetail}
              onToggleSave={handleToggleSave}
              onTrackJob={handleTrackJob}
              isSaving={Boolean(savingIds[makeJobKey(job)])}
              isTracking={Boolean(trackingIds[makeJobKey(job)])}
            />
          ))}
        </div>

        <AdzunaFooter />
      </div>
    );
  };

  const renderSearchTab = () => {
    return (
      <div className="flex flex-col gap-6">
        <form
          onSubmit={handleSearchSubmit}
          className="rounded-lg border border-border bg-surface p-4 flex flex-col gap-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <Input
              label="Role or skill"
              placeholder="e.g. TypeScript, Backend Engineer"
              value={queryInput}
              maxLength={120}
              leftIcon={<Search className="h-4 w-4" />}
              onChange={(e) => setQueryInput(e.target.value)}
            />

            <Select
              label="Country"
              value={country}
              options={COUNTRY_OPTIONS}
              onChange={(e) => handleCountryChange(e.target.value)}
            />

            <Input
              label="Location"
              placeholder="City or remote"
              value={location}
              maxLength={80}
              onChange={(e) => setLocationDraft(e.target.value)}
              onBlur={handleLocationBlur}
            />

            <div className="grid grid-cols-2 gap-2">
              <Select
                label="Contract"
                value={contractFilter}
                options={CONTRACT_OPTIONS}
                onChange={(e) => setContractFilter(e.target.value)}
              />
              <Select
                label="Sort"
                value={sortOrder}
                options={SORT_OPTIONS}
                onChange={(e) => setSortOrder(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted">
              Your selected country and location are saved for future searches.
            </p>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={searchStatus === 'loading'}
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              <span>Search jobs</span>
            </Button>
          </div>
        </form>

        {!hasSearched ? (
          <EmptyState
            icon={<Search className="h-6 w-6" />}
            title="Search live openings"
            description="Enter a role title, skill, or location above to query Adzuna and score roles against your profile."
          />
        ) : searchStatus === 'loading' ? (
          <JobsGridSkeleton />
        ) : searchStatus === 'error' ? (
          <ErrorState
            title="Job search unavailable"
            description={
              searchError?.message || 'Could not reach the job search service.'
            }
            onRetry={() => runSearch(1, false)}
          />
        ) : searchResults.length === 0 ? (
          <EmptyState
            icon={<Briefcase className="h-6 w-6" />}
            title="No jobs matched your search"
            description="Try removing location or contract filters, or search with broader keywords."
          />
        ) : (
          <div className="flex flex-col gap-5">
            <div className="text-sm text-muted">
              Showing{' '}
              <span className="font-mono tabular-nums font-medium text-foreground">
                {searchResults.length}
              </span>
              {searchTotal > searchResults.length && (
                <>
                  {' '}
                  of{' '}
                  <span className="font-mono tabular-nums font-medium text-foreground">
                    {searchTotal.toLocaleString()}
                  </span>
                </>
              )}{' '}
              results
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {searchResults.map((job) => (
                <JobCard
                  key={makeJobKey(job)}
                  job={job}
                  onOpenDetail={openJobDetail}
                  onToggleSave={handleToggleSave}
                  onTrackJob={handleTrackJob}
                  isSaving={Boolean(savingIds[makeJobKey(job)])}
                  isTracking={Boolean(trackingIds[makeJobKey(job)])}
                />
              ))}
            </div>

            {searchHasMore && (
              <div className="flex justify-center pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  loading={searchLoadingMore}
                  onClick={() => runSearch(searchPage + 1, true)}
                >
                  Load more jobs
                </Button>
              </div>
            )}

            <AdzunaFooter />
          </div>
        )}
      </div>
    );
  };

  const renderSavedTab = () => {
    if (savedStatus === 'loading' && savedJobs.length === 0) {
      return <JobsGridSkeleton />;
    }

    if (savedStatus === 'error' && savedJobs.length === 0) {
      return (
        <ErrorState
          title="Could not load saved jobs"
          description={savedError?.message || 'Please try again.'}
          onRetry={() => fetchSaved({ page: savedPagination.page || 1 }).catch(() => {})}
        />
      );
    }

    if (savedJobs.length === 0) {
      return (
        <EmptyState
          icon={<Bookmark className="h-6 w-6" />}
          title="No saved jobs yet"
          description="Bookmark roles from For you or Search to keep snapshots ready to review and compare."
          action={
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => handleTabChange('for-you')}
            >
              Browse recommendations
            </Button>
          }
        />
      );
    }

    return (
      <div className="flex flex-col gap-5">
        <div className="text-sm text-muted">
          <span className="font-mono tabular-nums font-medium text-foreground">
            {savedPagination.total}
          </span>{' '}
          saved job{savedPagination.total === 1 ? '' : 's'}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {savedJobs.map((job) => (
            <JobCard
              key={job.savedId || makeJobKey(job)}
              job={job}
              onOpenDetail={openJobDetail}
              onToggleSave={handleToggleSave}
              onTrackJob={handleTrackJob}
              isSaving={Boolean(savingIds[makeJobKey(job)])}
              isTracking={Boolean(trackingIds[makeJobKey(job)])}
            />
          ))}
        </div>

        <Pagination
          page={savedPagination.page}
          totalPages={savedPagination.totalPages}
          onPageChange={(nextPage) => fetchSaved({ page: nextPage }).catch(() => {})}
        />

        <AdzunaFooter />
      </div>
    );
  };

  const activeKey = makeJobKey(activeJob);
  const activeExplanation = activeKey ? explanationsByJobKey[activeKey] : null;
  const activeListingId =
    activeJob?.jobId !== undefined ? activeJob.jobId : activeJob?.id;

  return (
    <div className="mx-auto max-w-5xl flex flex-col gap-6 pb-12">
      <PageHeader
        eyebrow="Career discovery"
        title="Jobs"
        description="Search live openings, measure fit against your skills and resume, and bridge skill gaps into assessments or roadmaps."
      />

      <Tabs
        value={activeTab}
        onChange={handleTabChange}
        items={[
          { value: 'for-you', label: 'For you', content: renderForYouTab() },
          { value: 'search', label: 'Search', content: renderSearchTab() },
          {
            value: 'saved',
            label:
              savedPagination.total > 0
                ? `Saved (${savedPagination.total})`
                : 'Saved',
            content: renderSavedTab(),
          },
        ]}
      />

      <JobDrawer
        open={Boolean(activeJob)}
        job={activeJob}
        detailStatus={detailStatus}
        detailError={detailError}
        explanation={activeExplanation}
        isExplaining={
          Boolean(explainingJobId) && explainingJobId === activeListingId
        }
        explainError={explainError}
        isSaving={Boolean(savingIds[activeKey])}
        isTracking={Boolean(trackingIds[activeKey])}
        onClose={closeJobDetail}
        onToggleSave={handleToggleSave}
        onTrackJob={handleTrackJob}
        onExplainFit={handleExplainFit}
      />
    </div>
  );
}
