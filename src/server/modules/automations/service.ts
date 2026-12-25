import { and, asc, desc, eq, inArray } from 'drizzle-orm'
import { AppError } from '../../../shared/errors/AppError.js'
import {
  ACTION_DEFINITIONS,
  AUTOMATION_CATEGORIES,
  AUTOMATION_TEMPLATES,
  getActionDefinition,
  getTriggerDefinition,
} from '../../../shared/automations/catalog.js'
import {
  formatValidationErrors,
  normalizeDefinitionIds,
  validateWorkflowDefinition,
} from '../../../shared/automations/validation.js'
import type {
  AutomationCapabilities,
  AutomationDetail,
  AutomationIntegrationsResponse,
  AutomationOverview,
  AutomationProviderInfo,
  AutomationRunResponse,
  AutomationSummary,
  AutomationTestResultResponse,
  ExecutionDetail,
  ExecutionStepRecord,
  ExecutionSummary,
  WorkflowDefinition,
} from '../../../shared/automations/types.js'
import { db } from '../../persistence/drizzle.js'
import {
  automationExecutions,
  automationExecutionSteps,
  automationTriggers,
  automationVersions,
  automations,
  customers,
  invoices,
  tasks,
  type AutomationExecutionRow,
  type AutomationRow,
  type AutomationVersionRow,
} from '../../persistence/schema.js'
import { executeNativeAction } from './actions.js'
import {
  computeNextRun,
  MAX_TOTAL_EXECUTION_MS,
  runDefinition,
  type ExecutionContext,
  type StepExecution,
} from './engine.js'
import {
  capabilitiesFromPermissions,
  daysPastDue,
  findAutomation,
  findExecutionByEventKey,
  findExecutionWithMeta,
  findRetryChild,
  findTriggerForAutomation,
  findVersion,
  insertAuditEvent,
  isUuid,
  listIntegrationRows,
  listTriggers,
  listVersions,
  loadAutomationDetail,
  loadExecutionDetail,
  loadOverviewExecutionStats,
  loadTestData,
  queryExecutions,
  resolveActorPermissions,
  summarizeAutomations,
  updateTriggerRunState,
} from './repository.js'
import { safeErrorMessage, sanitizeForHistory } from './sanitize.js'

export interface AutomationActor {
  organizationId: string
  userId: string
  permissions: string[]
}

function assertActorPermission(actor: AutomationActor, permission: string): void {
  if (!actor.permissions.includes(permission)) {
    throw new AppError('FORBIDDEN', 'You do not have permission for this operation.', 403)
  }
}

function validationError(errors: string[]): AppError {
  return new AppError('VALIDATION_ERROR', formatValidationErrors(errors) || 'The workflow definition is invalid.', 422)
}

function validateDefinitionOrThrow(input: unknown): WorkflowDefinition {
  const result = validateWorkflowDefinition(normalizeDefinitionIds(input))
  if (!result.ok) throw validationError(result.errors)
  return result.definition
}

function text(value: unknown, max = 500): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

function objectValue(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
}

function isUniqueViolation(error: unknown): boolean {
  const candidate = error as { code?: string; message?: string } | null
  return Boolean(candidate && (candidate.code === '23505' || String(candidate.message ?? '').includes('duplicate key')))
}

export async function getOverview(actor: AutomationActor): Promise<AutomationOverview> {
  assertActorPermission(actor, 'automations.read')
  const capabilities = capabilitiesFromPermissions(actor.permissions)
  const rows = await db
    .select()
    .from(automations)
    .where(eq(automations.organizationId, actor.organizationId))
    .orderBy(desc(automations.updatedAt))
  const summaries = await summarizeAutomations(actor.organizationId, rows)
  const [stats, executions] = await Promise.all([
    loadOverviewExecutionStats(actor.organizationId),
    queryExecutions(actor.organizationId, { page: 1, pageSize: 8 }),
  ])
  const resolved = stats.successful30d + stats.failed30d > 0
    ? Math.round((stats.successful30d / (stats.successful30d + stats.failed30d)) * 100)
    : null
  return {
    stats: {
      total: summaries.length,
      active: summaries.filter((row) => row.status === 'active').length,
      drafts: summaries.filter((row) => row.status === 'draft').length,
      paused: summaries.filter((row) => row.status === 'paused').length,
      executions30d: stats.executions30d,
      successful30d: stats.successful30d,
      failed30d: stats.failed30d,
      successRate: resolved,
    },
    activeAutomations: summaries.filter((row) => row.status === 'active').slice(0, 5),
    recentExecutions: executions.rows,
    capabilities,
  }
}

export async function listAutomations(
  actor: AutomationActor,
  filters: { status?: string; category?: string; q?: string } = {}
): Promise<{ rows: AutomationSummary[]; capabilities: AutomationCapabilities }> {
  assertActorPermission(actor, 'automations.read')
  const conditions = [eq(automations.organizationId, actor.organizationId)]
  if (filters.status && ['draft', 'active', 'paused', 'archived'].includes(filters.status)) {
    conditions.push(eq(automations.status, filters.status))
  }
  if (filters.category && AUTOMATION_CATEGORIES.some((item) => item.id === filters.category)) {
    conditions.push(eq(automations.category, filters.category))
  }
  const rows = await db
    .select()
    .from(automations)
    .where(and(...conditions))
    .orderBy(desc(automations.updatedAt))
  const summaries = await summarizeAutomations(actor.organizationId, rows)
  const query = text(filters.q, 120).toLowerCase()
  const filtered = query
    ? summaries.filter((row) => row.name.toLowerCase().includes(query) || row.description.toLowerCase().includes(query))
    : summaries
  return { rows: filtered, capabilities: capabilitiesFromPermissions(actor.permissions) }
}

export async function getAutomation(actor: AutomationActor, id: string): Promise<AutomationDetail> {
  assertActorPermission(actor, 'automations.read')
  if (!isUuid(id)) throw new AppError('VALIDATION_ERROR', 'A valid automation id is required.', 422)
  const detail = await loadAutomationDetail(actor.organizationId, id)
  if (!detail) throw new AppError('NOT_FOUND', 'Automation not found.', 404)
  return detail
}

export async function createAutomation(
  actor: AutomationActor,
  input: {
    name?: unknown
    description?: unknown
    category?: unknown
    templateId?: unknown
    definition?: unknown
  }
): Promise<AutomationDetail> {
  assertActorPermission(actor, 'automations.create')
  const templateId = text(input.templateId, 80)
  const template = templateId ? AUTOMATION_TEMPLATES.find((item) => item.id === templateId) : null
  if (templateId && !template) throw new AppError('NOT_FOUND', 'Automation template not found.', 404)

  const templatePreview = template ? AUTOMATION_TEMPLATES.find((item) => item.id === templateId) : null
  const rawName = text(input.name, 120) || templatePreview?.name || ''
  if (!rawName) throw new AppError('VALIDATION_ERROR', 'An automation name is required.', 422)
  const description = text(input.description, 2000) || templatePreview?.description || ''
  const category =
    text(input.category, 40) ||
    templatePreview?.category ||
    'general'
  if (!AUTOMATION_CATEGORIES.some((item) => item.id === category)) {
    throw new AppError('VALIDATION_ERROR', 'Choose a valid automation category.', 422)
  }
  const definition = validateDefinitionOrThrow(input.definition ?? templatePreview?.definition)
  const now = new Date()

  const [created] = await db
    .insert(automations)
    .values({
      organizationId: actor.organizationId,
      name: rawName,
      description,
      category,
      status: 'draft',
      createdBy: actor.userId,
      updatedBy: actor.userId,
      updatedAt: now,
    })
    .returning()
  if (!created) throw new AppError('AUTOMATION_CREATE_FAILED', 'The automation could not be created.', 500)

  const [version] = await db
    .insert(automationVersions)
    .values({
      organizationId: actor.organizationId,
      automationId: created.id,
      versionNumber: 1,
      status: 'draft',
      definition,
      createdBy: actor.userId,
    })
    .returning()
  if (!version) throw new AppError('AUTOMATION_CREATE_FAILED', 'The automation version could not be created.', 500)

  await db.insert(automationTriggers).values({
    organizationId: actor.organizationId,
    automationId: created.id,
    versionId: version.id,
    type: definition.trigger.type,
    config: definition.trigger.config,
    enabled: false,
    nextRunAt: null,
  })

  await insertAuditEvent({
    organizationId: actor.organizationId,
    actorId: actor.userId,
    action: 'automation.created',
    entityType: 'automation',
    entityId: created.id,
    requestId: crypto.randomUUID(),
    afterData: { name: created.name, category: created.category, templateId: templateId || null, triggerType: definition.trigger.type },
  })
  return getAutomation(actor, created.id)
}

export async function saveDraft(
  actor: AutomationActor,
  input: {
    id: unknown
    name?: unknown
    description?: unknown
    category?: unknown
    definition?: unknown
  }
): Promise<AutomationDetail> {
  assertActorPermission(actor, 'automations.update')
  const id = text(input.id, 64)
  if (!isUuid(id)) throw new AppError('VALIDATION_ERROR', 'A valid automation id is required.', 422)
  const existing = await findAutomation(actor.organizationId, id)
  if (!existing) throw new AppError('NOT_FOUND', 'Automation not found.', 404)

  const nextName = input.name !== undefined ? text(input.name, 120) : existing.name
  if (!nextName) throw new AppError('VALIDATION_ERROR', 'An automation name is required.', 422)
  const nextDescription = input.description !== undefined ? text(input.description, 2000) : existing.description
  const nextCategory = input.category !== undefined ? text(input.category, 40) : existing.category
  if (!AUTOMATION_CATEGORIES.some((item) => item.id === nextCategory)) {
    throw new AppError('VALIDATION_ERROR', 'Choose a valid automation category.', 422)
  }

  let definition: WorkflowDefinition | null = null
  if (input.definition !== undefined) definition = validateDefinitionOrThrow(input.definition)

  const now = new Date()
  let draftRow: AutomationVersionRow | null = null
  if (definition) {
    const versions = await listVersions(actor.organizationId, id)
    const currentDraft = versions.find((version) => version.status === 'draft') ?? null
    if (currentDraft) {
      const [updated] = await db
        .update(automationVersions)
        .set({ definition })
        .where(
          and(
            eq(automationVersions.organizationId, actor.organizationId),
            eq(automationVersions.automationId, id),
            eq(automationVersions.id, currentDraft.id)
          )
        )
        .returning()
      draftRow = updated ?? { ...currentDraft, definition }
    } else {
      const nextNumber = (versions[0]?.versionNumber ?? 0) + 1
      const [created] = await db
        .insert(automationVersions)
        .values({
          organizationId: actor.organizationId,
          automationId: id,
          versionNumber: nextNumber,
          status: 'draft',
          definition,
          createdBy: actor.userId,
        })
        .returning()
      draftRow = created ?? null
    }
  }

  const [updatedAutomation] = await db
    .update(automations)
    .set({
      name: nextName,
      description: nextDescription,
      category: nextCategory,
      updatedBy: actor.userId,
      updatedAt: now,
    })
    .where(and(eq(automations.organizationId, actor.organizationId), eq(automations.id, id)))
    .returning()

  if (definition && draftRow && (!updatedAutomation?.currentVersionId || updatedAutomation.status !== 'active')) {
    const triggerRow = await findTriggerForAutomation(actor.organizationId, id)
    if (triggerRow) {
      await db
        .update(automationTriggers)
        .set({
          type: definition.trigger.type,
          config: definition.trigger.config,
          versionId: draftRow.id,
          updatedAt: now,
        })
        .where(
          and(
            eq(automationTriggers.organizationId, actor.organizationId),
            eq(automationTriggers.id, triggerRow.id)
          )
        )
    }
  }

  await insertAuditEvent({
    organizationId: actor.organizationId,
    actorId: actor.userId,
    action: 'automation.draft_saved',
    entityType: 'automation',
    entityId: id,
    requestId: crypto.randomUUID(),
    beforeData: { name: existing.name, category: existing.category },
    afterData: {
      name: nextName,
      category: nextCategory,
      triggerType: definition?.trigger.type ?? null,
      actionCount: definition?.actions.length ?? null,
    },
  })
  return getAutomation(actor, id)
}

export async function activateAutomation(actor: AutomationActor, id: string): Promise<AutomationDetail> {
  assertActorPermission(actor, 'automations.activate')
  if (!isUuid(id)) throw new AppError('VALIDATION_ERROR', 'A valid automation id is required.', 422)
  const existing = await findAutomation(actor.organizationId, id)
  if (!existing) throw new AppError('NOT_FOUND', 'Automation not found.', 404)

  const versions = await listVersions(actor.organizationId, id)
  const draft = versions.find((version) => version.status === 'draft') ?? null
  const target = draft ?? mapVersionFromRows(versions, existing)
  if (!target) throw new AppError('VALIDATION_ERROR', 'Save a workflow draft before activating this automation.', 422)
  const definition = validateDefinitionOrThrow(target.definition)
  const now = new Date()

  await db
    .update(automationVersions)
    .set({ status: 'archived' })
    .where(
      and(
        eq(automationVersions.organizationId, actor.organizationId),
        eq(automationVersions.automationId, id),
        eq(automationVersions.status, 'published')
      )
    )
  await db
    .update(automationVersions)
    .set({ status: 'published', publishedAt: now })
    .where(
      and(
        eq(automationVersions.organizationId, actor.organizationId),
        eq(automationVersions.id, target.id)
      )
    )
  await db
    .update(automations)
    .set({
      status: 'active',
      currentVersionId: target.id,
      updatedBy: actor.userId,
      updatedAt: now,
    })
    .where(and(eq(automations.organizationId, actor.organizationId), eq(automations.id, id)))

  const nextRunAt = definition.trigger.type === 'schedule' ? computeNextRun(definition.trigger.config, now) : null
  const triggerRow = await findTriggerForAutomation(actor.organizationId, id)
  if (triggerRow && triggerRow.automationId === id) {
    await db
      .update(automationTriggers)
      .set({
        type: definition.trigger.type,
        config: definition.trigger.config,
        versionId: target.id,
        enabled: true,
        nextRunAt,
        updatedAt: now,
      })
      .where(
        and(
          eq(automationTriggers.organizationId, actor.organizationId),
          eq(automationTriggers.id, triggerRow.id)
        )
      )
  } else {
    await db.insert(automationTriggers).values({
      organizationId: actor.organizationId,
      automationId: id,
      versionId: target.id,
      type: definition.trigger.type,
      config: definition.trigger.config,
      enabled: true,
      nextRunAt,
    })
  }

  await insertAuditEvent({
    organizationId: actor.organizationId,
    actorId: actor.userId,
    action: 'automation.activated',
    entityType: 'automation',
    entityId: id,
    requestId: crypto.randomUUID(),
    beforeData: { status: existing.status, currentVersionId: existing.currentVersionId },
    afterData: { status: 'active', versionId: target.id, triggerType: definition.trigger.type },
  })
  return getAutomation(actor, id)
}

function mapVersionFromRows(
  versions: AutomationVersionRow[],
  automation: AutomationRow
): { id: string; definition: WorkflowDefinition; versionNumber: number; status: string } | null {
  const current = versions.find((version) => version.id === automation.currentVersionId)
  const published = versions.find((version) => version.status === 'published')
  const candidate = current ?? published
  if (!candidate) return null
  return {
    id: candidate.id,
    definition: candidate.definition as WorkflowDefinition,
    versionNumber: candidate.versionNumber,
    status: candidate.status,
  }
}

export async function deactivateAutomation(actor: AutomationActor, id: string): Promise<AutomationDetail> {
  assertActorPermission(actor, 'automations.activate')
  if (!isUuid(id)) throw new AppError('VALIDATION_ERROR', 'A valid automation id is required.', 422)
  const existing = await findAutomation(actor.organizationId, id)
  if (!existing) throw new AppError('NOT_FOUND', 'Automation not found.', 404)
  const now = new Date()
  await db
    .update(automations)
    .set({ status: 'paused', updatedBy: actor.userId, updatedAt: now })
    .where(and(eq(automations.organizationId, actor.organizationId), eq(automations.id, id)))
  const triggers = await listTriggers(actor.organizationId, id)
  for (const trigger of triggers) {
    await updateTriggerRunState(actor.organizationId, trigger.id, { enabled: false, nextRunAt: null })
  }
  await insertAuditEvent({
    organizationId: actor.organizationId,
    actorId: actor.userId,
    action: 'automation.paused',
    entityType: 'automation',
    entityId: id,
    requestId: crypto.randomUUID(),
    beforeData: { status: existing.status },
    afterData: { status: 'paused' },
  })
  return getAutomation(actor, id)
}

export async function deleteAutomation(actor: AutomationActor, id: string): Promise<{ id: string }> {
  assertActorPermission(actor, 'automations.delete')
  if (!isUuid(id)) throw new AppError('VALIDATION_ERROR', 'A valid automation id is required.', 422)
  const existing = await findAutomation(actor.organizationId, id)
  if (!existing) throw new AppError('NOT_FOUND', 'Automation not found.', 404)
  await db
    .delete(automations)
    .where(and(eq(automations.organizationId, actor.organizationId), eq(automations.id, id)))
  await insertAuditEvent({
    organizationId: actor.organizationId,
    actorId: actor.userId,
    action: 'automation.deleted',
    entityType: 'automation',
    entityId: id,
    requestId: crypto.randomUUID(),
    beforeData: { name: existing.name, category: existing.category, status: existing.status },
  })
  return { id }
}

function nowTokens(now: Date): Record<string, unknown> {
  return {
    'now.date': now.toISOString().slice(0, 10),
    'now.hour': now.getUTCHours(),
    'now.weekday': now.getUTCDay(),
  }
}

function customerData(customer: {
  id: string
  name: string
  email?: string | null
  phone?: string | null
  status: string
}): Record<string, unknown> {
  return {
    'customer.id': customer.id,
    'customer.name': customer.name,
    'customer.email': customer.email ?? '',
    'customer.phone': customer.phone ?? '',
    'customer.status': customer.status,
  }
}

function manualValues(sample: Record<string, unknown>): Record<string, string | number | boolean> {
  const values = objectValue(sample.values)
  const data: Record<string, string | number | boolean> = {}
  for (const [key, value] of Object.entries(values)) {
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      if (key.startsWith('input.') || key === 'title' || key === 'notes') data[key] = value
    }
  }
  return data
}

export async function resolveRunData(
  organizationId: string,
  definition: WorkflowDefinition,
  sample: unknown,
  mode: 'live' | 'test',
  now: Date = new Date()
): Promise<Record<string, unknown>> {
  const sampleObject = objectValue(sample)
  const base = { ...nowTokens(now), 'trigger.source': definition.trigger.type, 'automation.name': '' }
  const trigger = getTriggerDefinition(definition.trigger.type)

  if (trigger.type === 'manual' || trigger.type === 'schedule') {
    const values = manualValues(sampleObject)
    return {
      ...base,
      'input.title': String(values['input.title'] ?? values.title ?? '').slice(0, 300),
      'input.notes': String(values['input.notes'] ?? values.notes ?? '').slice(0, 2000),
    }
  }

  if (trigger.type === 'customer_created') {
    let customerId = text(sampleObject.customerId, 64)
    if (customerId && !isUuid(customerId)) throw new AppError('VALIDATION_ERROR', 'A valid customer id is required.', 422)
    let customer: { id: string; name: string; email: string | null; phone: string | null; status: string } | undefined
    if (customerId) {
      const [row] = await db
        .select()
        .from(customers)
        .where(and(eq(customers.organizationId, organizationId), eq(customers.id, customerId)))
        .limit(1)
      customer = row
      if (!customer) throw new AppError('NOT_FOUND', 'The selected customer was not found in this workspace.', 404)
    } else if (mode === 'test') {
      const [row] = await db
        .select()
        .from(customers)
        .where(eq(customers.organizationId, organizationId))
        .orderBy(desc(customers.updatedAt))
        .limit(1)
      customer = row
      if (!customer) throw new AppError('VALIDATION_ERROR', 'Add a customer to this workspace before testing this trigger.', 422)
    } else {
      throw new AppError('VALIDATION_ERROR', 'Select a customer to run this workflow with.', 422)
    }
    return { ...base, ...customerData(customer) }
  }

  if (trigger.type === 'invoice_overdue') {
    let invoiceId = text(sampleObject.invoiceId, 64)
    if (invoiceId && !isUuid(invoiceId)) throw new AppError('VALIDATION_ERROR', 'A valid invoice id is required.', 422)
    let row:
      | {
          id: string
          number: string
          status: string
          totalMinor: number
          dueAt: Date | null
          customerName: string | null
        }
      | undefined
    if (invoiceId) {
      const [found] = await db
        .select({
          id: invoices.id,
          number: invoices.number,
          status: invoices.status,
          totalMinor: invoices.totalMinor,
          dueAt: invoices.dueAt,
          customerName: customers.name,
        })
        .from(invoices)
        .leftJoin(
          customers,
          and(eq(customers.id, invoices.customerId), eq(customers.organizationId, organizationId))
        )
        .where(and(eq(invoices.organizationId, organizationId), eq(invoices.id, invoiceId)))
        .limit(1)
      row = found
      if (!row) throw new AppError('NOT_FOUND', 'The selected invoice was not found in this workspace.', 404)
    } else if (mode === 'test') {
      const [found] = await db
        .select({
          id: invoices.id,
          number: invoices.number,
          status: invoices.status,
          totalMinor: invoices.totalMinor,
          dueAt: invoices.dueAt,
          customerName: customers.name,
        })
        .from(invoices)
        .leftJoin(
          customers,
          and(eq(customers.id, invoices.customerId), eq(customers.organizationId, organizationId))
        )
        .where(
          and(
            eq(invoices.organizationId, organizationId),
            inArray(invoices.status, ['sent', 'overdue'])
          )
        )
        .orderBy(asc(invoices.dueAt))
        .limit(1)
      row = found
      if (!row) throw new AppError('VALIDATION_ERROR', 'Add an unpaid invoice to this workspace before testing this trigger.', 422)
    } else {
      throw new AppError('VALIDATION_ERROR', 'Select an invoice to run this workflow with.', 422)
    }
    return {
      ...base,
      'invoice.id': row.id,
      'invoice.number': row.number,
      'invoice.status': row.status,
      'invoice.total_minor': row.totalMinor,
      'invoice.due_at': row.dueAt ? new Date(row.dueAt).toISOString() : '',
      'invoice.days_overdue': daysPastDue(row.dueAt, now),
      'invoice.customer_name': row.customerName ?? '',
    }
  }

  // task_overdue
  let taskId = text(sampleObject.taskId, 64)
  if (taskId && !isUuid(taskId)) throw new AppError('VALIDATION_ERROR', 'A valid task id is required.', 422)
  let task: { id: string; title: string; status: string; priority: string; dueAt: Date | null } | undefined
  if (taskId) {
    const [found] = await db
      .select({
        id: tasks.id,
        title: tasks.title,
        status: tasks.status,
        priority: tasks.priority,
        dueAt: tasks.dueAt,
      })
      .from(tasks)
      .where(and(eq(tasks.organizationId, organizationId), eq(tasks.id, taskId)))
      .limit(1)
    task = found
    if (!task) throw new AppError('NOT_FOUND', 'The selected task was not found in this workspace.', 404)
  } else if (mode === 'test') {
    const [found] = await db
      .select({
        id: tasks.id,
        title: tasks.title,
        status: tasks.status,
        priority: tasks.priority,
        dueAt: tasks.dueAt,
      })
      .from(tasks)
      .where(and(eq(tasks.organizationId, organizationId), inArray(tasks.status, ['todo', 'in_progress'])))
      .orderBy(asc(tasks.dueAt))
      .limit(1)
    task = found
    if (!task) throw new AppError('VALIDATION_ERROR', 'Add an open task to this workspace before testing this trigger.', 422)
  } else {
    throw new AppError('VALIDATION_ERROR', 'Select a task to run this workflow with.', 422)
  }
  return {
    ...base,
    'task.id': task.id,
    'task.title': task.title,
    'task.priority': task.priority,
    'task.status': task.status,
    'task.due_at': task.dueAt ? new Date(task.dueAt).toISOString() : '',
    'task.days_overdue': daysPastDue(task.dueAt, now),
  }
}

function requiresExplicitApproval(definition: WorkflowDefinition): boolean {
  return definition.actions.some((action) => {
    const def = getActionDefinition(action.actionKey)
    return def.requiresApproval || def.destructive
  })
}

export interface ExecuteWorkflowRunInput {
  organizationId: string
  automation: AutomationRow
  definition: WorkflowDefinition
  versionId: string | null
  triggerId: string | null
  triggerSource: string
  triggerEventKey?: string | null
  mode: 'live' | 'test'
  data: Record<string, unknown>
  inputRecord: unknown
  permissions: string[]
  approval: boolean
  actorId: string | null
  attempt?: number
  maxAttempts?: number
  retryOf?: string | null
  now?: Date
}

export interface ExecuteWorkflowRunResult {
  executionId: string | null
  deduplicated: boolean
  status: string | null
}

function storedInputRecord(inputRecord: unknown): unknown {
  return sanitizeForHistory(inputRecord)
}

async function insertStepRow(
  organizationId: string,
  automationId: string,
  executionId: string,
  step: StepExecution
): Promise<void> {
  await db.insert(automationExecutionSteps).values({
    organizationId,
    executionId,
    automationId,
    stepId: step.stepId,
    stepIndex: step.stepIndex,
    stepType: step.stepType,
    stepName: step.stepName,
    actionKey: step.actionKey,
    status: step.status,
    attempt: step.attempt,
    input: sanitizeForHistory(step.input),
    output: sanitizeForHistory(step.output),
    errorCode: step.errorCode,
    errorMessage: step.errorMessage,
    startedAt: new Date(step.startedAt),
    completedAt: new Date(step.completedAt),
    durationMs: step.durationMs,
  })
}

export async function executeWorkflowRun(input: ExecuteWorkflowRunInput): Promise<ExecuteWorkflowRunResult> {
  const now = input.now ?? new Date()
  const mode = input.mode
  const maxAttempts = Math.min(3, Math.max(1, input.maxAttempts ?? input.definition.settings.maxRetries + 1))
  const attempt = Math.min(maxAttempts, Math.max(1, input.attempt ?? 1))

  if (input.triggerEventKey) {
    const existing = await findExecutionByEventKey(
      input.organizationId,
      input.automation.id,
      input.triggerEventKey
    )
    if (existing) return { executionId: existing.id, deduplicated: true, status: existing.status }
  }

  let execution: AutomationExecutionRow | undefined
  try {
    const inserted = await db
      .insert(automationExecutions)
      .values({
        organizationId: input.organizationId,
        automationId: input.automation.id,
        versionId: input.versionId,
        triggerId: input.triggerId,
        triggerSource: input.triggerSource,
        triggerEventKey: input.triggerEventKey ?? null,
        status: 'pending',
        mode,
        attempt,
        maxAttempts,
        input: storedInputRecord(input.inputRecord),
        retryOf: input.retryOf ?? null,
        createdBy: input.actorId,
        scheduledAt: now,
        updatedAt: now,
      })
      .returning()
    execution = inserted[0]
  } catch (error) {
    if (input.triggerEventKey && isUniqueViolation(error)) {
      const existing = await findExecutionByEventKey(input.organizationId, input.automation.id, input.triggerEventKey)
      return { executionId: existing?.id ?? null, deduplicated: true, status: existing?.status ?? null }
    }
    throw error
  }
  if (!execution) throw new AppError('EXECUTION_CREATE_FAILED', 'The automation execution could not be created.', 500)

  const startedAt = new Date()
  const runStartedMs = Date.now()
  try {
    await db.insert(automationExecutionSteps).values({
      organizationId: input.organizationId,
      executionId: execution.id,
      automationId: input.automation.id,
      stepId: 'trigger',
      stepIndex: 0,
      stepType: 'trigger',
      stepName: `Trigger: ${getTriggerDefinition(input.definition.trigger.type).shortLabel}`,
      actionKey: null,
      status: 'successful',
      attempt,
      input: sanitizeForHistory({ triggerType: input.definition.trigger.type, triggerSource: input.triggerSource }),
      output: sanitizeForHistory({ accepted: true }),
      errorCode: null,
      errorMessage: null,
      startedAt,
      completedAt: startedAt,
      durationMs: 0,
    })
  } catch {
    /* step persistence must not prevent safe failure recording below */
  }

  await db
    .update(automationExecutions)
    .set({ status: 'running', startedAt, updatedAt: startedAt })
    .where(
      and(
        eq(automationExecutions.organizationId, input.organizationId),
        eq(automationExecutions.id, execution.id)
      )
    )

  let runResult: Awaited<ReturnType<typeof runDefinition>> | null = null
  let earlyErrorCode: string | null = null
  let earlyErrorMessage: string | null = null

  if (!input.permissions.includes('automations.execute')) {
    earlyErrorCode = 'PERMISSION_DENIED'
    earlyErrorMessage = 'The automation executor no longer has permission to run automations.'
  } else if (Date.now() - runStartedMs > MAX_TOTAL_EXECUTION_MS) {
    earlyErrorCode = 'EXECUTION_TIMEOUT'
    earlyErrorMessage = 'The workflow exceeded its execution time limit.'
  } else {
    const context: ExecutionContext = {
      organizationId: input.organizationId,
      automationId: input.automation.id,
      automationName: input.automation.name,
      automationVersionId: input.versionId,
      executionId: execution.id,
      mode,
      triggerSource: input.triggerSource,
      actorId: input.actorId,
      permissions: input.permissions,
      approval: input.approval,
      data: input.data,
      now,
    }
    try {
      runResult = await runDefinition({
        definition: input.definition,
        context,
        executeAction: executeNativeAction,
        startIndex: 1,
        onStep: async (step) => {
          await insertStepRow(input.organizationId, input.automation.id, execution.id, step)
        },
      })
    } catch (error) {
      earlyErrorCode = 'EXECUTION_FAILED'
      earlyErrorMessage = safeErrorMessage(error instanceof Error ? error.message : null, 'The workflow could not be completed.')
    }
  }

  const completedAt = new Date()
  const durationMs = Math.max(0, completedAt.getTime() - startedAt.getTime())
  const finalStatus = earlyErrorCode ? 'failed' : runResult?.status ?? 'failed'
  const finalOutput = runResult?.output ?? {
    conditionsMet: false,
    actionsExecuted: 0,
    actionsSkipped: 0,
    actionsFailed: 0,
    results: [],
  }

  await db
    .update(automationExecutions)
    .set({
      status: finalStatus,
      output: sanitizeForHistory(finalOutput),
      errorCode: earlyErrorCode ?? runResult?.errorCode ?? null,
      errorMessage: earlyErrorMessage ?? (runResult?.errorMessage ? safeErrorMessage(runResult.errorMessage) : null),
      completedAt,
      durationMs,
      updatedAt: completedAt,
    })
    .where(
      and(
        eq(automationExecutions.organizationId, input.organizationId),
        eq(automationExecutions.id, execution.id)
      )
    )

  if (mode === 'live') {
    await db
      .update(automations)
      .set({ lastRunAt: completedAt })
      .where(
        and(
          eq(automations.organizationId, input.organizationId),
          eq(automations.id, input.automation.id)
        )
      )
    if (input.triggerId) {
      await updateTriggerRunState(input.organizationId, input.triggerId, { lastTriggeredAt: completedAt })
    }
  }

  await insertAuditEvent({
    organizationId: input.organizationId,
    actorId: input.actorId,
    action: mode === 'test'
      ? 'automation.tested'
      : finalStatus === 'successful'
        ? 'automation.executed'
        : 'automation.execution_failed',
    entityType: 'automation_execution',
    entityId: execution.id,
    requestId: crypto.randomUUID(),
    afterData: {
      automationId: input.automation.id,
      status: finalStatus,
      mode,
      triggerSource: input.triggerSource,
      durationMs,
      errorCode: earlyErrorCode ?? runResult?.errorCode ?? null,
    },
  })

  return { executionId: execution.id, deduplicated: false, status: finalStatus }
}

async function executionDetailOrThrow(organizationId: string, executionId: string): Promise<ExecutionDetail> {
  const detail = await loadExecutionDetail(organizationId, executionId)
  if (!detail) throw new AppError('NOT_FOUND', 'Execution not found.', 404)
  return detail
}

function resolveVersionForAutomation(
  versions: AutomationVersionRow[],
  automation: AutomationRow,
  preferDraft: boolean
): AutomationVersionRow | null {
  if (preferDraft) {
    const draft = versions.find((version) => version.status === 'draft')
    if (draft) return draft
  }
  return (
    versions.find((version) => version.id === automation.currentVersionId) ??
    versions.find((version) => version.status === 'published') ??
    null
  )
}

export async function runTest(
  actor: AutomationActor,
  input: { automationId: unknown; sample?: unknown }
): Promise<AutomationTestResultResponse> {
  assertActorPermission(actor, 'automations.execute')
  const automationId = text(input.automationId, 64)
  if (!isUuid(automationId)) throw new AppError('VALIDATION_ERROR', 'A valid automation id is required.', 422)
  const automation = await findAutomation(actor.organizationId, automationId)
  if (!automation) throw new AppError('NOT_FOUND', 'Automation not found.', 404)
  const versions = await listVersions(actor.organizationId, automationId)
  const version = resolveVersionForAutomation(versions, automation, true)
  if (!version) throw new AppError('VALIDATION_ERROR', 'Save a workflow draft before testing this automation.', 422)
  const definition = validateDefinitionOrThrow(version.definition)
  const now = new Date()
  const data = await resolveRunData(actor.organizationId, definition, input.sample, 'test', now)
  const sample = sanitizeForHistory(objectValue(input.sample))
  const result = await executeWorkflowRun({
    organizationId: actor.organizationId,
    automation,
    definition,
    versionId: version.id,
    triggerId: null,
    triggerSource: 'test',
    triggerEventKey: null,
    mode: 'test',
    data,
    inputRecord: { triggerType: definition.trigger.type, data, sample },
    permissions: actor.permissions,
    approval: false,
    actorId: actor.userId,
    attempt: 1,
    maxAttempts: 1,
    now,
  })
  if (!result.executionId) throw new AppError('EXECUTION_FAILED', 'The test execution could not be created.', 500)
  const detail = await executionDetailOrThrow(actor.organizationId, result.executionId)
  return {
    execution: detail.execution,
    steps: detail.steps,
    conditionsMet: Boolean(objectValue(detail.output).conditionsMet),
    simulated: true,
  }
}

export async function runAutomation(
  actor: AutomationActor,
  input: { automationId: unknown; sample?: unknown; approval?: unknown }
): Promise<AutomationRunResponse> {
  assertActorPermission(actor, 'automations.execute')
  const automationId = text(input.automationId, 64)
  if (!isUuid(automationId)) throw new AppError('VALIDATION_ERROR', 'A valid automation id is required.', 422)
  const automation = await findAutomation(actor.organizationId, automationId)
  if (!automation) throw new AppError('NOT_FOUND', 'Automation not found.', 404)
  if (automation.status !== 'active') {
    throw new AppError('NOT_ACTIVE', 'Activate this automation before running it live.', 409)
  }
  const versions = await listVersions(actor.organizationId, automationId)
  const version = resolveVersionForAutomation(versions, automation, false)
  if (!version) throw new AppError('VALIDATION_ERROR', 'Publish a workflow before running this automation.', 422)
  const definition = validateDefinitionOrThrow(version.definition)
  if (requiresExplicitApproval(definition) && input.approval !== true) {
    throw new AppError(
      'APPROVAL_REQUIRED',
      'This workflow includes privileged actions. Confirm explicit approval to run it live.',
      409
    )
  }
  const now = new Date()
  const data = await resolveRunData(actor.organizationId, definition, input.sample, 'live', now)
  const sample = sanitizeForHistory(objectValue(input.sample))
  const triggerRow = await findTriggerForAutomation(actor.organizationId, automationId)
  const result = await executeWorkflowRun({
    organizationId: actor.organizationId,
    automation,
    definition,
    versionId: version.id,
    triggerId: triggerRow?.id ?? null,
    triggerSource: 'manual',
    triggerEventKey: null,
    mode: 'live',
    data,
    inputRecord: { triggerType: definition.trigger.type, data, sample },
    permissions: actor.permissions,
    approval: input.approval === true,
    actorId: actor.userId,
    attempt: 1,
    maxAttempts: definition.settings.maxRetries + 1,
    now,
  })
  if (!result.executionId) throw new AppError('EXECUTION_FAILED', 'The execution could not be created.', 500)
  const detail = await executionDetailOrThrow(actor.organizationId, result.executionId)
  return { execution: detail.execution, steps: detail.steps }
}

function extractStoredData(input: unknown): Record<string, unknown> {
  const stored = objectValue(input)
  const nested = objectValue(stored.data)
  if (Object.keys(nested).length > 0) return nested
  return stored
}

export async function retryExecution(
  actor: AutomationActor,
  input: { executionId: unknown; approval?: unknown }
): Promise<AutomationRunResponse> {
  assertActorPermission(actor, 'automations.execute')
  const executionId = text(input.executionId, 64)
  if (!isUuid(executionId)) throw new AppError('VALIDATION_ERROR', 'A valid execution id is required.', 422)
  const joined = await findExecutionWithMeta(actor.organizationId, executionId)
  if (!joined) throw new AppError('NOT_FOUND', 'Execution not found.', 404)
  const original = joined.execution
  if (original.status !== 'failed') {
    throw new AppError('NOT_RETRYABLE', 'Only failed executions can be retried.', 409)
  }
  if (original.attempt >= original.maxAttempts) {
    throw new AppError('RETRY_LIMIT', 'This execution has reached its retry limit.', 409)
  }
  const existingRetry = await findRetryChild(actor.organizationId, executionId)
  if (existingRetry) {
    throw new AppError('RETRY_ALREADY_EXISTS', 'A retry has already been started for this execution.', 409)
  }
  const automation = await findAutomation(actor.organizationId, original.automationId)
  if (!automation) throw new AppError('NOT_FOUND', 'Automation not found.', 404)
  const version = original.versionId
    ? await findVersion(actor.organizationId, original.versionId)
    : null
  const fallbackVersion = version ?? resolveVersionForAutomation(await listVersions(actor.organizationId, automation.id), automation, false)
  if (!fallbackVersion) throw new AppError('VALIDATION_ERROR', 'The execution version is no longer available.', 422)
  const definition = validateDefinitionOrThrow(fallbackVersion.definition)
  if (original.mode === 'live' && requiresExplicitApproval(definition) && input.approval !== true) {
    throw new AppError(
      'APPROVAL_REQUIRED',
      'This retry includes privileged actions. Confirm explicit approval to retry it live.',
      409
    )
  }
  const now = new Date()
  const detail = await executionDetailOrThrow(actor.organizationId, executionId)
  const data = extractStoredData(detail.input)
  const result = await executeWorkflowRun({
    organizationId: actor.organizationId,
    automation,
    definition,
    versionId: fallbackVersion.id,
    triggerId: original.triggerId,
    triggerSource: original.mode === 'test' ? 'test_retry' : 'manual_retry',
    triggerEventKey: null,
    mode: original.mode as 'live' | 'test',
    data,
    inputRecord: detail.input,
    permissions: actor.permissions,
    approval: input.approval === true,
    actorId: actor.userId,
    attempt: original.attempt + 1,
    maxAttempts: original.maxAttempts,
    retryOf: original.id,
    now,
  })
  if (!result.executionId) throw new AppError('EXECUTION_FAILED', 'The retried execution could not be created.', 500)
  const retried = await executionDetailOrThrow(actor.organizationId, result.executionId)
  return { execution: retried.execution, steps: retried.steps }
}

export async function listExecutionHistory(
  actor: AutomationActor,
  filters: { automationId?: string; status?: string; mode?: string; page?: number; pageSize?: number }
): Promise<{
  rows: ExecutionSummary[]
  total: number
  page: number
  pageSize: number
  capabilities: AutomationCapabilities
}> {
  assertActorPermission(actor, 'automations.read')
  const safeFilters = {
    automationId: filters.automationId && isUuid(filters.automationId) ? filters.automationId : undefined,
    status: filters.status && ['pending', 'running', 'successful', 'failed', 'cancelled'].includes(filters.status) ? filters.status : undefined,
    mode: filters.mode && ['live', 'test'].includes(filters.mode) ? filters.mode : undefined,
    page: filters.page,
    pageSize: filters.pageSize,
  }
  const result = await queryExecutions(actor.organizationId, safeFilters)
  return { ...result, capabilities: capabilitiesFromPermissions(actor.permissions) }
}

export async function getExecution(actor: AutomationActor, executionId: string): Promise<ExecutionDetail> {
  assertActorPermission(actor, 'automations.read')
  if (!isUuid(executionId)) throw new AppError('VALIDATION_ERROR', 'A valid execution id is required.', 422)
  return executionDetailOrThrow(actor.organizationId, executionId)
}

export async function getTestData(actor: AutomationActor) {
  assertActorPermission(actor, 'automations.read')
  return loadTestData(actor.organizationId)
}

const NATIVE_MODULES: AutomationProviderInfo[] = [
  {
    key: 'native_customers',
    name: 'Customers',
    category: 'native',
    status: 'ready',
    available: true,
    description: 'Read customer records for workflows, create follow-up tasks and update status with approval.',
    capabilities: ['New customer trigger', 'Read customer fields', 'Update status (approval required)'],
  },
  {
    key: 'native_finance',
    name: 'Finance & invoices',
    category: 'native',
    status: 'ready',
    available: true,
    description: 'Watch unpaid invoices for overdue follow-up and create internal follow-up tasks.',
    capabilities: ['Overdue invoice trigger', 'Read invoice fields', 'Create tasks'],
  },
  {
    key: 'native_tasks',
    name: 'Tasks',
    category: 'native',
    status: 'ready',
    available: true,
    description: 'Create tasks and notifications and update task status with approval.',
    capabilities: ['Overdue task trigger', 'Create tasks', 'Update status (approval required)'],
  },
  {
    key: 'native_notifications',
    name: 'In-app notifications',
    category: 'native',
    status: 'ready',
    available: true,
    description: 'Send notifications to the workspace member who owns the automation.',
    capabilities: ['Create notification'],
  },
  {
    key: 'native_activity',
    name: 'Activity log',
    category: 'native',
    status: 'ready',
    available: true,
    description: 'Record an activity entry for auditability from any workflow.',
    capabilities: ['Log activity'],
  },
]

const EXTERNAL_PROVIDERS: AutomationProviderInfo[] = [
  {
    key: 'gmail',
    name: 'Gmail',
    category: 'email',
    status: 'planned',
    available: false,
    description: 'Send follow-up emails from workflows.',
    capabilities: ['Send email'],
    note: 'Planned. OAuth connection and server-side credential storage are not implemented yet.',
  },
  {
    key: 'google_calendar',
    name: 'Google Calendar',
    category: 'calendar',
    status: 'planned',
    available: false,
    description: 'Create follow-up events and read meeting outcomes.',
    capabilities: ['Create event', 'Read calendar events'],
    note: 'Planned. No calendar connection is active.',
  },
  {
    key: 'slack',
    name: 'Slack',
    category: 'communication',
    status: 'planned',
    available: false,
    description: 'Post workflow notifications to a Slack channel.',
    capabilities: ['Send channel message'],
    note: 'Planned. No Slack workspace is connected.',
  },
  {
    key: 'google_sheets',
    name: 'Google Sheets',
    category: 'spreadsheet',
    status: 'planned',
    available: false,
    description: 'Append workflow records to a spreadsheet.',
    capabilities: ['Append row'],
    note: 'Planned. No spreadsheet connection is active.',
  },
  {
    key: 'webhook',
    name: 'Webhooks',
    category: 'webhook',
    status: 'planned',
    available: false,
    description: 'Send signed outbound webhook events to external systems.',
    capabilities: ['Outbound webhook'],
    note: 'Planned. Signing secrets and delivery retries are not implemented yet.',
  },
]

export async function getIntegrations(actor: AutomationActor): Promise<AutomationIntegrationsResponse> {
  assertActorPermission(actor, 'automations.read')
  const rows = await listIntegrationRows(actor.organizationId)
  return {
    nativeModules: NATIVE_MODULES,
    externalProviders: EXTERNAL_PROVIDERS,
    connections: rows.map((row) => ({
      id: row.id,
      provider: row.provider,
      displayName: row.displayName,
      status: row.status as 'available' | 'connected' | 'disabled' | 'error',
      lastConnectedAt: row.lastConnectedAt ? new Date(row.lastConnectedAt).toISOString() : null,
      updatedAt: row.updatedAt ? new Date(row.updatedAt).toISOString() : new Date().toISOString(),
    })),
    security: { credentialStorage: 'server-side', secretsExposedToClient: false },
  }
}

export async function getTemplates(actor: AutomationActor) {
  assertActorPermission(actor, 'automations.read')
  return {
    templates: AUTOMATION_TEMPLATES,
    capabilities: capabilitiesFromPermissions(actor.permissions),
    actionCatalog: ACTION_DEFINITIONS,
  }
}

export { resolveActorPermissions }
export type { ExecutionStepRecord }
