import { requireOrganizationContext, requirePermission } from '../src/server/modules/authentication/session.js'
import { processDueTriggers } from '../src/server/modules/automations/triggers.js'
import {
  fail,
  handleAutomationError,
  type AutomationApiRequest,
  type AutomationApiResponse,
} from '../src/server/modules/automations/http.js'

/**
 * Authenticated, org-scoped trigger check. Runs due schedules and overdue invoice/task events
 * for the caller's organization only. Intended to be invoked from the Automations UI or by a
 * configured scheduler; it never processes another organization's automations.
 */
export default async function handler(req: AutomationApiRequest, res: AutomationApiResponse) {
  res.setHeader?.('Content-Type', 'application/json; charset=utf-8')
  try {
    const context = await requireOrganizationContext(req)
    requirePermission(context, 'automations.execute')
    if (req.method !== 'POST') {
      return fail(res, 405, 'METHOD_NOT_ALLOWED', 'POST is required.')
    }
    const data = await processDueTriggers(context.organizationId)
    return res.status(200).json({ ok: true, data })
  } catch (error) {
    return handleAutomationError(
      res,
      error,
      'automation-triggers',
      'AUTOMATION_TRIGGER_FAILED',
      'Due automation triggers could not be processed.'
    )
  }
}
