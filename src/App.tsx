import React, { useEffect, useState } from 'react';
import { resolveAppRoute } from './auth/routes';
import { AuthGate } from './components/auth/AuthGate';
import { AuthScreen } from './components/auth/AuthScreen';
import { useSessionUser } from './components/immersive/hooks';
import { goTo } from './components/landing/navigation';
import { CommandMenu } from './components/layout/CommandMenu';
import { UniversalCreateModal } from './components/layout/UniversalCreateModal';
import { AIActionModal } from './components/layout/AIActionModal';
import { NotificationDrawer } from './components/layout/NotificationDrawer';
import { ToastContainer } from './components/layout/ToastContainer';
import { ImmersiveDashboard } from './components/immersive/ImmersiveDashboard';
import { ProductStory } from './components/dashboard/ProductStory';
import { PrivacyPolicyPage } from './components/landing/PrivacyPolicy';
const THEME_KEY = 'look-through.theme';

const IntroPage: React.FC = () => {
  const [dark, setDark] = useState(() => {
    try {
      const stored = window.localStorage.getItem(THEME_KEY);
      if (stored === 'light') return false;
      if (stored === 'dark') return true;
    } catch {
      /* storage unavailable */
    }
    return document.documentElement.classList.contains('dark') || window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
    try {
      window.localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light');
    } catch {
      /* storage unavailable */
    }
  }, [dark]);

  const toggleTheme = () => setDark((value) => !value);

  return <ProductStory dark={dark} onThemeToggle={toggleTheme} />;
};

const AuthRoute: React.FC<{ mode: 'login' | 'signup' }> = ({ mode }) => {
  const { state } = useSessionUser();

  useEffect(() => {
    if (state === 'authenticated') {
      goTo('/dashboard');
    }
  }, [state]);

  if (state === 'initializing') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[var(--surface)] text-sm text-[var(--muted)]">
        Checking your session…
      </main>
    );
  }

  if (state === 'authenticated') return null;

  return <AuthScreen key={mode} initialMode={mode} />;
};

const NotFoundPage: React.FC = () => (
  <main className="flex min-h-screen items-center justify-center bg-[var(--surface)] px-6 text-[var(--ink)]">
    <section className="max-w-md text-center">
      <p className="ledger-mono text-xs ledger-muted">404 / NOT FOUND</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight">This view does not exist.</h1>
      <p className="mt-3 text-sm leading-6 ledger-muted">Return to the product story or open the dashboard from a known route.</p>
      <div className="mt-6 flex justify-center gap-3">
        <a className="ledger-button" href="/">Home</a>
        <a className="ledger-button" href="/dashboard">Dashboard</a>
      </div>
    </section>
  </main>
);

export function App() {
  const [path, setPath] = useState(() => window.location.pathname);

  useEffect(() => {
    const onPopState = () => setPath(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  if (path === '/privacy-policy') return <PrivacyPolicyPage />;
  const route = resolveAppRoute(path);
  if (route === 'landing') return <IntroPage />;
  if (route === 'login') return <AuthRoute mode="login" />;
  if (route === 'signup') return <AuthRoute mode="signup" />;
  if (route !== 'dashboard') return <NotFoundPage />;

  return (
    <AuthGate>
      <ImmersiveDashboard />
      <div className="lt-portal">
        <CommandMenu /><UniversalCreateModal /><AIActionModal /><NotificationDrawer /><ToastContainer />
      </div>
    </AuthGate>
  );
}
export default App;
