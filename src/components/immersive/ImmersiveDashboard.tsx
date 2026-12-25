import React, { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, Bell, CalendarDays, CheckSquare, Globe, IndianRupee, LayoutDashboard, Plug2, Settings, Sparkles, Users, Workflow, X } from 'lucide-react';
import './immersive.css';
import '../ui/module-ui.css';
import { signOutToLanding } from '../../auth/neonAuthClient';
import { useBusiness } from '../../context/BusinessContext';
import { AppShell, type AppShellNavGroup } from '../layout/AppShell';
import { useDashboardData } from '../../dashboard/dashboardApi';
import type { NavigationTab } from '../../types';
import { AuthScreen } from '../auth/AuthScreen';
import { RequireAuthentication } from '../auth/RequireAuthentication';
import { PlanetBackground } from './PlanetBackground';
import { scrollToSection, useRevealScan, useScrollProgressVar, useSectionSpy, useSessionUser } from './hooks';
import { StateBox } from './ui';
import type { SectionCtx } from './types';
import { HeroSection } from './sections/HeroSection';
import { TodaySection } from './sections/TodaySection';
import { OperationsSection } from './sections/OperationsSection';
import { WorkspaceSection } from './sections/WorkspaceSection';
import { AISection } from './sections/AISection';
import { InsightsSection } from './sections/InsightsSection';
import { ConnectedSection } from './sections/ConnectedSection';
import { FooterSection } from './sections/FooterSection';

const CustomersView = lazy(() => import('../customers/CustomersView').then(m => ({ default: m.CustomersView })));
const FinanceView = lazy(() => import('../finance/FinanceView').then(m => ({ default: m.FinanceView })));
const WorkView = lazy(() => import('../work/WorkView').then(m => ({ default: m.WorkView })));
const AnalyticsView = lazy(() => import('../analytics/AnalyticsView').then(m => ({ default: m.AnalyticsView })));
const AIIntelligenceView = lazy(() => import('../ai/AIIntelligenceView').then(m => ({ default: m.AIIntelligenceView })));
const AlertsView = lazy(() => import('../alerts/AlertsView').then(m => ({ default: m.AlertsView })));
const WebResearchView = lazy(() => import('../webResearch/WebResearchView').then(m => ({ default: m.WebResearchView })));
const AutomationsView = lazy(() => import('../automations/AutomationsView').then(m => ({ default: m.AutomationsView })));
const IntegrationsView = lazy(() => import('../integrations/IntegrationsView').then(m => ({ default: m.IntegrationsView })));
const SettingsView = lazy(() => import('../settings/SettingsView').then(m => ({ default: m.SettingsView })));
const TodayView = lazy(() => import('../today/TodayView').then(m => ({ default: m.TodayView })));

const SECTIONS = [
  { id: 'today', label: 'Today' }, { id: 'operations', label: 'Operations' }, { id: 'workspace', label: 'Workspace' },
  { id: 'ai', label: 'AI' }, { id: 'insights', label: 'Insights' }, { id: 'connected', label: 'Connected' },
];
const SECTION_IDS = ['hero', ...SECTIONS.map(s => s.id)];
const MODULE_TITLE: Record<NavigationTab, string> = {
  overview: 'Workspace', today: 'Today', customers: 'Customers', finance: 'Finance', work: 'Work',
  analytics: 'Analytics', ai: 'AI intelligence', automations: 'Automations', alerts: 'Alerts', integrations: 'Integrations', 'web-research': 'Web Research', settings: 'Settings',
};
const MODULE_TABS = new Set<NavigationTab>(['today', 'customers', 'finance', 'work', 'analytics', 'ai', 'automations', 'alerts', 'integrations', 'web-research', 'settings']);
const tabFromHash = (): NavigationTab => { const h = window.location.hash.replace(/^#\/?/, '') as NavigationTab; return MODULE_TABS.has(h) ? h : 'overview'; };
const THEME_KEY = 'look-through.theme';

/** Navigation groups reflect modules that actually exist; sub-modules stay inside their parent view. */
const NAV_GROUPS: AppShellNavGroup[] = [
  { label: 'Workspace', items: [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'today', label: 'Today', icon: CalendarDays },
  ] },
  { label: 'Business', items: [
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'finance', label: 'Finance', icon: IndianRupee },
    { id: 'work', label: 'Tasks', icon: CheckSquare },
    { id: 'automations', label: 'Automations', icon: Workflow },
  ] },
  { label: 'Intelligence', items: [
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'ai', label: 'AI intelligence', icon: Sparkles },
    { id: 'web-research', label: 'Web research', icon: Globe },
  ] },
  { label: 'System', items: [
    { id: 'alerts', label: 'Notifications', icon: Bell },
    { id: 'integrations', label: 'Integrations', icon: Plug2 },
    { id: 'settings', label: 'Settings', icon: Settings },
  ] },
];

function renderModule(tab: NavigationTab): React.ReactNode {
  const guarded = (node: React.ReactNode, capability: 'personal' | 'organization' | 'permission' = 'organization') => <RequireAuthentication capability={capability}>{node}</RequireAuthentication>;
  switch (tab) {
    case 'today': return <TodayView />;
    case 'customers': return guarded(<CustomersView />);
    case 'finance': return guarded(<FinanceView />);
    case 'work': return guarded(<WorkView />);
    case 'analytics': return guarded(<AnalyticsView />);
    case 'ai': return guarded(<AIIntelligenceView />, 'permission');
    case 'automations': return guarded(<AutomationsView />, 'permission');
    case 'alerts': return guarded(<AlertsView />);
    case 'web-research': return guarded(<WebResearchView />, 'permission');
    case 'integrations': return guarded(<IntegrationsView />, 'permission');
    case 'settings': return guarded(<SettingsView />, 'personal');
    default: return null;
  }
}

/**
 * The continuous scrolling workspace that replaces the sidebar dashboard.
 * One WebGL planet sits behind everything; module pages (customers, finance, …) open in a glass
 * layer over it, keep browser history through `#<tab>`, and keep their existing auth guards.
 */
export const ImmersiveDashboard: React.FC = () => {
  const { activeTab, setActiveTab, setIsCommandMenuOpen, setIsCreateModalOpen, setIsNotificationsOpen, alerts } = useBusiness();
  const { state: sessionState, user } = useSessionUser();
  const dash = useDashboardData();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const savedScroll = useRef(0);
  const [dark, setDark] = useState(() => { try { return window.localStorage.getItem(THEME_KEY) !== 'light'; } catch { return true; } });
  const [authOpen, setAuthOpen] = useState(false);
  const inModule = activeTab !== 'overview';

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
    try { window.localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light'); } catch { /* storage unavailable */ }
  }, [dark]);

  // direct route access + browser history: /dashboard#customers
  useEffect(() => { const t = tabFromHash(); if (t !== 'overview') setActiveTab(t); }, [setActiveTab]);
  useEffect(() => {
    const onPop = () => setActiveTab(tabFromHash());
    window.addEventListener('popstate', onPop);
    window.addEventListener('hashchange', onPop);
    return () => { window.removeEventListener('popstate', onPop); window.removeEventListener('hashchange', onPop); };
  }, [setActiveTab]);
  useEffect(() => {
    const want = activeTab === 'overview' ? '' : `#${activeTab}`;
    if (window.location.hash !== want) window.history.pushState({ tab: activeTab }, '', `${window.location.pathname}${want}`);
  }, [activeTab]);

  const openModule = useCallback((tab: NavigationTab) => {
    if (tab === 'overview') { setActiveTab('overview'); return; }
    if (activeTab === 'overview') savedScroll.current = window.scrollY;
    setActiveTab(tab);
  }, [activeTab, setActiveTab]);

  useLayoutEffect(() => {
    if (inModule) window.scrollTo(0, 0);
    else window.scrollTo(0, savedScroll.current);
  }, [inModule, activeTab]);

  const goSection = useCallback((id: string) => {
    if (activeTab !== 'overview') { setActiveTab('overview'); window.setTimeout(() => scrollToSection(id), 80); } else scrollToSection(id);
  }, [activeTab, setActiveTab]);

  useEffect(() => {
    if (!authOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setAuthOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [authOpen]);
  useEffect(() => { if (sessionState === 'authenticated') setAuthOpen(false); }, [sessionState]);

  useScrollProgressVar(rootRef, !inModule);
  const active = useSectionSpy(SECTION_IDS, !inModule);
  useRevealScan(rootRef, `${inModule}:${sessionState}:${dash.isLoading}:${Boolean(dash.data)}:${Boolean(dash.error)}`);

  const ctx: SectionCtx = useMemo(() => ({
    sessionState, user, data: dash.data, error: dash.error, isLoading: dash.isLoading || sessionState === 'initializing',
    mutate: dash.mutate, openModule, goSection, openAuth: () => setAuthOpen(true),
  }), [sessionState, user, dash.data, dash.error, dash.isLoading, dash.mutate, openModule, goSection]);

  const toggleTheme = () => setDark(v => !v);
  const unreadAlerts = alerts.filter(alert => !alert.isRead).length;

  return (
    <div ref={rootRef} className="lt-immersive" data-theme={dark ? 'dark' : 'light'}>
      <PlanetBackground paused={inModule || authOpen} light={!dark} />
      <AppShell
        navGroups={NAV_GROUPS}
        activeId={activeTab}
        activeLabel={MODULE_TITLE[activeTab]}
        onNavigate={(id) => openModule(id as NavigationTab)}
        sectionLinks={inModule ? undefined : SECTIONS.map(section => ({ id: section.id, label: section.label }))}
        activeSection={active}
        onSection={goSection}
        onOpenSearch={() => setIsCommandMenuOpen(true)}
        onCreate={() => setIsCreateModalOpen(true)}
        onOpenNotifications={() => setIsNotificationsOpen(true)}
        unreadCount={unreadAlerts}
        theme={dark ? 'dark' : 'light'}
        onToggleTheme={toggleTheme}
        sessionState={sessionState}
        user={user}
        onSignIn={() => setAuthOpen(true)}
        onSignOut={() => void signOutToLanding()}
      >
        {inModule ? (
          <main className="lt-module-wrap">
            <div className="lt-module">
              <Suspense fallback={<StateBox kind="loading" />}>{renderModule(activeTab)}</Suspense>
            </div>
          </main>
        ) : (
          <main className="lt-page">
            <HeroSection ctx={ctx} />
            <TodaySection ctx={ctx} />
            <OperationsSection ctx={ctx} />
            <WorkspaceSection ctx={ctx} />
            <AISection ctx={ctx} />
            <InsightsSection ctx={ctx} />
            <ConnectedSection ctx={ctx} dark={dark} onTheme={toggleTheme} />
            <FooterSection ctx={ctx} />
          </main>
        )}
      </AppShell>

      {authOpen && (
        <div className="lt-auth-overlay" role="dialog" aria-modal="true" aria-label="Sign in">
          <button className="lt-icon-btn lt-auth-close" onClick={() => setAuthOpen(false)} aria-label="Close sign in"><X /></button>
          <AuthScreen />
        </div>
      )}
    </div>
  );
};
export default ImmersiveDashboard;
