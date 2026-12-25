import React from 'react';
import { authClient } from '../../auth/neonAuthClient';
import { AuthScreen } from './AuthScreen';

export const AuthGate: React.FC<React.PropsWithChildren> = ({ children }) => {
  if (!authClient) return <AuthScreen initialMode="login" />;
  const session = authClient.useSession() as { isPending: boolean; data?: { user?: unknown } | null };
  if (session.isPending) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[var(--surface)] text-sm text-[var(--muted)]">
        Checking your session…
      </main>
    );
  }
  if (!session.data?.user) return <AuthScreen initialMode="login" />;
  return <>{children}</>;
};
