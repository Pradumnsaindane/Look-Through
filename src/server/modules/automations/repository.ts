import { and, desc, eq, inArray, sql } from 'drizzle-orm'
import { db } from '../../persistence/drizzle.js'
import {
  auditLogs,
  automationExecutions,
  automationExecutionSteps,
  automationIntegrations,
  automationTriggers,
  automationVersions,
  automations,
  customers,
  memberships,
  permissions,
  rolePermissions,
  type AutomationExecutionRow,
  type AutomationExecutionStepRow,
  type AutomationRow,
  type AutomationTriggerRow,
  type AutomationVersionRow,
} from '../../persistence/schema.js'
import { getActionDefinition, triggerLabel } from '../../../shared/automations/catalog.js'
import type {
  AutomationCapabilities,
  AutomationDetail,
  AutomationSummary,
  AutomationTriggerRecord,
  AutomationVersionRecord,
  ExecutionDetail,
  ExecutionStatus,
  ExecutionStepRecord,
  ExecutionSummary,
  TriggerType,
  WorkflowDefinition,
} from '../../../shared/automations/types.js'

export const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && uuidPattern.test(value)
}

export function toIso(value: Date | string | null | undefined): string | null {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

export function daysPastDue(dueAt: Date | string | null | undefined, now = new Date()): number {
  if (!dueAt) return 0
  const due = dueAt instanceof Date ? dueAt : new Date(dueAt)
  if (Number.isNaN(due.getTime())) return 0
  const diff = now.getTime() - due.getTime()
  if (diff <= 0) return 0
  return Math.max(1, Math.ceil(diff / 86_400_000))
}

export function capabilitiesFromPermissions(permissionKeys: readonly string[]): AutomationCapabilities {
  const set = new Set(permissionKeys)
  return {
    read: set.has('automations.read'),
    create: set.has('automations.create'),
    update: set.has('automations.update'),
    activate: set.has('automations.activate'),
    execute: set.has('automations.execute'),
    delete: set.has('automations.delete'),
  }
}

export function mapVersion(row: AutomationVersionRow): AutomationVersionRecord {
  return {
    id: row.id,
    automationId: row.automationId,
    versionNumber: row.versionNumber,
    status: row.status as AutomationVersionRecord['status'],
    definition: row.definition as WorkflowDefinition,
    createdAt: toIso(row.createdAt) ?? new Date().toISOString(),
    publishedAt: toIso(row.publishedAt),
  }
}

export function mapTrigger(row: AutomationTriggerRow): AutomationTriggerRecord {
  return {
    id: row.id,
    automationId: row.automationId,
    versionId: row.versionId,
    type: row.type as TriggerType,
    config: (row.config ?? {}) as AutomationTriggerRecord['config'],
    enabled: row.enabled,
    lastTriggeredAt: toIso(row.lastTriggeredAt),
    nextRunAt: toIso(row.nextRunAt),
  }
}

export function mapExecutionSummary(
  row: AutomationExecutionRow,
  automationName: string | null,
  versionNumber: number | null
): ExecutionSummary {
  return {
    id: row.id,
    organizationId: row.organizationId,
    automationId: row.automationId,
    automationName: automationName ?? 'Unknown automation',
    versionId: row.versionId,
    versionNumber,
    triggerId: row.triggerId,
    triggerSource: row.triggerSource,
    status: row.status as ExecutionStatus,
    mode: row.mode as ExecutionSummary['mode'],
    attempt: row.attempt,
    maxAttempts: row.maxAttempts,
    startedAt: toIso(row.startedAt),
    completedAt: toIso(row.completedAt),
    durationMs: row.durationMs,
    errorCode: row.errorCode,
    errorMessage: row.errorMessage,
    retryOf: row.retryOf,
    createdAt: toIso(row.createdAt) ?? new Date().toISOString(),
  }
}

export function mapStep(row: AutomationExecutionStepRow): ExecutionStepRecord {
  return {
    id: row.id,
    executionId: row.executionId,
    stepId: row.stepId,
    stepIndex: row.stepIndex,
    stepType: row.stepType as ExecutionStepRecord['stepType'],
    stepName: row.stepName,
    actionKey: row.actionKey,
    status: row.status as ExecutionStepRecord['status'],
    attempt: row.attempt,
    input: row.input,
    output: row.output,
    errorCode: row.errorCode,
    errorMessage: row.errorMessage,
    startedAt: toIso(row.startedAt),
    completedAt: toIso(row.completedAt),
    durationMs: row.durationMs,
    createdAt: toIso(row.createdAt) ?? new Date().toISOString(),
  }
}

export async function findAutomation(organizationId: string, id: string): Promise<AutomationRow | null> {
  const [row] = await db
    .select()
    .from(automations)
    .where(and(eq(automations.organizationId, organizationId), eq(automations.id, id)))
    .limit(1)
  return row ?? null
}

export async function listVersions(organizationId: string, automationId: string): Promise<AutomationVersionRow[]> {
  return db
    .select()
    .from(automationVersions)
    .where(and(eq(automationVersions.organizationId, organizationId), eq(automationVersions.automationId, automationId)))
    .orderBy(desc(automationVersions.versionNumber))
}

export async function listTriggers(organizationId: string, automationId: string): Promise<AutomationTriggerRow[]> {
  return db
    .select()
    .from(automationTriggers)
    .where(and(eq(automationTriggers.organizationId, organizationId), eq(automationTriggers.automationId, automationId)))
    .orderBy(automationTriggers.createdAt)
}

export interface ExecutionListFilters {
  automationId?: string
  status?: string
  mode?: string
  page?: number
  pageSize?: number
}

export async function queryExecutions(organizationId: string, filters: ExecutionListFilters = {}) {
  const page = Math.max(1, filters.page ?? 1)
  const pageSize = Math.min(100, Math.max(1, filters.pageSize ?? 20))
  const conditions = [eq(automationExecutions.organizationId, organizationId)]
  if (filters.automationId) conditions.push(eq(automationExecutions.automationId, filters.automationId))
  if (filters.status) conditions.push(eq(automationExecutions.status, filters.status))
  if (filters.mode) conditions.push(eq(automationExecutions.mode, filters.mode))

  const [joined, counts] = await Promise.all([
    db
      .select({
        execution: automationExecutions,
        automationName: automations.name,
        versionNumber: automationVersions.versionNumber,
      })
      .from(automationExecutions)
      .leftJoin(automations, eq(automations.id, automationExecutions.automationId))
      .leftJoin(automationVersions, eq(automationVersions.id, automationExecutions.versionId))
      .where(and(...conditions))
      .orderBy(desc(automationExecutions.createdAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(automationExecutions)
      .where(and(...conditions)),
  ])

  return {
    rows: joined.map((item) => mapExecutionSummary(item.execution, item.automationName, item.versionNumber ?? null)),
    total: counts[0]?.count ?? 0,
    page,
    pageSize,
  }
}

export async function findExecutionWithMeta(organizationId: string, executionId: string) {
  const [joined] = await db
    .select({
      execution: automationExecutions,
      automationName: automations.name,
      versionNumber: automationVersions.versionNumber,
    })
    .from(automationExecutions)
    .leftJoin(automations, eq(automations.id, automationExecutions.automationId))
    .leftJoin(automationVersions, eq(automationVersions.id, automationExecutions.versionId))
    .where(and(eq(automationExecutions.organizationId, organizationId), eq(automationExecutions.id, executionId)))
    .limit(1)
  return joined ?? null
}

function definitionRequiresApproval(definition: unknown): boolean {
  const actions = (definition as { actions?: unknown } | null)?.actions
  if (!Array.isArray(actions)) return false
  return actions.some((action) => {
    const key = (action as { actionKey?: unknown } | null)?.actionKey
    if (typeof key !== 'string') return false
    try {
      const def = getActionDefinition(key as Parameters<typeof getActionDefinition>[0])
      return def.requiresApproval || def.destructive
    } catch {
      return false
    }
  })
}

export async function loadExecutionDetail(organizationId: string, executionId: string): Promise<ExecutionDetail | null> {
  const joined = await findExecutionWithMeta(organizationId, executionId)
  if (!joined) return null
  const stepRows = await db
    .select()
    .from(automationExecutionSteps)
    .where(
      and(
        eq(automationExecutionSteps.organizationId, organizationId),
        eq(automationExecutionSteps.executionId, executionId)
      )
    )
    .orderBy(automationExecutionSteps.stepIndex)
  const execution = joined.execution
  const version = execution.versionId ? await findVersion(organizationId, execution.versionId) : null
  return {
    execution: mapExecutionSummary(execution, joined.automationName, joined.versionNumber ?? null),
    steps: stepRows.map(mapStep),
    input: execution.input,
    output: execution.output,
    approvalRequired: definitionRequiresApproval(version?.definition),
  }
}

export async function resolveActorPermissions(userId: string, organizationId: string): Promise<string[] | null> {
  const [membership] = await db
    .select({ roleId: memberships.roleId })
    .from(memberships)
    .where(and(eq(memberships.userId, userId), eq(memberships.organizationId, organizationId)))
    .limit(1)
  if (!membership) return null
  if (!membership.roleId) return []
  const rows = await db
    .select({ key: permissions.key })
    .from(rolePermissions)
    .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
    .where(eq(rolePermissions.roleId, membership.roleId))
  return rows.map((row) => row.key)
}

interface ExecutionStatRow {
  automation_id: string
  count: number
}

interface LatestExecutionRow {
  automation_id: string
  status: string
}

export async function summarizeAutomations(
  organizationId: string,
  automationRows: AutomationRow[]
): Promise<AutomationSummary[]> {
  if (automationRows.length === 0) return []
  const ids = automationRows.map((row) => row.id)
  const [versionRows, triggerRows, statResult, latestResult] = await Promise.all([
    db
      .select()
      .from(automationVersions)
      .where(and(eq(automationVersions.organizationId, organizationId), inArray(automationVersions.automationId, ids)))
      .orderBy(desc(automationVersions.versionNumber)),
    db
      .select()
      .from(automationTriggers)
      .where(and(eq(automationTriggers.organizationId, organizationId), inArray(automationTriggers.automationId, ids)))
      .orderBy(automationTriggers.createdAt),
    db.execute(sql`
      select automation_id, count(*)::int as count
      from automation_executions
      where organization_id = ${organizationId} and mode = 'live'
      group by automation_id
    `),
    db.execute(sql`
      select distinct on (automation_id) automation_id, status
      from automation_executions
      where organization_id = ${organizationId} and mode = 'live'
      order by automation_id, created_at desc
    `),
  ])

  const stats = new Map<string, number>()
  for (const row of (statResult.rows as unknown as ExecutionStatRow[])) {
    stats.set(String(row.automation_id), Number(row.count) || 0)
  }
  const latestStatus = new Map<string, ExecutionStatus>()
  for (const row of (latestResult.rows as unknown as LatestExecutionRow[])) {
    latestStatus.set(String(row.automation_id), row.status as ExecutionStatus)
  }

  return automationRows.map((row) => {
    const versions = versionRows.filter((version) => version.automationId === row.id)
    const triggers = triggerRows.filter((trigger) => trigger.automationId === row.id)
    const draft = versions.find((version) => version.status === 'draft') ?? null
    const published =
      versions.find((version) => version.id === row.currentVersionId) ??
      versions.find((version) => version.status === 'published') ??
      null
    const workingDefinition = (draft?.definition ?? published?.definition) as WorkflowDefinition | undefined
    const triggerType = (workingDefinition?.trigger.type ?? triggers[0]?.type ?? 'manual') as TriggerType
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      category: row.category as AutomationSummary['category'],
      status: row.status as AutomationSummary['status'],
      currentVersionId: row.currentVersionId,
      currentVersionNumber: published?.versionNumber ?? null,
      hasDraft: Boolean(draft),
      triggerType,
      triggerLabel: triggerLabel(triggerType),
      executionCount: stats.get(row.id) ?? 0,
      lastRunAt: toIso(row.lastRunAt),
      lastExecutionStatus: latestStatus.get(row.id) ?? null,
      createdAt: toIso(row.createdAt) ?? new Date().toISOString(),
      updatedAt: toIso(row.updatedAt) ?? new Date().toISOString(),
    }
  })
}

export async function loadAutomationDetail(organizationId: string, id: string): Promise<AutomationDetail | null> {
  const automation = await findAutomation(organizationId, id)
  if (!automation) return null
  const [versionRows, triggerRows, summaries, executionResult] = await Promise.all([
    listVersions(organizationId, id),
    listTriggers(organizationId, id),
    summarizeAutomations(organizationId, [automation]),
    queryExecutions(organizationId, { automationId: id, page: 1, pageSize: 10 }),
  ])
  const versions = versionRows.map(mapVersion)
  const draftVersion = versions.find((version) => version.status === 'draft') ?? null
  const publishedVersion =
    versions.find((version) => version.id === automation.currentVersionId) ??
    versions.find((version) => version.status === 'published') ??
    null
  const summary = summaries[0]
  return {
    automation: {
      ...summary,
      createdBy: automation.createdBy,
      updatedBy: automation.updatedBy,
    },
    draftVersion,
    publishedVersion,
    versions,
    triggers: triggerRows.map(mapTrigger),
    recentExecutions: executionResult.rows,
  }
}

export async function findVersion(organizationId: string, versionId: string): Promise<AutomationVersionRow | null> {
  const [row] = await db
    .select()
    .from(automationVersions)
    .where(and(eq(automationVersions.organizationId, organizationId), eq(automationVersions.id, versionId)))
    .limit(1)
  return row ?? null
}

export async function findExecutionByEventKey(
  organizationId: string,
  automationId: string,
  triggerEventKey: string
) {
  const [row] = await db
    .select()
    .from(automationExecutions)
    .where(
      and(
        eq(automationExecutions.organizationId, organizationId),
        eq(automationExecutions.automationId, automationId),
        eq(automationExecutions.triggerEventKey, triggerEventKey)
      )
    )
    .limit(1)
  return row ?? null
}

export async function findRetryChild(organizationId: string, executionId: string) {
  const [row] = await db
    .select({ id: automationExecutions.id })
    .from(automationExecutions)
    .where(
      and(
        eq(automationExecutions.organizationId, organizationId),
        eq(automationExecutions.retryOf, executionId)
      )
    )
    .limit(1)
  return row ?? null
}

export async function findTriggerForAutomation(
  organizationId: string,
  automationId: string
): Promise<AutomationTriggerRow | null> {
  const [row] = await db
    .select()
    .from(automationTriggers)
    .where(
      and(
        eq(automationTriggers.organizationId, organizationId),
        eq(automationTriggers.automationId, automationId)
      )
    )
    .orderBy(automationTriggers.createdAt)
    .limit(1)
  return row ?? null
}

export interface OverviewExecutionStats {
  executions30d: number
  successful30d: number
  failed30d: number
}

export async function loadOverviewExecutionStats(organizationId: string): Promise<OverviewExecutionStats> {
  const result = await db.execute(sql`
    select
      count(*)::int as executions30d,
      count(*) filter (where status = 'successful')::int as successful30d,
      count(*) filter (where status = 'failed')::int as failed30d
    from automation_executions
    where organization_id = ${organizationId}
      and mode = 'live'
      and created_at >= now() - interval '30 days'
  `)
  const row = (result.rows?.[0] ?? {}) as Record<string, unknown>
  return {
    executions30d: Number(row.executions30d) || 0,
    successful30d: Number(row.successful30d) || 0,
    failed30d: Number(row.failed30d) || 0,
  }
}

interface SampleInvoiceRow {
  id: string
  number: string
  status: string
  total_minor: number | string
  due_at: string | Date | null
  customer_name: string | null
}

interface SampleTaskRow {
  id: string
  title: string
  status: string
  priority: string
  due_at: string | Date | null
}

export async function loadTestData(organizationId: string) {
  const [customerRows, invoiceResult, taskResult] = await Promise.all([
    db
      .select({ id: customers.id, name: customers.name, status: customers.status })
      .from(customers)
      .where(eq(customers.organizationId, organizationId))
      .orderBy(desc(customers.updatedAt))
      .limit(25),
    db.execute(sql`
      select i.id, i.number, i.status, i.total_minor, i.due_at, c.name as customer_name
      from invoices i
      left join customers c on c.id = i.customer_id and c.organization_id = i.organization_id
      where i.organization_id = ${organizationId}
        and i.status in ('sent', 'overdue')
      order by i.due_at asc nulls last
      limit 25
    `),
    db.execute(sql`
      select id, title, status, priority, due_at
      from tasks
      where organization_id = ${organizationId}
        and status in ('todo', 'in_progress')
      order by due_at asc nulls last
      limit 25
    `),
  ])

  const now = new Date()
  return {
    customers: customerRows,
    invoices: (invoiceResult.rows as unknown as SampleInvoiceRow[]).map((row) => ({
      id: row.id,
      number: row.number,
      status: row.status,
      totalMinor: Number(row.total_minor) || 0,
      daysOverdue: daysPastDue(row.due_at, now),
      customerName: row.customer_name,
    })),
    tasks: (taskResult.rows as unknown as SampleTaskRow[]).map((row) => ({
      id: row.id,
      title: row.title,
      status: row.status,
      priority: row.priority,
      daysOverdue: daysPastDue(row.due_at, now),
    })),
  }
}

export async function listIntegrationRows(organizationId: string) {
  return db
    .select({
      id: automationIntegrations.id,
      provider: automationIntegrations.provider,
      displayName: automationIntegrations.displayName,
      status: automationIntegrations.status,
      lastConnectedAt: automationIntegrations.lastConnectedAt,
      updatedAt: automationIntegrations.updatedAt,
    })
    .from(automationIntegrations)
    .where(eq(automationIntegrations.organizationId, organizationId))
    .orderBy(automationIntegrations.provider)
}

export async function updateTriggerRunState(
  organizationId: string,
  triggerId: string,
  input: { lastTriggeredAt?: Date; nextRunAt?: Date | null; enabled?: boolean }
): Promise<void> {
  await db
    .update(automationTriggers)
    .set({ ...input, updatedAt: new Date() })
    .where(and(eq(automationTriggers.organizationId, organizationId), eq(automationTriggers.id, triggerId)))
}

export async function insertAuditEvent(input: {
  organizationId: string
  actorId: string | null
  action: string
  entityType: string
  entityId: string
  requestId: string
  beforeData?: unknown
  afterData?: unknown
}): Promise<void> {
  await db.insert(auditLogs).values({
    organizationId: input.organizationId,
    actorId: input.actorId,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    requestId: input.requestId,
    beforeData: (input.beforeData ?? null) as Record<string, unknown> | null,
    afterData: (input.afterData ?? null) as Record<string, unknown> | null,
  })
}
