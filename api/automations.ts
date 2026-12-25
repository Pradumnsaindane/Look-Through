import { requireOrganizationContext, requirePermission } from '../src/server/modules/authentication/session.js'
import {
  activateAutomation,
  createAutomation,
  deactivateAutomation,
  deleteAutomation,
  getAutomation,
  getIntegrations,
  getOverview,
  getTemplates,
  getTestData,
  listAutomations,
  saveDraft,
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
    const view = firstValue(query.view)

    if (view === 'templates' || view === 'integrations') {
      if (req.method !== 'GET') {
        return fail(res, 405, 'METHOD_NOT_ALLOWED', 'GET is required.')
      }
      requirePermission(context, 'automations.read')
      const data = view === 'templates' ? await getTemplates(actor) : await getIntegrations(actor)
      return res.status(200).json({ ok: true, data })
    }

    if (req.method === 'GET') {
      requirePermission(context, 'automations.read')
      if (view === 'overview') {
        return res.status(200).json({ ok: true, data: await getOverview(actor) })
      }
      if (view === 'test-data') {
        return res.status(200).json({ ok: true, data: await getTestData(actor) })
      }
      const id = textValue(firstValue(query.id), 64)
      if (id) {
        return res.status(200).json({ ok: true, data: await getAutomation(actor, id) })
      }
      const data = await listAutomations(actor, {
        status: firstValue(query.status) || undefined,
        category: firstValue(query.category) || undefined,
        q: firstValue(query.q) || undefined,
      })
      return res.status(200).json({ ok: true, data })
    }

    if (req.method === 'POST') {
      const action = textValue(body.action, 40)
      if (action === 'activate') {
        requirePermission(context, 'automations.activate')
        const id = textValue(body.id) || textValue(body.automationId)
        return res.status(200).json({ ok: true, data: await activateAutomation(actor, id) })
      }
      if (action === 'deactivate') {
        requirePermission(context, 'automations.activate')
        const id = textValue(body.id) || textValue(body.automationId)
        return res.status(200).json({ ok: true, data: await deactivateAutomation(actor, id) })
      }
      requirePermission(context, 'automations.create')
      const created = await createAutomation(actor, body)
      return res.status(201).json({ ok: true, data: created })
    }

    if (req.method === 'PATCH') {
      requirePermission(context, 'automations.update')
      const id = textValue(body.id) || textValue(firstValue(query.id))
      const updated = await saveDraft(actor, {
        id,
        name: body.name,
        description: body.description,
        category: body.category,
        definition: body.definition,
      })
      return res.status(200).json({ ok: true, data: updated })
    }

    if (req.method === 'DELETE') {
      requirePermission(context, 'automations.delete')
      const id = textValue(body.id) || textValue(firstValue(query.id))
      return res.status(200).json({ ok: true, data: await deleteAutomation(actor, id) })
    }

    return fail(res, 405, 'METHOD_NOT_ALLOWED', 'Unsupported automation operation.')
  } catch (error) {
    return handleAutomationError(
      res,
      error,
      'automations',
      'AUTOMATION_OPERATION_FAILED',
      'The automation request could not be completed.'
    )
  }
}
