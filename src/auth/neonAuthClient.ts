import { createAuthClient } from '@neondatabase/neon-js/auth';
import { BetterAuthReactAdapter } from '@neondatabase/neon-js/auth/react/adapters';

const configuredAuthUrl = import.meta.env.VITE_NEON_AUTH_URL;

const resolvedAuthUrl = configuredAuthUrl
  ? typeof window !== 'undefined'
    ? `${window.location.origin}/api/auth`
    : configuredAuthUrl
  : null;

export const authClient = resolvedAuthUrl
  ? createAuthClient(resolvedAuthUrl, {
      adapter: BetterAuthReactAdapter(),
    })
  : null;

export async function signOutToLanding(): Promise<void> {
  try {
    await authClient?.signOut();
  } finally {
    if (typeof window !== 'undefined') {
      window.location.assign('/');
    }
  }
}
