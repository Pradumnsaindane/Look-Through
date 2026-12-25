import { and, eq } from 'drizzle-orm'
import { db } from '../../persistence/drizzle.js'
import { activities, customers, notifications, tasks } from '../../persistence/schema.js'
import type { ActionInputValue } from '../../../shared/automations/types.js'
import { AutomationActionError, type ActionExecutionRequest } from './engine.js'
import { isUuid } from './repository.js'

const TASK_PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const
const TASK_STATUSES = ['todo', 'in_progress', 'done', 'cancelled'] as const
const CUSTOMER_STATUSES = ['active', 'prospect', 'inactive'] as const

function textInput(inputs: Record<string, ActionInputValue>, key: string): string {
  const raw = inputs[key]
  if (raw === undefined || raw === null) return ''
  return String(raw).trim()
}

function numberInput(inputs: Record<string, ActionInputValue>, key: string, fallback: number): number {
  const raw = inputs[key]
  if (raw === undefined || raw === null || raw === '') return fallback
  const parsed = Number(raw)
  return Number.isFinite(parsed) ? parsed : fallback
}

function simulate(actionKey: string, inputs: Record<string, ActionInputValue>): Record<string, unknown> {
  switch (actionKey) {
    case 'create_task':
      return { simulated: true, summary: `Would create task "${textInput(inputs, 'title')}"`, priority: textInput(inputs, 'priority') || 'medium' }
    case 'create_notification':
      return { simulated: true, summary: `Would send notification "${textInput(inputs, 'title')}"` }
    case 'log_activity':
      return { simulated: true, summary: 'Would log an activity entry', note: textInput(inputs, 'note').slice(0, 160) }
    case 'update_task_status':
      return { simulated: true, summary: `Would update task ${textInput(inputs, 'taskId')} to ${textInput(inputs, 'status')}` }
    case 'update_customer_status':
      return { simulated: true, summary: `Would update customer ${textInput(inputs, 'customerId')} to ${textInput(inputs, 'status')}` }
    default:
      return { simulated: true, summary: 'Action simulated.' }
  }
}

/**
 * Executes one native Look Through action for an automation run.
 * Every write is scoped by the authenticated organization and validated against the schema's
 * accepted values. Test-mode runs never touch the database.
 */
export async function executeNativeAction(request: ActionExecutionRequest): Promise<Record<string, unknown>> {
  const { action, inputs, context } = request
  const actionKey = action.actionKey

  if (context.mode === 'test') return simulate(actionKey, inputs)

  switch (actionKey) {
    case 'create_task': {
      const title = textInput(inputs, 'title')
      if (!title || title.length > 240) {
        throw new AutomationActionError('VALIDATION_ERROR', 'A task title between 1 and 240 characters is required.', false)
      }
      const priority = textInput(inputs, 'priority') || 'medium'
      if (!(TASK_PRIORITIES as readonly string[]).includes(priority)) {
        throw new AutomationActionError('VALIDATION_ERROR', 'Invalid task priority.', false)
      }
      const dueInDays = Math.min(60, Math.max(0, Math.round(numberInput(inputs, 'dueInDays', 3))))
      const dueAt = new Date(context.now.getTime() + dueInDays * 86_400_000)
      const [created] = await db
        .insert(tasks)
        .values({
          organizationId: context.organizationId,
          title,
          priority,
          status: 'todo',
          assigneeId: isUuid(context.actorId) ? context.actorId : null,
          dueAt,
        })
        .returning()
      if (!created) throw new AutomationActionError('ACTION_FAILED', 'The task could not be created.')
      return { taskId: created.id, title: created.title, priority: created.priority, dueAt: dueAt.toISOString() }
    }

    case 'create_notification': {
      if (!isUuid(context.actorId)) {
        throw new AutomationActionError('NO_RECIPIENT', 'A notification recipient could not be resolved for this automation.', false)
      }
      const title = textInput(inputs, 'title')
      if (!title || title.length > 200) {
        throw new AutomationActionError('VALIDATION_ERROR', 'A notification title between 1 and 200 characters is required.', false)
      }
      const body = textInput(inputs, 'body').slice(0, 2000)
      const [created] = await db
        .insert(notifications)
        .values({
          organizationId: context.organizationId,
          userId: context.actorId,
          title,
          body,
        })
        .returning()
      if (!created) throw new AutomationActionError('ACTION_FAILED', 'The notification could not be created.')
      return { notificationId: created.id, title: created.title }
    }

    case 'log_activity': {
      const note = textInput(inputs, 'note').slice(0, 1000) || `Automation "${context.automationName}" ran.`
      const [created] = await db
        .insert(activities)
        .values({
          organizationId: context.organizationId,
          actorId: isUuid(context.actorId) ? context.actorId : null,
          entityType: 'automation',
          entityId: context.automationId,
          action: 'automation.activity',
          metadata: {
            note,
            executionId: context.executionId,
            mode: context.mode,
            triggerSource: context.triggerSource,
          },
        })
        .returning()
      if (!created) throw new AutomationActionError('ACTION_FAILED', 'The activity could not be logged.')
      return { activityId: created.id, note }
    }

    case 'update_task_status': {
      const taskId = textInput(inputs, 'taskId')
      const status = textInput(inputs, 'status')
      if (!isUuid(taskId)) {
        throw new AutomationActionError('VALIDATION_ERROR', 'A valid task id is required to update a task.', false)
      }
      if (!(TASK_STATUSES as readonly string[]).includes(status)) {
        throw new AutomationActionError('VALIDATION_ERROR', 'Invalid task status.', false)
      }
      const [existing] = await db
        .select()
        .from(tasks)
        .where(and(eq(tasks.organizationId, context.organizationId), eq(tasks.id, taskId)))
        .limit(1)
      if (!existing) {
        throw new AutomationActionError('NOT_FOUND', 'The task was not found in this workspace.', false)
      }
      const [updated] = await db
        .update(tasks)
        .set({ status, updatedAt: new Date() })
        .where(and(eq(tasks.organizationId, context.organizationId), eq(tasks.id, taskId)))
        .returning()
      if (!updated) throw new AutomationActionError('ACTION_FAILED', 'The task could not be updated.')
      return { taskId: updated.id, previousStatus: existing.status, status: updated.status }
    }

    case 'update_customer_status': {
      const customerId = textInput(inputs, 'customerId')
      const status = textInput(inputs, 'status')
      if (!isUuid(customerId)) {
        throw new AutomationActionError('VALIDATION_ERROR', 'A valid customer id is required to update a customer.', false)
      }
      if (!(CUSTOMER_STATUSES as readonly string[]).includes(status)) {
        throw new AutomationActionError('VALIDATION_ERROR', 'Invalid customer status.', false)
      }
      const [existing] = await db
        .select()
        .from(customers)
        .where(and(eq(customers.organizationId, context.organizationId), eq(customers.id, customerId)))
        .limit(1)
      if (!existing) {
        throw new AutomationActionError('NOT_FOUND', 'The customer was not found in this workspace.', false)
      }
      const [updated] = await db
        .update(customers)
        .set({ status, updatedAt: new Date() })
        .where(and(eq(customers.organizationId, context.organizationId), eq(customers.id, customerId)))
        .returning()
      if (!updated) throw new AutomationActionError('ACTION_FAILED', 'The customer could not be updated.')
      return { customerId: updated.id, previousStatus: existing.status, status: updated.status }
    }

    default:
      throw new AutomationActionError('UNKNOWN_ACTION', 'This action is not supported by the execution engine.', false)
  }
}
