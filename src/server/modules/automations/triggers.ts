import { and, eq, sql } from 'drizzle-orm'
import {
  normalizeDefinitionIds,
  validateWorkflowDefinition,
} from '../../../shared/automations/validation.js'
import type { WorkflowDefinition } from '../../../shared/automations/types.js'
import { db } from '../../persistence/drizzle.js'
import { automationTriggers, automations } from '../../persistence/schema.js'
import { computeNextRun } from './engine.js'
import { findVersion, resolveActorPermissions, updateTriggerRunState } from './repository.js'
import { executeWorkflowRun, resolveRunData } from './service.js'

const MAX_TRIGGERS_PER_POLL = 25
const MAX_EXECUTIONS_PER_POLL = 40
const MAX_EVENTS_PER_TRIGGER = 5

export interface TriggerProcessSummary {
  processed: number
  executions: Array<{
    automationId: string
    executionId: string | null
    status: string | null
    deduplicated: boolean
    triggerType: string
  }>
}

function safeLog(message: string, error: unknown): void {
  const code = (error as { code?: string } | null)?.code ?? 'UNKNOWN'
  console.error(`[automations] ${message}:`, code)
}

function nowTokens(now: Date): Record<string, unknown> {
  return {
    'now.date': now.toISOString().slice(0, 10),
    'now.hour': now.getUTCHours(),
    'now.weekday': now.getUTCDay(),
  }
}

export async function processDueTriggers(
  organizationId?: string,
  now: Date = new Date()
): Promise<TriggerProcessSummary> {
  const conditions = [eq(automations.status, 'active'), eq(automationTriggers.enabled, true)]
  if (organizationId) conditions.push(eq(automations.organizationId, organizationId))

  const triggerRows = await db
    .select({ trigger: automationTriggers, automation: automations })
    .from(automationTriggers)
    .innerJoin(automations, eq(automations.id, automationTriggers.automationId))
    .where(and(...conditions))
    .limit(MAX_TRIGGERS_PER_POLL)

  const summary: TriggerProcessSummary = { processed: 0, executions: [] }
  let executionBudget = MAX_EXECUTIONS_PER_POLL

  for (const row of triggerRows) {
    if (summary.processed >= MAX_TRIGGERS_PER_POLL || executionBudget <= 0) break
    if (!row.automation?.id || !row.trigger?.id) continue

    const versionId = row.trigger.versionId ?? row.automation.currentVersionId
    const version = versionId ? await findVersion(row.automation.organizationId, versionId) : null
    if (!version) continue
    const validation = validateWorkflowDefinition(normalizeDefinitionIds(version.definition))
    if (!validation.ok) continue
    const definition = validation.definition
    const triggerType = definition.trigger.type
    if (triggerType === 'manual' || triggerType === 'customer_created') continue

    const permissions = row.automation.createdBy
      ? (await resolveActorPermissions(row.automation.createdBy, row.automation.organizationId)) ?? []
      : []

    try {
      if (triggerType === 'schedule') {
        const nextRun = row.trigger.nextRunAt ? new Date(row.trigger.nextRunAt) : null
        if (!nextRun) {
          await updateTriggerRunState(row.automation.organizationId, row.trigger.id, {
            nextRunAt: computeNextRun(definition.trigger.config, now),
          })
          summary.processed += 1
          continue
        }
        if (nextRun.getTime() > now.getTime()) continue
        const eventKey = `schedule:${row.trigger.id}:${nextRun.toISOString()}`
        const data = await resolveRunData(row.automation.organizationId, definition, { values: {} }, 'live', now)
        const result = await executeWorkflowRun({
          organizationId: row.automation.organizationId,
          automation: row.automation,
          definition,
          versionId: version.id,
          triggerId: row.trigger.id,
          triggerSource: 'schedule',
          triggerEventKey: eventKey,
          mode: 'live',
          data,
          inputRecord: { triggerType: 'schedule', data, scheduledFor: nextRun.toISOString() },
          permissions,
          approval: false,
          actorId: row.automation.createdBy ?? null,
          maxAttempts: definition.settings.maxRetries + 1,
          now,
        })
        await updateTriggerRunState(row.automation.organizationId, row.trigger.id, {
          nextRunAt: computeNextRun(definition.trigger.config, now),
        })
        executionBudget -= 1
        summary.processed += 1
        summary.executions.push({
          automationId: row.automation.id,
          executionId: result.executionId,
          status: result.status,
          deduplicated: result.deduplicated,
          triggerType,
        })
        continue
      }

      if (triggerType === 'invoice_overdue') {
        const result = await db.execute(sql`
          select i.id, i.due_at
          from invoices i
          where i.organization_id = ${row.automation.organizationId}
            and (i.status = 'overdue' or (i.status = 'sent' and i.due_at < ${now}))
            and not exists (
              select 1 from automation_executions ae
              where ae.organization_id = ${row.automation.organizationId}
                and ae.automation_id = ${row.automation.id}
                and ae.trigger_event_key = 'invoice_overdue:' || i.id::text || ':' ||
                  coalesce(to_char(i.due_at at time zone 'UTC', 'YYYY-MM-DD'), 'none')
            )
          order by i.due_at asc nulls last
          limit ${MAX_EVENTS_PER_TRIGGER}
        `)
        const candidates = (result.rows ?? []) as unknown as Array<{ id: string; due_at: string | Date | null }>
        for (const candidate of candidates) {
          if (executionBudget <= 0) break
          const dueKey = candidate.due_at ? new Date(candidate.due_at).toISOString().slice(0, 10) : 'none'
          const eventKey = `invoice_overdue:${candidate.id}:${dueKey}`
          try {
            const data = await resolveRunData(
              row.automation.organizationId,
              definition,
              { invoiceId: candidate.id },
              'live',
              now
            )
            const run = await executeWorkflowRun({
              organizationId: row.automation.organizationId,
              automation: row.automation,
              definition,
              versionId: version.id,
              triggerId: row.trigger.id,
              triggerSource: 'invoice_overdue',
              triggerEventKey: eventKey,
              mode: 'live',
              data,
              inputRecord: { triggerType: 'invoice_overdue', data, sample: { invoiceId: candidate.id } },
              permissions,
              approval: false,
              actorId: row.automation.createdBy ?? null,
              maxAttempts: definition.settings.maxRetries + 1,
              now,
            })
            executionBudget -= 1
            summary.processed += 1
            summary.executions.push({
              automationId: row.automation.id,
              executionId: run.executionId,
              status: run.status,
              deduplicated: run.deduplicated,
              triggerType,
            })
          } catch (error) {
            safeLog('invoice_overdue event failed', error)
          }
        }
        continue
      }

      if (triggerType === 'task_overdue') {
        const result = await db.execute(sql`
          select t.id, t.due_at
          from tasks t
          where t.organization_id = ${row.automation.organizationId}
            and t.status in ('todo', 'in_progress')
            and t.due_at is not null
            and t.due_at < ${now}
            and not exists (
              select 1 from automation_executions ae
              where ae.organization_id = ${row.automation.organizationId}
                and ae.automation_id = ${row.automation.id}
                and ae.trigger_event_key = 'task_overdue:' || t.id::text || ':' ||
                  to_char(t.due_at at time zone 'UTC', 'YYYY-MM-DD')
            )
          order by t.due_at asc
          limit ${MAX_EVENTS_PER_TRIGGER}
        `)
        const candidates = (result.rows ?? []) as unknown as Array<{ id: string; due_at: string | Date | null }>
        for (const candidate of candidates) {
          if (executionBudget <= 0) break
          const dueKey = candidate.due_at ? new Date(candidate.due_at).toISOString().slice(0, 10) : 'none'
          const eventKey = `task_overdue:${candidate.id}:${dueKey}`
          try {
            const data = await resolveRunData(
              row.automation.organizationId,
              definition,
              { taskId: candidate.id },
              'live',
              now
            )
            const run = await executeWorkflowRun({
              organizationId: row.automation.organizationId,
              automation: row.automation,
              definition,
              versionId: version.id,
              triggerId: row.trigger.id,
              triggerSource: 'task_overdue',
              triggerEventKey: eventKey,
              mode: 'live',
              data,
              inputRecord: { triggerType: 'task_overdue', data, sample: { taskId: candidate.id } },
              permissions,
              approval: false,
              actorId: row.automation.createdBy ?? null,
              maxAttempts: definition.settings.maxRetries + 1,
              now,
            })
            executionBudget -= 1
            summary.processed += 1
            summary.executions.push({
              automationId: row.automation.id,
              executionId: run.executionId,
              status: run.status,
              deduplicated: run.deduplicated,
              triggerType,
            })
          } catch (error) {
            safeLog('task_overdue event failed', error)
          }
        }
      }
    } catch (error) {
      safeLog('trigger processing failed', error)
    }
  }

  return summary
}

export async function dispatchCustomerCreated(input: {
  organizationId: string
  customer: { id: string; name: string; email?: string | null; phone?: string | null; status: string }
  now?: Date
}): Promise<TriggerProcessSummary> {
  const summary: TriggerProcessSummary = { processed: 0, executions: [] }
  const { organizationId, customer } = input
  if (!organizationId || !customer?.id) return summary
  const now = input.now ?? new Date()

  try {
    const rows = await db
      .select({ trigger: automationTriggers, automation: automations })
      .from(automationTriggers)
      .innerJoin(automations, eq(automations.id, automationTriggers.automationId))
      .where(
        and(
          eq(automations.organizationId, organizationId),
          eq(automations.status, 'active'),
          eq(automationTriggers.enabled, true),
          eq(automationTriggers.type, 'customer_created')
        )
      )
      .limit(10)

    for (const row of rows) {
      if (!row?.automation?.id || !row?.trigger?.id) continue
      const versionId = row.trigger.versionId ?? row.automation.currentVersionId
      const version = versionId ? await findVersion(organizationId, versionId) : null
      if (!version) continue
      const validation = validateWorkflowDefinition(normalizeDefinitionIds(version.definition))
      if (!validation.ok) continue
      const definition: WorkflowDefinition = validation.definition
      if (definition.trigger.type !== 'customer_created') continue

      const permissions = row.automation.createdBy
        ? (await resolveActorPermissions(row.automation.createdBy, organizationId)) ?? []
        : []
      const data: Record<string, unknown> = {
        ...nowTokens(now),
        'trigger.source': 'customer_created',
        'customer.id': customer.id,
        'customer.name': customer.name,
        'customer.email': customer.email ?? '',
        'customer.phone': customer.phone ?? '',
        'customer.status': customer.status,
      }
      try {
        const result = await executeWorkflowRun({
          organizationId,
          automation: row.automation,
          definition,
          versionId: version.id,
          triggerId: row.trigger.id,
          triggerSource: 'customer_created',
          triggerEventKey: `customer_created:${customer.id}`,
          mode: 'live',
          data,
          inputRecord: { triggerType: 'customer_created', data, sample: { customerId: customer.id } },
          permissions,
          approval: false,
          actorId: row.automation.createdBy ?? null,
          maxAttempts: definition.settings.maxRetries + 1,
          now,
        })
        summary.processed += 1
        summary.executions.push({
          automationId: row.automation.id,
          executionId: result.executionId,
          status: result.status,
          deduplicated: result.deduplicated,
          triggerType: 'customer_created',
        })
      } catch (error) {
        safeLog('customer_created trigger failed', error)
      }
    }
  } catch (error) {
    safeLog('customer_created dispatch failed', error)
  }
  return summary
}
