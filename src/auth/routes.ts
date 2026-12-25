export type AppRoute = 'landing' | 'login' | 'signup' | 'dashboard' | 'not_found'

export function normalizePathname(pathname: string): string {
  if (!pathname || pathname === '/') return '/'
  const trimmed = pathname.replace(/\/+$/, '')
  return trimmed || '/'
}

export function resolveAppRoute(pathname: string): AppRoute {
  const path = normalizePathname(pathname)
  if (path === '/' || path === '/intro') return 'landing'
  if (path === '/login') return 'login'
  if (path === '/signup') return 'signup'
  if (path === '/dashboard') return 'dashboard'
  return 'not_found'
}
