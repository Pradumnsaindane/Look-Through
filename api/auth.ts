import {
  AuthError,
  authFailure,
  fetchVerifiedSession,
  getNeonAuthBaseUrl,
} from '../src/server/modules/authentication/session.js'
import { provisionUserWorkspace } from '../src/server/modules/authentication/provisioning.js'

type AuthRequest = {
  method?: string
  url?: string
  query?: Record<string, string | string[] | undefined>
  body?: unknown
  headers?: Record<string, string | string[] | undefined>
}

type AuthResponse = {
  status: (code: number) => AuthResponse
  json: (body: unknown) => AuthResponse
  send?: (body: string) => AuthResponse
  setHeader: (name: string, value: string | string[]) => void
}

function getHeader(req: AuthRequest, name: string): string {
  const value = req.headers?.[name] ?? req.headers?.[name.toLowerCase()]
  return Array.isArray(value) ? value[0] ?? '' : value ?? ''
}

function isHttpsRequest(req: AuthRequest): boolean {
  const forwardedProto = getHeader(req, 'x-forwarded-proto').toLowerCase()
  if (forwardedProto) return forwardedProto.split(',')[0].trim() === 'https'
  const host = getHeader(req, 'host').toLowerCase()
  return Boolean(host && !host.startsWith('localhost') && !host.startsWith('127.0.0.1'))
}

export function rewriteSetCookieForSameOrigin(rawCookie: string, isHttps: boolean): string {
  const parts = rawCookie.split(';').map((part) => part.trim()).filter(Boolean)
  if (parts.length === 0) return rawCookie

  const nameValue = parts[0]
  const cookieName = nameValue.split('=')[0]?.trim() ?? ''
  const hasSecurePrefix = cookieName.startsWith('__Secure-') || cookieName.startsWith('__Host-')

  const filtered: string[] = [nameValue]
  let hasPath = false

  for (let i = 1; i < parts.length; i += 1) {
    const attr = parts[i]
    const lower = attr.toLowerCase()
    if (lower.startsWith('domain=')) continue
    if (lower.startsWith('path=')) {
      filtered.push('Path=/')
      hasPath = true
      continue
    }
    if (lower === 'secure') {
      if (isHttps || hasSecurePrefix) filtered.push('Secure')
      continue
    }
    if (lower.startsWith('samesite=')) {
      if (!isHttps && lower === 'samesite=none') {
        filtered.push('SameSite=Lax')
      } else {
        filtered.push(attr)
      }
      continue
    }
    filtered.push(attr)
  }

  if (!hasPath) filtered.push('Path=/')
  return filtered.join('; ')
}

function extractAuthPath(req: AuthRequest): string {
  const queryPath = req.query?.__auth_path
  if (Array.isArray(queryPath)) return queryPath.join('/').replace(/^\/+/, '')
  if (typeof queryPath === 'string' && queryPath.trim()) return queryPath.trim().replace(/^\/+/, '')
  const rawUrl = (req.url ?? '').split('?')[0]
  if (rawUrl.startsWith('/api/auth/')) return rawUrl.slice('/api/auth/'.length).replace(/^\/+/, '')
  return ''
}

function buildTargetUrl(baseUrl: string, authPath: string, query?: Record<string, string | string[] | undefined>): string {
  const cleanPath = authPath.replace(/^\/+/, '')
  const url = new URL(`${baseUrl}${cleanPath ? `/${cleanPath}` : ''}`)
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (key === '__auth_path' || value === undefined) continue
      if (Array.isArray(value)) {
        for (const item of value) url.searchParams.append(key, item)
      } else {
        url.searchParams.append(key, value)
      }
    }
  }
  return url.toString()
}

function serializeBody(body: unknown): string | undefined {
  if (body === undefined || body === null) return undefined
  if (typeof body === 'string') return body
  return JSON.stringify(body)
}

async function handleBootstrap(req: AuthRequest, res: AuthResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: { code: 'METHOD_NOT_ALLOWED', message: 'POST is required.' } })
  }
  const session = await fetchVerifiedSession(req)
  const userId = session?.user?.id
  const email = session?.user?.email
  if (!userId || !email) {
    throw new AuthError(401, 'UNAUTHENTICATED', 'Sign in to continue.')
  }
  const bodyObj = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {}
  const organizationName = typeof bodyObj.organizationName === 'string' ? bodyObj.organizationName : undefined
  const workspace = await provisionUserWorkspace(
    { id: userId, email, name: session.user?.name },
    { organizationName }
  )
  return res.status(200).json({ ok: true, data: workspace })
}

export default async function handler(req: AuthRequest, res: AuthResponse) {
  const authPath = extractAuthPath(req)

  try {
    if (authPath === 'bootstrap') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      return await handleBootstrap(req, res)
    }

    const baseUrl = getNeonAuthBaseUrl()
    const targetUrl = buildTargetUrl(baseUrl, authPath, req.query)
    const method = (req.method ?? 'GET').toUpperCase()

    const upstreamHeaders: Record<string, string> = {
      origin: new URL(baseUrl).origin,
    }
    const cookie = getHeader(req, 'cookie')
    if (cookie) upstreamHeaders.cookie = cookie
    const authorization = getHeader(req, 'authorization')
    if (authorization) upstreamHeaders.authorization = authorization
    const contentType = getHeader(req, 'content-type')
    if (contentType) upstreamHeaders['content-type'] = contentType
    else if (method !== 'GET' && method !== 'HEAD') upstreamHeaders['content-type'] = 'application/json'
    const clientInfo = getHeader(req, 'x-neon-client-info')
    if (clientInfo) upstreamHeaders['x-neon-client-info'] = clientInfo

    const body = method === 'GET' || method === 'HEAD' ? undefined : serializeBody(req.body)
    const upstream = await fetch(targetUrl, {
      method,
      headers: upstreamHeaders,
      body,
      cache: 'no-store',
    })

    const isHttps = isHttpsRequest(req)
    const rawCookies =
      typeof upstream.headers.getSetCookie === 'function'
        ? upstream.headers.getSetCookie()
        : upstream.headers.get('set-cookie')
          ? [upstream.headers.get('set-cookie') as string]
          : []

    if (rawCookies.length > 0) {
      res.setHeader(
        'Set-Cookie',
        rawCookies.map((cookieStr) => rewriteSetCookieForSameOrigin(cookieStr, isHttps))
      )
    }

    const authJwt = upstream.headers.get('set-auth-jwt')
    if (authJwt) res.setHeader('set-auth-jwt', authJwt)

    const upstreamContentType = upstream.headers.get('content-type') || 'application/json; charset=utf-8'
    res.setHeader('Content-Type', upstreamContentType)

    const text = await upstream.text()

    if (authPath === 'sign-up/email' && upstream.ok && text) {
      try {
        const parsed = JSON.parse(text) as {
          user?: { id?: string; email?: string; name?: string | null }
          session?: unknown
        }
        if (parsed.user?.id && parsed.user?.email && parsed.session) {
          await provisionUserWorkspace({
            id: parsed.user.id,
            email: parsed.user.email,
            name: parsed.user.name,
          })
        }
      } catch (provisionError) {
        console.warn('[auth] post-signup workspace provisioning deferred to bootstrap:', provisionError)
      }
    }

    if (upstreamContentType.includes('application/json') && text) {
      try {
        return res.status(upstream.status).json(JSON.parse(text))
      } catch {
        // fall through to raw send
      }
    }
    if (typeof res.send === 'function') {
      return res.status(upstream.status).send(text)
    }
    return res.status(upstream.status).json(text ? { raw: text } : {})
  } catch (error) {
    if (error instanceof AuthError) return authFailure(res, error)
    console.error('[auth] proxy request failed:', error)
    return res.status(502).json({
      ok: false,
      error: {
        code: 'AUTH_UPSTREAM_UNAVAILABLE',
        message: 'Authentication service is temporarily unavailable. Please try again.',
      },
    })
  }
}
