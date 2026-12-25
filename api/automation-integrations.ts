import { requireOrganizationContext, requirePermission } from '../src/server/modules/authentication/session'
import { getIntegrations } from '../src/server/modules/automations/service'
import {
  fail,
  handleAutomationError,
  type AutomationApiRequest,
  type AutomationApiResponse,
} from '../src/server/modules/automations/http'

export default async function handler(req: AutomationApiRequest, res: AutomationApiResponse) {
  res.setHeader?.('Content-Type', 'application/json; charset=utf-8')
  try {
    const context = await requireOrganizationContext(req)
    requirePermission(context, 'automations.read')
    if (req.method !== 'GET') {
      return fail(res, 405, 'METHOD_NOT_ALLOWED', 'GET is required.')
    }
    const data = await getIntegrations({
      organizationId: context.organizationId,
      userId: context.userId,
      permissions: context.permissions,
    })
    return res.status(200).json({ ok: true, data })
  } catch (error) {
    return handleAutomationError(
      res,
      error,
      'automation-integrations',
      'AUTOMATION_INTEGRATIONS_FAILED',
      'Automation integrations could not be loaded.'
    )
  }
}
