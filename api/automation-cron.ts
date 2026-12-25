import { timingSafeEqual } from 'node:crypto'
import { processDueTriggers } from '../src/server/modules/automations/triggers.js'
import {
  fail,
  handleAutomationError,
  type AutomationApiRequest,
  type AutomationApiResponse,
} from '../src/server/modules/automations/http.js'

function headerValue(req: AutomationApiRequest, name: string): string {
  const raw = req.headers?.[name] ?? req.headers?.[name.toLowerCase()]
  return Array.isArray(raw) ? raw[0] ?? '' : raw ?? ''
}

function authorized(req: AutomationApiRequest, secret: string): boolean {
  const provided = headerValue(req, 'authorization').replace(/^Bearer\s+/i, '').trim()
  if (!provided) return false
  const expectedBuffer = Buffer.from(secret)
  const providedBuffer = Buffer.from(provided)
  if (expectedBuffer.length !== providedBuffer.length) return false
  return timingSafeEqual(expectedBuffer, providedBuffer)
}

/**
 * Scheduler entry point for processing due triggers across organizations.
 * Requires CRON_SECRET to be configured server-side (see README/report). If it is not set,
 * the endpoint is disabled and returns 503 rather than running unauthenticated.
 */
export default async function handler(req: AutomationApiRequest, res: AutomationApiResponse) {
  res.setHeader?.('Content-Type', 'application/json; charset=utf-8')
  res.setHeader?.('Cache-Control', 'no-store')
  try {
    if (req.method !== 'GET' && req.method !== 'POST') {
      return fail(res, 405, 'METHOD_NOT_ALLOWED', 'GET or POST is required.')
    }
    const secret = process.env.CRON_SECRET
    if (!secret) {
      return fail(res, 503, 'CRON_NOT_CONFIGURED', 'Scheduled automation processing is not configured.')
    }
    if (!authorized(req, secret)) {
      return fail(res, 401, 'UNAUTHENTICATED', 'A valid scheduler credential is required.')
    }
    const data = await processDueTriggers()
    return res.status(200).json({ ok: true, data })
  } catch (error) {
    return handleAutomationError(
      res,
      error,
      'automation-cron',
      'AUTOMATION_TRIGGER_FAILED',
      'Due automation triggers could not be processed.'
    )
  }
}
