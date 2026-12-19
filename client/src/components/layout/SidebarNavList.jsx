import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { getSidebarNavTree } from '../../lib/routes';
import { useUiStore } from '../../store/uiStore';
import { Badge, Tooltip } from '../ui';

function isChildActive(item, pathname, search) {
  if (item.matchTab) {
    if (pathname !== item.matchPath) return false;
    const params = new URLSearchParams(search);
    const currentTab = params.get('tab');
    if (!currentTab) {
      return Boolean(item.isDefaultTab);
    }
    return currentTab === item.matchTab;
  }
  return pathname === item.matchPath || pathname.startsWith(`${item.matchPath}/`);
}

function getBadgeValue(badgeKey, badges) {
  if (!badgeKey) return 0;
  return Number(badges[badgeKey] || 0);
}

export function SidebarNavList({
  collapsed = false,
  onNavigate,
  incomingPending = 0,
  chatUnread = 0,
  userRole = '',
}) {
  const { pathname, search } = useLocation();
  const routeKey = `${pathname}${search}`;
  const openNavGroups = useUiStore((s) => s.openNavGroups);
  const toggleNavGroup = useUiStore((s) => s.toggleNavGroup);
  const setNavGroupOpen = useUiStore((s) => s.setNavGroupOpen);

  // Key flyout state by routeKey so navigation auto-closes it without setState in effect
  const [flyoutState, setFlyoutState] = useState({ id: null, routeKey: '' });
  const openFlyoutId = flyoutState.routeKey === routeKey ? flyoutState.id : null;
  const setOpenFlyoutId = (id) => setFlyoutState({ id, routeKey });
  const navRef = useRef(null);

  const navTree = getSidebarNavTree(userRole);
  const badges = { incomingPending, chatUnread };

  // Auto-open the group containing the active route
  useEffect(() => {
    for (const entry of navTree) {
      if (entry.type === 'group') {
        const hasActiveChild = entry.children.some((child) =>
          isChildActive(child, pathname, search),
        );
        if (hasActiveChild && !openNavGroups.includes(entry.id)) {
          setNavGroupOpen(entry.id, true);
        }
      }
    }
  }, [pathname, search, navTree, openNavGroups, setNavGroupOpen]);

  // Close collapsed flyout on outside click or Escape
  useEffect(() => {
    if (!openFlyoutId) return undefined;
    const handlePointerDown = (event) => {
      if (!navRef.current?.contains(event.target)) {
        setFlyoutState({ id: null, routeKey: '' });
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setFlyoutState({ id: null, routeKey: '' });
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openFlyoutId]);

  return (
    <nav
      ref={navRef}
      aria-label="Workspace navigation"
      className={
        collapsed
          ? 'flex flex-col items-center gap-1 py-3 px-0'
          : 'flex flex-col gap-1 p-3'
      }
    >
      {navTree.map((entry) => {
        const Icon = entry.icon;

        if (entry.type === 'link') {
          const active = isChildActive(entry, pathname, search);
          const badgeCount = getBadgeValue(entry.badgeKey, badges);
          const linkEl = (
            <Link
              key={entry.id}
              to={entry.to}
              onClick={onNavigate}
              data-nav-control={entry.id}
              aria-current={active ? 'page' : undefined}
              className={
                collapsed
                  ? `relative h-10 w-10 p-0 gap-0 mx-auto shrink-0 flex items-center justify-center rounded-md text-sm font-medium transition-colors duration-150 ${
                      active
                        ? 'bg-accent-subtle text-accent-text'
                        : 'text-muted hover:text-foreground hover:bg-surface-raised/60'
                    }`
                  : `flex items-center gap-3 min-h-[42px] rounded-md px-3 py-2 text-sm font-medium transition-colors duration-150 whitespace-nowrap ${
                      active
                        ? 'bg-accent-subtle text-accent-text'
                        : 'text-muted hover:text-foreground hover:bg-surface-raised/60'
                    }`
              }
            >
              {Icon && (
                <Icon
                  className="h-4 w-4 shrink-0"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              )}
              {!collapsed && <span className="truncate flex-1">{entry.label}</span>}
              {!collapsed && badgeCount > 0 && (
                <Badge variant="accent" className="font-mono tabular-nums">
                  {badgeCount}
                </Badge>
              )}
              {collapsed && badgeCount > 0 && (
                <>
                  <span
                    aria-hidden="true"
                    className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-accent"
                  />
                  <span className="sr-only">
                    ({badgeCount} {entry.badgeLabel})
                  </span>
                </>
              )}
            </Link>
          );

          return collapsed ? (
            <Tooltip
              key={entry.id}
              content={badgeCount > 0 ? `${entry.label} (${badgeCount})` : entry.label}
              side="right"
              className="flex items-center justify-center"
            >
              {linkEl}
            </Tooltip>
          ) : (
            linkEl
          );
        }

        // Group entry
        const groupTotalBadge = entry.children.reduce(
          (sum, child) => sum + getBadgeValue(child.badgeKey, badges),
          0,
        );
        const hasActiveChild = entry.children.some((child) =>
          isChildActive(child, pathname, search),
        );
        const isOpen = openNavGroups.includes(entry.id);
        const panelId = `sidebar-group-${entry.id}`;

        if (collapsed) {
          const flyoutOpen = openFlyoutId === entry.id;
          return (
            <div key={entry.id} className="relative flex items-center justify-center">
              <Tooltip
                content={
                  groupTotalBadge > 0
                    ? `${entry.label} (${groupTotalBadge})`
                    : entry.label
                }
                side="right"
                className="flex items-center justify-center"
              >
                <button
                  type="button"
                  data-nav-control={entry.id}
                  aria-label={entry.label}
                  aria-expanded={flyoutOpen}
                  aria-controls={`${panelId}-flyout`}
                  onClick={() => setOpenFlyoutId(flyoutOpen ? null : entry.id)}
                  className={`relative h-10 w-10 p-0 gap-0 mx-auto shrink-0 flex items-center justify-center rounded-md text-sm font-medium transition-colors duration-150 cursor-pointer ${
                    hasActiveChild
                      ? 'bg-accent-subtle text-accent-text'
                      : 'text-muted hover:text-foreground hover:bg-surface-raised/60'
                  }`}
                >
                  {Icon && (
                    <Icon
                      className="h-4 w-4 shrink-0"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  )}
                  {groupTotalBadge > 0 && (
                    <span
                      aria-hidden="true"
                      className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-accent"
                    />
                  )}
                </button>
              </Tooltip>

              {flyoutOpen && (
                <div
                  id={`${panelId}-flyout`}
                  role="region"
                  aria-label={entry.label}
                  className="absolute left-full top-0 ml-2 z-50 w-48 rounded-lg border border-border bg-surface-raised shadow-lg p-1.5 flex flex-col gap-0.5"
                >
                  <div className="px-2.5 py-1.5 text-xs font-semibold uppercase tracking-wider text-muted border-b border-border-subtle mb-1">
                    {entry.label}
                  </div>
                  {entry.children.map((child) => {
                    const active = isChildActive(child, pathname, search);
                    const childBadge = getBadgeValue(child.badgeKey, badges);
                    return (
                      <Link
                        key={child.id}
                        to={child.to}
                        onClick={() => {
                          setOpenFlyoutId(null);
                          onNavigate?.();
                        }}
                        aria-current={active ? 'page' : undefined}
                        className={`flex items-center justify-between gap-2 min-h-[36px] rounded-md px-2.5 py-1.5 text-sm transition-colors duration-150 ${
                          active
                            ? 'bg-accent-subtle text-accent-text font-medium'
                            : 'text-foreground hover:bg-surface'
                        }`}
                      >
                        <span className="truncate">{child.label}</span>
                        {childBadge > 0 && (
                          <Badge variant="accent" className="font-mono tabular-nums">
                            {childBadge}
                          </Badge>
                        )}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        }

        return (
          <div key={entry.id} className="flex flex-col">
            <button
              type="button"
              aria-expanded={isOpen}
              aria-controls={panelId}
              onClick={() => toggleNavGroup(entry.id)}
              className={`w-full flex items-center gap-3 min-h-[42px] rounded-md px-3 py-2 text-sm font-medium transition-colors duration-150 cursor-pointer ${
                hasActiveChild && !isOpen
                  ? 'bg-accent-subtle text-accent-text'
                  : 'text-foreground hover:bg-surface-raised/60'
              }`}
            >
              {Icon && (
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    hasActiveChild ? 'text-accent-text' : 'text-muted'
                  }`}
                  aria-hidden="true"
                />
              )}
              <span className="truncate flex-1 text-left">{entry.label}</span>
              {!isOpen && groupTotalBadge > 0 && (
                <Badge
                  variant="accent"
                  className="font-mono tabular-nums"
                  aria-label={`${groupTotalBadge} unread items in ${entry.label}`}
                >
                  {groupTotalBadge}
                </Badge>
              )}
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-muted transition-transform duration-150 ${
                  isOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {isOpen && (
              <div
                id={panelId}
                className="flex flex-col gap-0.5 pl-7 pr-1 pt-0.5 pb-1"
              >
                {entry.children.map((child) => {
                  const active = isChildActive(child, pathname, search);
                  const childBadge = getBadgeValue(child.badgeKey, badges);
                  return (
                    <Link
                      key={child.id}
                      to={child.to}
                      onClick={onNavigate}
                      aria-current={active ? 'page' : undefined}
                      className={`flex items-center justify-between gap-2 min-h-[38px] rounded-md px-3 py-1.5 text-sm transition-colors duration-150 whitespace-nowrap ${
                        active
                          ? 'bg-accent-subtle text-accent-text font-medium'
                          : 'text-muted hover:text-foreground hover:bg-surface-raised/60'
                      }`}
                    >
                      <span className="truncate">{child.label}</span>
                      {childBadge > 0 && (
                        <Badge
                          variant="accent"
                          className="font-mono tabular-nums"
                          aria-label={`${childBadge} ${child.badgeLabel}`}
                        >
                          {childBadge}
                        </Badge>
                      )}
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
}
