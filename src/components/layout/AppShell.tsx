import React, { useEffect, useId, useRef, useState } from 'react';
import {
  Bell,
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Plus,
  Search,
  Settings,
  Sun,
  X,
  type LucideIcon,
} from 'lucide-react';
import { LookThroughMark } from '../brand/LookThroughMark';
import './app-shell.css';

export interface AppShellNavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  badge?: number;
}

export interface AppShellNavGroup {
  label: string;
  items: AppShellNavItem[];
}

export interface AppShellSectionLink {
  id: string;
  label: string;
}

interface AppShellProps {
  navGroups: AppShellNavGroup[];
  activeId: string;
  activeLabel: string;
  onNavigate: (id: string) => void;
  sectionLinks?: AppShellSectionLink[];
  activeSection?: string;
  onSection?: (id: string) => void;
  onOpenSearch: () => void;
  onCreate: () => void;
  onOpenNotifications: () => void;
  unreadCount?: number;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  sessionState: 'initializing' | 'guest' | 'authenticated';
  user: { name?: string | null; email?: string | null } | null;
  onSignIn: () => void;
  onSignOut: () => void;
  children: React.ReactNode;
}

const COLLAPSE_KEY = 'look-through.shell-collapsed';

function readCollapsed(): boolean {
  try {
    return window.localStorage.getItem(COLLAPSE_KEY) === 'true';
  } catch {
    return false;
  }
}

const initials = (name?: string | null, email?: string | null): string => {
  const source = (name || email || 'L').trim();
  const parts = source.split(/[\s@._-]+/).filter(Boolean);
  return (parts.length > 1 ? `${parts[0][0]}${parts[1][0]}` : source.slice(0, 2)).toUpperCase();
};

/**
 * Shared authenticated application shell. It owns only layout/navigation chrome;
 * module rendering, routing, data fetching and auth behaviour stay in the caller.
 */
export const AppShell: React.FC<AppShellProps> = ({
  navGroups,
  activeId,
  activeLabel,
  onNavigate,
  sectionLinks,
  activeSection,
  onSection,
  onOpenSearch,
  onCreate,
  onOpenNotifications,
  unreadCount = 0,
  theme,
  onToggleTheme,
  sessionState,
  user,
  onSignIn,
  onSignOut,
  children,
}) => {
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement | null>(null);
  const menuId = useId();

  useEffect(() => {
    try {
      window.localStorage.setItem(COLLAPSE_KEY, collapsed ? 'true' : 'false');
    } catch {
      /* storage unavailable */
    }
  }, [collapsed]);

  useEffect(() => {
    if (!mobileOpen && !profileOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setMobileOpen(false);
      setProfileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen, profileOpen]);

  useEffect(() => {
    if (!profileOpen) return;
    const onPointer = (event: MouseEvent) => {
      if (!profileRef.current?.contains(event.target as Node)) setProfileOpen(false);
    };
    window.addEventListener('mousedown', onPointer);
    return () => window.removeEventListener('mousedown', onPointer);
  }, [profileOpen]);

  const navigate = (id: string) => {
    setMobileOpen(false);
    onNavigate(id);
  };

  const displayName = user?.name || user?.email?.split('@')[0] || 'Workspace guest';
  const workspaceHint = user?.email || (sessionState === 'authenticated' ? 'Organization workspace' : 'Preview session');

  const renderNav = (isMobile: boolean) => (
    <nav className="lt-app-nav" aria-label="Workspace navigation">
      {navGroups.map((group) => (
        <div className="lt-app-nav-group" key={group.label}>
          <p className="lt-app-nav-label">{group.label}</p>
          {group.items.map((item) => {
            const Icon = item.icon;
            const isActive = activeId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`lt-app-nav-item${isActive ? ' is-active' : ''}${collapsed && !isMobile ? ' is-compact' : ''}`}
                onClick={() => navigate(item.id)}
                aria-current={isActive ? 'page' : undefined}
                title={collapsed && !isMobile ? item.label : undefined}
              >
                <Icon aria-hidden="true" />
                {(!collapsed || isMobile) && <span>{item.label}</span>}
                {(!collapsed || isMobile) && item.badge !== undefined && item.badge > 0 && (
                  <span className="lt-app-nav-count">{item.badge}</span>
                )}
              </button>
            );
          })}
        </div>
      ))}
    </nav>
  );

  return (
    <div className={`lt-app-shell${collapsed ? ' is-collapsed' : ''}`}>
      <a href="#lt-main" className="lt-skip">Skip to content</a>
      <aside className="lt-app-sidebar" aria-label="Primary sidebar">
        <button type="button" className="lt-app-brand" onClick={() => navigate(navGroups[0]?.items[0]?.id ?? 'overview')} aria-label="Look Through home">
          <LookThroughMark />
          {!collapsed && <span>LOOK THROUGH</span>}
        </button>

        <div className="lt-app-workspace" title={workspaceHint}>
          <span className="lt-app-workspace-avatar">LT</span>
          {!collapsed && (
            <span className="lt-app-workspace-copy">
              <strong>Workspace</strong>
              <small>{workspaceHint}</small>
            </span>
          )}
        </div>

        <div className="lt-app-sidebar-scroll">{renderNav(false)}</div>

        <button
          type="button"
          className="lt-app-collapse"
          onClick={() => setCollapsed((value) => !value)}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronsRight aria-hidden="true" /> : <><ChevronsLeft aria-hidden="true" /><span>Collapse</span></>}
        </button>
      </aside>

      {mobileOpen && (
        <div className="lt-app-mobile-overlay" onClick={() => setMobileOpen(false)}>
          <div
            className="lt-app-mobile-panel"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="lt-app-mobile-head">
              <LookThroughMark />
              <button type="button" className="lt-app-icon-btn" onClick={() => setMobileOpen(false)} aria-label="Close navigation"><X /></button>
            </div>
            {renderNav(true)}
          </div>
        </div>
      )}

      <div className="lt-app-body">
        <header className="lt-app-topbar">
          <div className="lt-app-topbar-left">
            <button type="button" className="lt-app-icon-btn lt-app-mobile-toggle" onClick={() => setMobileOpen(true)} aria-label="Open navigation" aria-expanded={mobileOpen}>
              <Menu />
            </button>
            <div className="lt-app-breadcrumb" aria-label="Breadcrumb">
              <span>Workspace</span>
              <span aria-hidden="true">/</span>
              <strong>{activeLabel}</strong>
            </div>
            {sectionLinks && sectionLinks.length > 0 && (
              <div className="lt-app-sections" role="navigation" aria-label="Workspace sections">
                {sectionLinks.map((section) => (
                  <button
                    key={section.id}
                    type="button"
                    onClick={() => onSection?.(section.id)}
                    aria-current={activeSection === section.id ? 'true' : undefined}
                  >
                    {section.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="lt-app-topbar-actions">
            <button type="button" className="lt-app-search" onClick={onOpenSearch} aria-label="Search workspace or open command menu" aria-controls={menuId}>
              <Search aria-hidden="true" />
              <span>Search</span>
              <kbd>⌘K</kbd>
            </button>
            <button type="button" className="lt-app-icon-btn" onClick={onOpenNotifications} aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}>
              <Bell aria-hidden="true" />
              {unreadCount > 0 && <span className="lt-app-badge">{Math.min(unreadCount, 99)}</span>}
            </button>
            <button type="button" className="lt-app-icon-btn" onClick={onToggleTheme} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}>
              {theme === 'dark' ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
            </button>
            <button type="button" className="lt-app-primary" onClick={onCreate} aria-label="Create a new record">
              <Plus aria-hidden="true" /><span>Create</span>
            </button>
            <div className="lt-app-profile-wrap" ref={profileRef}>
              <button
                type="button"
                className="lt-app-profile"
                onClick={() => setProfileOpen((value) => !value)}
                aria-expanded={profileOpen}
                aria-haspopup="menu"
                aria-label={`Account menu for ${displayName}`}
              >
                <span className="lt-app-avatar">{initials(user?.name, user?.email)}</span>
                <ChevronDown aria-hidden="true" />
              </button>
              {profileOpen && (
                <div className="lt-app-profile-menu" id={menuId} role="menu" aria-label="Account">
                  <div className="lt-app-profile-id">
                    <strong>{displayName}</strong>
                    <span>{user?.email || sessionState}</span>
                  </div>
                  <button type="button" role="menuitem" onClick={() => { setProfileOpen(false); navigate('settings'); }}>
                    <Settings aria-hidden="true" /> Settings
                  </button>
                  {sessionState === 'authenticated' ? (
                    <button type="button" role="menuitem" onClick={() => { setProfileOpen(false); onSignOut(); }}>
                      <LogOut aria-hidden="true" /> Sign out
                    </button>
                  ) : (
                    <button type="button" role="menuitem" onClick={() => { setProfileOpen(false); onSignIn(); }}>
                      <LogIn aria-hidden="true" /> Sign in
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>
        <main className="lt-app-content" id="lt-main">{children}</main>
      </div>
    </div>
  );
};

export default AppShell;
