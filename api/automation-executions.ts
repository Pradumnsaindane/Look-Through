import { requireOrganizationContext, requirePermission } from '../src/server/modules/authentication/session.js'
import {
  getExecution,
  listExecutionHistory,
  retryExecution,
  runAutomation,
  runTest,
} from '../src/server/modules/automations/service.js'
import {
  bodyOf,
  fail,
  firstValue,
  handleAutomationError,
  textValue,
  type AutomationApiRequest,
  type AutomationApiResponse,
} from '../src/server/modules/automations/http.js'

const RATE_LIMIT_WINDOW_MS = 60_000
const RATE_LIMIT_MAX_REQUESTS = 60
const limitStore = new Map<string, { count: number; resetAt: number }>()

export function _clearAutomationRunRateLimitForTests(): void {
  limitStore.clear()
}

function checkRateLimit(key: string, now = Date.now()): boolean {
  const current = limitStore.get(key)
  if (!current || current.resetAt <= now) {
    limitStore.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS })
    return true
  }
  if (current.count >= RATE_LIMIT_MAX_REQUESTS) return false
  current.count += 1
  limitStore.set(key, current)
  return true
}

function pageNumber(value: unknown, fallback: number): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 1 ? Math.floor(parsed) : fallback
}

export default async function handler(req: AutomationApiRequest, res: AutomationApiResponse) {
  res.setHeader?.('Content-Type', 'application/json; charset=utf-8')
  try {
    const context = await requireOrganizationContext(req)
    const actor = {
      organizationId: context.organizationId,
      userId: context.userId,
      permissions: context.permissions,
    }
    const query = req.query ?? {}
    const body = bodyOf(req)

    if (req.method === 'GET') {
      requirePermission(context, 'automations.read')
      const id = textValue(firstValue(query.id), 64)
      if (id) {
        return res.status(200).json({ ok: true, data: await getExecution(actor, id) })
      }
      const data = await listExecutionHistory(actor, {
        automationId: firstValue(query.automationId) || undefined,
        status: firstValue(query.status) || undefined,
        mode: firstValue(query.mode) || undefined,
        page: pageNumber(firstValue(query.page), 1),
        pageSize: pageNumber(firstValue(query.pageSize), 20),
      })
      return res.status(200).json({ ok: true, data })
    }

    if (req.method === 'POST') {
      requirePermission(context, 'automations.execute')
      if (!checkRateLimit(`${context.organizationId}:${context.userId}`)) {
        return fail(res, 429, 'RATE_LIMITED', 'Too many execution requests. Please wait a moment and try again.')
      }
      const action = textValue(body.action, 40)
      if (action === 'test') {
        const data = await runTest(actor, { automationId: body.automationId, sample: body.sample })
        return res.status(200).json({ ok: true, data })
      }
      if (action === 'run') {
        const data = await runAutomation(actor, {
          automationId: body.automationId,
          sample: body.sample,
          approval: body.approval,
        })
        return res.status(200).json({ ok: true, data })
      }
      if (action === 'retry') {
        const data = await retryExecution(actor, { executionId: body.executionId, approval: body.approval })
        return res.status(200).json({ ok: true, data })
      }
      return fail(res, 422, 'VALIDATION_ERROR', 'Choose a supported execution action: test, run or retry.')
    }

    return fail(res, 405, 'METHOD_NOT_ALLOWED', 'Unsupported execution operation.')
  } catch (error) {
    return handleAutomationError(
      res,
      error,
      'automation-executions',
      'EXECUTION_OPERATION_FAILED',
      'The automation execution request could not be completed.'
    )
  }
}
