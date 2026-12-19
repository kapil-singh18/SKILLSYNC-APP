import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { HomeLandingGate } from '../components/auth/RouteGuards';
import { SidebarNavList } from '../components/layout/SidebarNavList';
import { getSidebarNavTree } from '../lib/routes';
import { useAuthStore } from '../store/authStore';
import { useUiStore } from '../store/uiStore';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_ROOT = path.resolve(__dirname, '../..');

describe('Navigation Tree, Active Tab Matching, Session Redirect & Sitemap', () => {
  beforeEach(() => {
    useUiStore.setState({ openNavGroups: ['network'] });
    useAuthStore.setState({
      token: null,
      user: null,
      status: 'unauthenticated',
      error: null,
    });
  });

  it('returns 5 entries for learners/mentors (no Profile) and 6 entries for admins', () => {
    const learnerTree = getSidebarNavTree('learner');
    const mentorTree = getSidebarNavTree('mentor');
    const adminTree = getSidebarNavTree('admin');

    expect(learnerTree.map((n) => n.label)).toEqual([
      'Dashboard',
      'Network',
      'Collaborate',
      'Learn',
      'Career',
    ]);
    expect(mentorTree.length).toBe(5);
    expect(adminTree.map((n) => n.label)).toEqual([
      'Dashboard',
      'Network',
      'Collaborate',
      'Learn',
      'Career',
      'Admin',
    ]);

    const flatLabels = adminTree.flatMap((entry) =>
      entry.children ? [entry.label, ...entry.children.map((c) => c.label)] : [entry.label],
    );
    expect(flatLabels).not.toContain('Profile');
  });

  it('highlights the exact ?tab= child and rolls up badge count when a group is closed', () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={['/network?tab=requests']}>
        <SidebarNavList incomingPending={4} chatUnread={2} userRole="learner" />
      </MemoryRouter>,
    );

    const requestsLink = screen.getByRole('link', { name: /Requests/ });
    const discoverLink = screen.getByRole('link', { name: 'Discover' });
    expect(requestsLink.getAttribute('aria-current')).toBe('page');
    expect(discoverLink.getAttribute('aria-current')).toBeNull();

    // Collaborate starts closed and rolls up chatUnread badge (2)
    const collaborateBtn = screen.getByRole('button', { name: /Collaborate/ });
    expect(collaborateBtn.getAttribute('aria-expanded')).toBe('false');
    expect(collaborateBtn.textContent).toContain('2');

    // Default tab when no ?tab= param matches first child (Discover)
    unmount();
    render(
      <MemoryRouter initialEntries={['/network']}>
        <SidebarNavList incomingPending={0} chatUnread={0} userRole="learner" />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'Discover' }).getAttribute('aria-current')).toBe('page');
  });

  it('shows SplashScreen while validating, redirects authenticated users to /dashboard, and shows landing when signed out', () => {
    useAuthStore.setState({
      token: 'valid-token',
      status: 'loading',
      user: null,
    });

    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route
            path="/"
            element={
              <HomeLandingGate>
                <div>Landing Content</div>
              </HomeLandingGate>
            }
          />
          <Route path="/dashboard" element={<div>Dashboard Content</div>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.queryByText('Landing Content')).toBeNull();
    expect(screen.getByRole('img', { name: 'SkillSync' })).toBeTruthy();

    act(() => {
      useAuthStore.setState({
        token: 'valid-token',
        status: 'authenticated',
        user: { id: 'u1', name: 'Test User', role: 'learner' },
      });
    });

    expect(screen.getByText('Dashboard Content')).toBeTruthy();
  });

  it('renders landing content when unauthenticated and excludes /welcome from sitemap.xml', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <HomeLandingGate>
          <div>Landing Content</div>
        </HomeLandingGate>
      </MemoryRouter>,
    );
    expect(screen.getByText('Landing Content')).toBeTruthy();

    const sitemap = fs.readFileSync(
      path.join(CLIENT_ROOT, 'public/sitemap.xml'),
      'utf8',
    );
    expect(sitemap).not.toContain('/welcome');
  });

  it('gives every collapsed rail control identical 40x40 centered classes with no chevrons or asymmetric padding', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <SidebarNavList
          collapsed
          incomingPending={3}
          chatUnread={2}
          userRole="admin"
        />
      </MemoryRouter>,
    );

    const nav = container.querySelector('nav');
    expect(nav.className).toContain('items-center');
    expect(nav.className).toContain('px-0');

    const controls = Array.from(container.querySelectorAll('[data-nav-control]'));
    expect(controls.map((el) => el.getAttribute('data-nav-control'))).toEqual([
      '/dashboard',
      'network',
      'collaborate',
      'learn',
      'career',
      '/admin',
    ]);

    for (const control of controls) {
      const classes = control.className.split(/\s+/);
      expect(classes).toContain('h-10');
      expect(classes).toContain('w-10');
      expect(classes).toContain('p-0');
      expect(classes).toContain('gap-0');
      expect(classes).toContain('mx-auto');
      expect(classes).toContain('items-center');
      expect(classes).toContain('justify-center');
      expect(
        classes.some((cls) => /^(pl|pr|px)-(?!0$)/.test(cls)),
      ).toBe(false);

      const icon = control.querySelector('svg');
      expect(icon).toBeTruthy();
      expect(icon.getAttribute('class')).toContain('h-4');
      expect(icon.getAttribute('class')).toContain('w-4');
      expect(icon.getAttribute('stroke-width')).toBe('1.75');

      const badgeDot = control.querySelector('span[aria-hidden="true"]');
      if (badgeDot) {
        expect(badgeDot.className).toContain('absolute');
      }
    }

    // No chevron element rendered in collapsed mode
    expect(
      container.querySelector(
        '.lucide-chevron-down, .lucide-chevron-right, .lucide-chevron-up',
      ),
    ).toBeNull();

    // Header collapsed toggle box in AppLayout matches the same centered 40x40 rail box
    const appLayoutSrc = fs.readFileSync(
      path.join(CLIENT_ROOT, 'src/components/layout/AppLayout.jsx'),
      'utf8',
    );
    expect(appLayoutSrc).toContain("sidebarCollapsed ? 'justify-center px-0'");
    expect(appLayoutSrc).toContain('data-sidebar-header-toggle="true"');
    expect(appLayoutSrc).toContain(
      'group relative h-10 w-10 p-0 mx-auto rounded-md inline-flex items-center justify-center',
    );
  });
});
