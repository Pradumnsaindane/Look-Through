import { scrapeWebResearch as scrapeWebResearchImpl, WebResearchError, getWebResearchCachedResult } from '../src/server/modules/webResearch/contextDevClient.js'
import { SsrfBlockedError } from '../src/server/modules/webResearch/ssrf.js'

type AuthContext = { userId: string; organizationId: string; roles: string[]; permissions: string[] }
type AuthErrorLike = Error & { status?: number; code?: string }

type Request = { method?: string; query?: Record<string, string | string[] | undefined>; body?: unknown; headers?: Record<string, string | string[] | undefined> }
type Response = { status: (code: number) => Response; json: (body: unknown) => Response; setHeader?: (name: string, value: string) => void }

type LimitEntry = { count: number; resetAt: number }
const RATE_LIMIT_WINDOW_MS = 60_000
const RATE_LIMIT_MAX_REQUESTS = 8 // per org+user per minute (instance-local, best-effort)
const rateLimitStore = new Map<string, LimitEntry>()

const fail = (res: Response, status: number, code: string, message: string) => res.status(status).json({ ok: false, error: { code, message } })

function readUrl(req: Request): string | null {
  const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body as Record<string, unknown> : null
  if (!body) return null
  const url = body.url
  return typeof url === 'string' ? url : null
}

export function _clearWebResearchRateLimitForTests(): void {
  rateLimitStore.clear()
}

function checkRateLimit(key: string, now = Date.now()): { ok: true } | { ok: false; retryAfterSeconds: number } {
  const current = rateLimitStore.get(key)
  if (!current || current.resetAt <= now) {
    rateLimitStore.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS })
    return { ok: true }
  }
  if (current.count >= RATE_LIMIT_MAX_REQUESTS) {
    return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000)) }
  }
  current.count += 1
  rateLimitStore.set(key, current)
  return { ok: true }
}

type Deps = {
  requireOrganizationContext: (req: Request) => Promise<AuthContext>
  requirePermission: (context: AuthContext, permission: string) => void
  scrapeWebResearch: typeof scrapeWebResearchImpl
  getWebResearchCachedResult: typeof getWebResearchCachedResult
}

async function loadDefaultDeps(): Promise<Deps> {
  const auth = await import('../src/server/modules/authentication/session.js')
  return {
    requireOrganizationContext: auth.requireOrganizationContext as Deps['requireOrganizationContext'],
    requirePermission: auth.requirePermission as Deps['requirePermission'],
    scrapeWebResearch: scrapeWebResearchImpl,
    getWebResearchCachedResult,
  }
}

function authFailure(res: Response, error: unknown) {
  const e = error as AuthErrorLike
  if (e && typeof e.status === 'number' && typeof e.code === 'string' && typeof e.message === 'string') {
    return res.status(e.status).json({ ok: false, error: { code: e.code, message: e.message } })
  }
  console.error('[auth] request failed', error)
  return res.status(500).json({ ok: false, error: { code: 'AUTHORIZATION_FAILED', message: 'The request could not be authorized.' } })
}

export async function handleWebResearch(req: Request, res: Response, deps?: Deps) {
  res.setHeader?.('Content-Type', 'application/json; charset=utf-8')
  if (req.method !== 'POST') return fail(res, 405, 'METHOD_NOT_ALLOWED', 'POST is required.')

  const d = deps ?? await loadDefaultDeps()
  try {
    const context = await d.requireOrganizationContext(req)
    d.requirePermission(context, 'ai.read')

    const url = readUrl(req)
    if (typeof url !== 'string' || !url.trim()) return fail(res, 422, 'VALIDATION_ERROR', 'A valid URL is required.')

    // Check cache for previously validated/normalized successful captures (no upstream quota consumed).
    const cached = d.getWebResearchCachedResult({ url, organizationId: context.organizationId })
    if (cached) return res.status(200).json({ ok: true, data: cached })

    const limitKey = `${context.organizationId}:${context.userId}`
    const limit = checkRateLimit(limitKey)
    if (!limit.ok) {
      res.setHeader?.('Retry-After', String(limit.retryAfterSeconds))
      return fail(res, 429, 'RATE_LIMITED', 'Too many capture requests. Please wait before trying again.')
    }

    // scrapeWebResearch performs full SSRF validation before any upstream call.
    const result = await d.scrapeWebResearch({ url, organizationId: context.organizationId })
    return res.status(200).json({ ok: true, data: result })
  } catch (error) {
    if ((error as AuthErrorLike)?.name === 'AuthError') return authFailure(res, error)
    if (error instanceof SsrfBlockedError) return fail(res, 400, error.code, error.message)
    if (error instanceof WebResearchError) {
      if (error.status >= 500) console.error('[web-research] capture failed:', { code: error.code })
      return fail(res, error.status, error.code, error.message)
    }
    console.error('[web-research] unexpected failure')
    return fail(res, 500, 'WEB_RESEARCH_FAILED', 'The web capture could not be completed.')
  }
}


export default async function handler(req: Request, res: Response) {
  return handleWebResearch(req, res, await loadDefaultDeps())
}
