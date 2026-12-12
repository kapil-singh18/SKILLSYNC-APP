import { Menu, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';
import { getEnabledAppNavRoutes } from '../../lib/routes';
import { useUiStore } from '../../store/uiStore';
import { Drawer, IconButton, Tooltip } from '../ui';
import { Logo } from './Logo';
import { ThemeToggle } from './ThemeToggle';

function SidebarNavList({ collapsed = false, onNavigate }) {
  const navRoutes = getEnabledAppNavRoutes();

  return (
    <nav aria-label="Workspace navigation" className="flex flex-col gap-1 p-3">
      {navRoutes.map((route) => {
        const Icon = route.nav.icon;
        const link = (
          <NavLink
            key={route.path}
            to={route.path}
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex items-center gap-3 min-h-[44px] rounded-md px-3 py-2 text-sm font-medium transition-colors duration-150 whitespace-nowrap ${
                collapsed ? 'justify-center px-0' : ''
              } ${
                isActive
                  ? 'bg-accent-subtle text-accent-text'
                  : 'text-muted hover:text-foreground hover:bg-surface'
              }`
            }
          >
            {Icon && <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />}
            {!collapsed && <span className="truncate">{route.nav.label}</span>}
          </NavLink>
        );

        if (collapsed) {
          return (
            <Tooltip key={route.path} content={route.nav.label} side="right">
              {link}
            </Tooltip>
          );
        }

        return link;
      })}
    </nav>
  );
}

export function AppLayout({ children }) {
  const sidebarCollapsed = useUiStore((s) => s.sidebarCollapsed);
  const toggleSidebarCollapsed = useUiStore((s) => s.toggleSidebarCollapsed);
  const mobileSidebarOpen = useUiStore((s) => s.mobileSidebarOpen);
  const setMobileSidebarOpen = useUiStore((s) => s.setMobileSidebarOpen);

  return (
    <div className="min-h-screen flex bg-background text-foreground">
      {/* Desktop collapsible sidebar */}
      <aside
        aria-label="Sidebar"
        className={`hidden lg:flex flex-col shrink-0 border-r border-border-subtle bg-surface transition-[width] duration-200 ${
          sidebarCollapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <div
          className={`h-16 border-b border-border-subtle flex items-center shrink-0 ${
            sidebarCollapsed ? 'justify-center px-2' : 'px-5'
          }`}
        >
          <Link
            to="/dashboard"
            aria-label="SkillSync dashboard"
            className="inline-flex items-center min-h-[40px] rounded-md"
          >
            <Logo collapsed={sidebarCollapsed} />
          </Link>
        </div>

        <div className="flex-1 overflow-y-auto">
          <SidebarNavList collapsed={sidebarCollapsed} />
        </div>
      </aside>

      {/* Mobile slide-in Drawer sidebar */}
      <Drawer
        open={mobileSidebarOpen}
        onClose={() => setMobileSidebarOpen(false)}
        side="left"
        title="SkillSync"
      >
        <SidebarNavList
          collapsed={false}
          onNavigate={() => setMobileSidebarOpen(false)}
        />
      </Drawer>

      {/* Main workspace column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 border-b border-border-subtle bg-background/85 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <IconButton
              aria-label="Open navigation menu"
              className="lg:hidden"
              onClick={() => setMobileSidebarOpen(true)}
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </IconButton>

            <IconButton
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden lg:inline-flex"
              onClick={toggleSidebarCollapsed}
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="h-5 w-5" aria-hidden="true" />
              ) : (
                <PanelLeftClose className="h-5 w-5" aria-hidden="true" />
              )}
            </IconButton>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            {/* Empty user menu slot reserved for Module 2 Auth */}
            <div className="empty:hidden" data-slot="user-menu" />
          </div>
        </header>

        <main className="flex-1 w-full p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
