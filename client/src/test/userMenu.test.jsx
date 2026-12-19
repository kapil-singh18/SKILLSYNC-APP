import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SidebarUserMenu } from '../components/layout/SidebarUserMenu';
import { useUiStore } from '../store/uiStore';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_ROOT = path.resolve(__dirname, '../..');

describe('SidebarUserMenu & Top-Right Avatar Menu', () => {
  const sampleUser = {
    id: 'user-1',
    name: 'Sam Patel',
    email: 'sam@example.com',
    role: 'learner',
    avatarUrl: '',
  };

  beforeEach(() => {
    useUiStore.setState({ theme: 'dark', tourOpen: false });
  });

  it('renders exact required menu order with no forbidden items and toggles theme inline', async () => {
    const user = userEvent.setup();
    const onLogout = vi.fn();

    render(
      <MemoryRouter>
        <SidebarUserMenu user={sampleUser} onLogout={onLogout} />
      </MemoryRouter>,
    );

    const trigger = screen.getByRole('button', {
      name: `User menu for ${sampleUser.name}`,
    });
    expect(trigger.textContent).toContain('Learner');
    expect(trigger.textContent).not.toContain('Free');

    await user.click(trigger);

    const menu = screen.getByRole('menu', { name: 'User menu' });
    const text = menu.textContent || '';

    const emailIdx = text.indexOf(sampleUser.email);
    const settingsIdx = text.indexOf('Settings');
    const appearanceIdx = text.indexOf('Appearance');
    const helpIdx = text.indexOf('Help');
    const logoutIdx = text.indexOf('Log out');

    expect(emailIdx).toBeGreaterThanOrEqual(0);
    expect(settingsIdx).toBeGreaterThan(emailIdx);
    expect(appearanceIdx).toBeGreaterThan(settingsIdx);
    expect(helpIdx).toBeGreaterThan(appearanceIdx);
    expect(logoutIdx).toBeGreaterThan(helpIdx);

    expect(text).not.toContain('Language');
    expect(text).not.toContain('Upgrade plan');
    expect(text).not.toContain('Get apps');
    expect(text).not.toContain('Profile');

    // Inline Appearance switch updates uiStore
    await user.click(screen.getByRole('radio', { name: 'Light theme' }));
    expect(useUiStore.getState().theme).toBe('light');

    // Open Help submenu and trigger product tour
    await user.click(screen.getByRole('menuitem', { name: 'Help' }));
    expect(screen.getByRole('menuitem', { name: 'Terms' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Privacy' })).toBeTruthy();

    await user.click(
      screen.getByRole('menuitem', { name: 'Take the product tour' }),
    );
    expect(useUiStore.getState().tourOpen).toBe(true);
  });

  it('closes on Escape and restores focus to trigger', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <SidebarUserMenu user={sampleUser} onLogout={vi.fn()} />
      </MemoryRouter>,
    );

    const trigger = screen.getByRole('button', {
      name: `User menu for ${sampleUser.name}`,
    });
    await user.click(trigger);
    expect(screen.getByRole('menu', { name: 'User menu' })).toBeTruthy();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu', { name: 'User menu' })).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('keeps the top-right avatar menu limited to Profile and Settings (no Log out)', () => {
    const appLayoutSrc = fs.readFileSync(
      path.join(CLIENT_ROOT, 'src/components/layout/AppLayout.jsx'),
      'utf8',
    );
    const itemsMatch = appLayoutSrc.match(/aria-label="Profile menu"[\s\S]*?items=\{\[([\s\S]*?)\]\}/);
    expect(itemsMatch).toBeTruthy();
    const itemsBlock = itemsMatch[1];
    expect(itemsBlock).toContain("id: 'profile'");
    expect(itemsBlock).toContain("id: 'settings'");
    expect(itemsBlock.toLowerCase()).not.toContain('logout');
    expect(itemsBlock.toLowerCase()).not.toContain('log out');
  });
});
