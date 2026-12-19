import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OnboardingModal } from '../components/onboarding/OnboardingModal';
import DashboardPage from '../pages/DashboardPage';
import { useAuthStore } from '../store/authStore';
import { useDashboardStore } from '../store/dashboardStore';
import { useProfileStore } from '../store/profileStore';

describe('OnboardingModal & Live DashboardPage', () => {
  const mockUpdateOnboarding = vi.fn(async () => ({}));
  const mockSaveProfile = vi.fn(async () => ({}));
  const mockFetchProfile = vi.fn(async () => null);
  const mockFetchSummary = vi.fn(async () => null);

  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      token: 'tok',
      status: 'authenticated',
      user: {
        id: 'u1',
        name: 'Jordan Lee',
        email: 'jordan@example.com',
        role: 'learner',
        onboarding: { status: 'completed', step: 0 },
      },
    });
    useProfileStore.setState({
      profile: {
        headline: '',
        bio: '',
        location: '',
        timezone: 'UTC',
        skills: [],
        interests: [],
        learningGoals: [],
        availability: [],
      },
      completeness: { percent: 30, missing: [] },
      saveProfile: mockSaveProfile,
      updateOnboarding: mockUpdateOnboarding,
      fetchProfile: mockFetchProfile,
    });
    useDashboardStore.setState({
      summary: null,
      status: 'idle',
      error: null,
      lastFetchedAt: 0,
      fetchSummary: mockFetchSummary,
    });
  });

  it('skips onboarding via updateOnboarding when user clicks Skip for now', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    render(
      <MemoryRouter>
        <OnboardingModal open onClose={onClose} />
      </MemoryRouter>,
    );

    expect(screen.getByText('Welcome to SkillSync')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Skip for now' }));

    expect(mockUpdateOnboarding).toHaveBeenCalledWith({
      status: 'skipped',
      step: 0,
    });
    expect(onClose).toHaveBeenCalled();
  });

  it('does not call updateOnboarding when replaying the product tour', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    render(
      <MemoryRouter>
        <OnboardingModal open tourOnly onClose={onClose} />
      </MemoryRouter>,
    );

    expect(screen.getByText('Product tour')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /Next/ }));
    await user.click(screen.getByRole('button', { name: /Next/ }));
    await user.click(screen.getByRole('button', { name: /Next/ }));
    await user.click(screen.getByRole('button', { name: 'Done' }));

    expect(mockUpdateOnboarding).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it('isolates a failed dashboard section with Retry while healthy sections render', () => {
    useDashboardStore.setState({
      status: 'ready',
      summary: {
        profile: {
          ok: true,
          data: {
            name: 'Jordan Lee',
            role: 'learner',
            timezone: 'UTC',
            completeness: { percent: 80 },
            checklist: {
              profileReady: true,
              hasSkills: true,
              hasAssessment: true,
              hasRoadmap: true,
              hasResume: true,
            },
          },
        },
        stats: {
          ok: true,
          data: {
            completenessPercent: 80,
            verifiedSkills: 3,
            totalSkills: 5,
            connections: 5,
            activeRoadmaps: 1,
            upcomingSessions: 0,
            openTasks: 2,
            openApplications: 0,
          },
        },
        learning: { ok: false, error: { code: 'SECTION_ERROR' } },
        matches: { ok: true, data: { peers: [] } },
        jobs: { ok: true, data: { saved: [], cached: [] } },
        session: { ok: true, data: { next: null } },
        tasks: { ok: true, data: { activeProjectsCount: 0, items: [] } },
        applications: { ok: true, data: { byStatus: {}, total: 0, recent: [] } },
        activity: { ok: true, data: { items: [] } },
      },
    });

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    expect(screen.getByText(/Jordan/)).toBeTruthy();
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Retry/ })).toBeTruthy();
  });
});
