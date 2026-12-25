import { getActionDefinition, type ActionDefinition } from '../../../shared/automations/catalog.js'
import type {
  ActionInputValue,
  AutomationCondition,
  ConditionMatch,
  TriggerConfig,
  WorkflowAction,
  WorkflowDefinition,
} from '../../../shared/automations/types.js'

export const MAX_TOTAL_EXECUTION_MS = 10_000

export class AutomationActionError extends Error {
  readonly code: string
  readonly retryable: boolean

  constructor(code: string, message: string, retryable = true) {
    super(message)
    this.name = 'AutomationActionError'
    this.code = code
    this.retryable = retryable
  }
}

export interface ExecutionContext {
  organizationId: string
  automationId: string
  automationName: string
  automationVersionId: string | null
  executionId: string
  mode: 'live' | 'test'
  triggerSource: string
  actorId: string | null
  permissions: string[]
  approval: boolean
  data: Record<string, unknown>
  now: Date
}

export interface StepExecution {
  stepId: string
  stepIndex: number
  stepType: 'trigger' | 'condition' | 'action'
  stepName: string
  actionKey: string | null
  status: 'successful' | 'failed' | 'skipped'
  attempt: number
  input: unknown
  output: unknown
  errorCode: string | null
  errorMessage: string | null
  startedAt: string
  completedAt: string
  durationMs: number
}

export interface ActionExecutionRequest {
  action: WorkflowAction
  actionDef: ActionDefinition
  inputs: Record<string, ActionInputValue>
  context: ExecutionContext
  attempt: number
}

export type ActionExecutor = (request: ActionExecutionRequest) => Promise<unknown>

export interface ConditionEvaluation {
  id: string
  field: string
  operator: string
  expected: string | number | boolean | null
  actual: string | number | boolean | null
  result: boolean
}

export interface ConditionResult {
  match: ConditionMatch
  met: boolean
  evaluations: ConditionEvaluation[]
}

export interface RunDefinitionInput {
  definition: WorkflowDefinition
  context: ExecutionContext
  executeAction: ActionExecutor
  onStep?: (step: StepExecution) => Promise<void> | void
  startIndex?: number
}

export interface RunDefinitionResult {
  status: 'successful' | 'failed'
  conditionsMet: boolean
  evaluations: ConditionEvaluation[]
  steps: StepExecution[]
  output: Record<string, unknown>
  errorCode: string | null
  errorMessage: string | null
}

export function checkActionAuthorization(
  actionDef: ActionDefinition,
  context: Pick<ExecutionContext, 'permissions' | 'approval' | 'mode'>
): void {
  if (!context.permissions.includes(actionDef.requiredPermission)) {
    throw new AutomationActionError(
      'PERMISSION_DENIED',
      `This action requires the ${actionDef.requiredPermission} permission.`,
      false
    )
  }
  if ((actionDef.requiresApproval || actionDef.destructive) && context.mode === 'live' && !context.approval) {
    throw new AutomationActionError(
      'APPROVAL_REQUIRED',
      'This action requires explicit approval before it can run for real.',
      false
    )
  }
}

export function renderTemplate(template: string, data: Record<string, unknown>): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g, (_match, key: string) => {
    const value = data[key]
    if (value === undefined || value === null) return ''
    if (typeof value === 'string') return value.slice(0, 500)
    if (typeof value === 'number' || typeof value === 'boolean') return String(value)
    return ''
  })
}

export function renderActionInputs(
  action: WorkflowAction,
  actionDef: ActionDefinition,
  data: Record<string, unknown>
): Record<string, ActionInputValue> {
  const rendered: Record<string, ActionInputValue> = {}
  for (const field of actionDef.fields) {
    const raw = action.inputs[field.key]
    if (raw === undefined || raw === null) continue
    if (field.type === 'number' && field.key !== 'title' && typeof raw === 'string') {
      const replaced = renderTemplate(raw, data).trim()
      if (replaced === '') continue
      const numeric = Number(replaced)
      rendered[field.key] = Number.isFinite(numeric) ? numeric : replaced
      continue
    }
    if (typeof raw === 'string') {
      rendered[field.key] = renderTemplate(raw, data).trim()
    } else {
      rendered[field.key] = raw
    }
  }
  return rendered
}

function scalarForEvaluation(value: unknown): string | number | boolean | null {
  if (value === null || value === undefined) return null
  if (typeof value === 'number' || typeof value === 'boolean') return value
  const text = String(value)
  return text.length > 200 ? `${text.slice(0, 200)}…` : text
}

export function evaluateCondition(condition: AutomationCondition, data: Record<string, unknown>): boolean {
  const raw = data[condition.field]
  const expected = condition.value
  const operator = condition.operator

  if (operator === 'exists') {
    return raw !== undefined && raw !== null && String(raw).trim() !== ''
  }
  if (operator === 'not_exists') {
    return raw === undefined || raw === null || String(raw).trim() === ''
  }

  if (operator === 'equals' || operator === 'not_equals') {
    let equal: boolean
    const rawNumber = Number(raw)
    const expectedNumber = Number(expected)
    const bothEmpty = (raw === undefined || raw === null || raw === '') && (expected === undefined || expected === null || expected === '')
    if (bothEmpty) {
      equal = true
    } else if (
      raw !== undefined &&
      raw !== null &&
      raw !== '' &&
      expected !== undefined &&
      expected !== null &&
      expected !== '' &&
      (typeof raw === 'number' || typeof expected === 'number') &&
      Number.isFinite(rawNumber) &&
      Number.isFinite(expectedNumber)
    ) {
      equal = rawNumber === expectedNumber
    } else {
      equal = String(raw ?? '').trim().toLowerCase() === String(expected ?? '').trim().toLowerCase()
    }
    return operator === 'equals' ? equal : !equal
  }

  if (operator === 'contains') {
    return String(raw ?? '').toLowerCase().includes(String(expected ?? '').toLowerCase())
  }

  if (operator === 'greater_than' || operator === 'less_than') {
    const rawNumber = Number(raw)
    const expectedNumber = Number(expected)
    if (!Number.isFinite(rawNumber) || !Number.isFinite(expectedNumber)) return false
    return operator === 'greater_than' ? rawNumber > expectedNumber : rawNumber < expectedNumber
  }

  return false
}

export function evaluateConditions(definition: WorkflowDefinition, data: Record<string, unknown>): ConditionResult {
  const evaluations: ConditionEvaluation[] = definition.conditions.map((condition) => ({
    id: condition.id,
    field: condition.field,
    operator: condition.operator,
    expected: condition.value === undefined ? null : condition.value,
    actual: scalarForEvaluation(data[condition.field]),
    result: evaluateCondition(condition, data),
  }))
  if (evaluations.length === 0) {
    return { match: definition.conditionMatch, met: true, evaluations }
  }
  const met =
    definition.conditionMatch === 'all'
      ? evaluations.every((item) => item.result)
      : evaluations.some((item) => item.result)
  return { match: definition.conditionMatch, met, evaluations }
}

export function branchRuns(branch: WorkflowAction['branch'], conditionsMet: boolean): boolean {
  if (branch === 'always') return true
  if (branch === 'when_met') return conditionsMet
  return !conditionsMet
}

function normalizeActionError(error: unknown): AutomationActionError {
  if (error instanceof AutomationActionError) return error
  return new AutomationActionError('ACTION_FAILED', 'The action could not be completed.', true)
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new AutomationActionError('STEP_TIMEOUT', 'The action timed out.', true))
    }, timeoutMs)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        clearTimeout(timer)
        reject(error)
      }
    )
  })
}

export async function runDefinition({
  definition,
  context,
  executeAction,
  onStep,
  startIndex = 1,
}: RunDefinitionInput): Promise<RunDefinitionResult> {
  const steps: StepExecution[] = []
  const runStarted = Date.now()
  const emit = async (step: StepExecution) => {
    steps.push(step)
    if (onStep) await onStep(step)
  }

  const conditionStarted = new Date()
  const conditionResult = evaluateConditions(definition, context.data)
  const conditionCompleted = new Date()
  await emit({
    stepId: 'condition',
    stepIndex: startIndex,
    stepType: 'condition',
    stepName: definition.conditions.length > 0 ? 'Evaluate conditions' : 'No conditions',
    actionKey: null,
    status: 'successful',
    attempt: 1,
    input: {
      conditionMatch: definition.conditionMatch,
      conditions: definition.conditions.map((condition) => ({
        field: condition.field,
        operator: condition.operator,
        value: condition.value ?? null,
      })),
    },
    output: conditionResult,
    errorCode: null,
    errorMessage: null,
    startedAt: conditionStarted.toISOString(),
    completedAt: conditionCompleted.toISOString(),
    durationMs: conditionCompleted.getTime() - conditionStarted.getTime(),
  })

  let hadFailure = false
  let firstError: AutomationActionError | null = null
  let actionsExecuted = 0
  let actionsSkipped = 0
  let actionsFailed = 0

  actionsLoop: for (let index = 0; index < definition.actions.length; index += 1) {
    const action = definition.actions[index]
    const stepIndex = startIndex + 1 + index
    const stepName = action.label?.trim() || getActionDefinition(action.actionKey).label
    const nowIso = new Date().toISOString()

    if (!branchRuns(action.branch, conditionResult.met)) {
      actionsSkipped += 1
      await emit({
        stepId: action.id,
        stepIndex,
        stepType: 'action',
        stepName,
        actionKey: action.actionKey,
        status: 'skipped',
        attempt: 1,
        input: { branch: action.branch },
        output: { reason: 'branch_not_taken', conditionsMet: conditionResult.met },
        errorCode: null,
        errorMessage: null,
        startedAt: nowIso,
        completedAt: nowIso,
        durationMs: 0,
      })
      continue
    }

    let actionDef: ActionDefinition
    let renderedInputs: Record<string, ActionInputValue>
    try {
      actionDef = getActionDefinition(action.actionKey)
      renderedInputs = renderActionInputs(action, actionDef, context.data)
      checkActionAuthorization(actionDef, context)
    } catch (error) {
      const actionError = normalizeActionError(error)
      actionsFailed += 1
      hadFailure = true
      firstError ??= actionError
      const now = new Date().toISOString()
      await emit({
        stepId: action.id,
        stepIndex,
        stepType: 'action',
        stepName,
        actionKey: action.actionKey,
        status: 'failed',
        attempt: 1,
        input: action.inputs,
        output: null,
        errorCode: actionError.code,
        errorMessage: actionError.message,
        startedAt: now,
        completedAt: now,
        durationMs: 0,
      })
      if (action.onError === 'stop') break actionsLoop
      continue
    }

    const maxAttempts = Math.min(3, Math.max(1, action.retry?.maxAttempts ?? 1))
    const actionStarted = Date.now()
    let succeeded = false
    let lastError: AutomationActionError | null = null
    let lastAttempt = 1

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      lastAttempt = attempt
      const elapsed = Date.now() - runStarted
      const remaining = MAX_TOTAL_EXECUTION_MS - elapsed
      if (remaining <= 0) {
        lastError = new AutomationActionError('EXECUTION_TIMEOUT', 'The workflow exceeded its execution time limit.', false)
        break
      }
      try {
        const actionTimeout = Math.min(definition.settings.timeoutMs, remaining)
        const result = await withTimeout(
          Promise.resolve(executeAction({ action, actionDef, inputs: renderedInputs, context, attempt })),
          actionTimeout
        )
        const completed = new Date()
        actionsExecuted += 1
        await emit({
          stepId: action.id,
          stepIndex,
          stepType: 'action',
          stepName,
          actionKey: action.actionKey,
          status: 'successful',
          attempt,
          input: renderedInputs,
          output: result,
          errorCode: null,
          errorMessage: null,
          startedAt: new Date(actionStarted).toISOString(),
          completedAt: completed.toISOString(),
          durationMs: completed.getTime() - actionStarted,
        })
        succeeded = true
        break
      } catch (error) {
        lastError = normalizeActionError(error)
        if (!lastError.retryable || attempt >= maxAttempts) break
      }
    }

    if (!succeeded) {
      const error = lastError ?? new AutomationActionError('ACTION_FAILED', 'The action could not be completed.', true)
      actionsFailed += 1
      hadFailure = true
      firstError ??= error
      const completed = new Date()
      await emit({
        stepId: action.id,
        stepIndex,
        stepType: 'action',
        stepName,
        actionKey: action.actionKey,
        status: 'failed',
        attempt: lastAttempt,
        input: renderedInputs,
        output: null,
        errorCode: error.code,
        errorMessage: error.message,
        startedAt: new Date(actionStarted).toISOString(),
        completedAt: completed.toISOString(),
        durationMs: completed.getTime() - actionStarted,
      })
      if (action.onError === 'stop') break actionsLoop
    }
  }

  return {
    status: hadFailure ? 'failed' : 'successful',
    conditionsMet: conditionResult.met,
    evaluations: conditionResult.evaluations,
    steps,
    output: {
      simulated: context.mode === 'test',
      conditionsMet: conditionResult.met,
      actionsExecuted,
      actionsSkipped,
      actionsFailed,
      results: steps
        .filter((step) => step.stepType === 'action' && step.status === 'successful')
        .map((step) => ({ stepId: step.stepId, actionKey: step.actionKey, output: step.output })),
    },
    errorCode: firstError?.code ?? null,
    errorMessage: firstError?.message ?? null,
  }
}

/** Computes the next scheduled run in UTC from a schedule trigger configuration. */
export function computeNextRun(config: TriggerConfig, from: Date = new Date()): Date {
  const next = new Date(from.getTime())
  next.setUTCSeconds(0, 0)

  if (!config.frequency || config.frequency === 'hourly') {
    next.setUTCMinutes(0, 0, 0)
    next.setUTCHours(next.getUTCHours() + 1)
    return next
  }

  const [hoursText, minutesText] = (config.time ?? '09:00').split(':')
  const hours = Number.parseInt(hoursText, 10)
  const minutes = Number.parseInt(minutesText, 10)
  const safeHours = Number.isFinite(hours) ? Math.min(23, Math.max(0, hours)) : 9
  const safeMinutes = Number.isFinite(minutes) ? Math.min(59, Math.max(0, minutes)) : 0

  if (config.frequency === 'daily') {
    next.setUTCHours(safeHours, safeMinutes, 0, 0)
    if (next.getTime() <= from.getTime()) next.setUTCDate(next.getUTCDate() + 1)
    return next
  }

  const weekday = config.weekday ?? 0
  next.setUTCHours(safeHours, safeMinutes, 0, 0)
  const delta = (weekday - next.getUTCDay() + 7) % 7
  next.setUTCDate(next.getUTCDate() + delta)
  if (next.getTime() <= from.getTime()) next.setUTCDate(next.getUTCDate() + 7)
  return next
}
