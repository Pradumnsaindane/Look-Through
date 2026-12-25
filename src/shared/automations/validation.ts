import { z } from 'zod'
import {
  ACTION_DEFINITIONS,
  CONDITION_OPERATORS,
  TRIGGER_DEFINITIONS,
  getActionDefinition,
  getTriggerDefinition,
  getTriggerFields,
} from './catalog.js'
import type { WorkflowDefinition } from './types.js'

const idPattern = /^[a-zA-Z0-9_-]{1,64}$/
const keyPattern = /^[a-zA-Z0-9_.-]{1,80}$/

const triggerConfigSchema = z.object({
  frequency: z.enum(['hourly', 'daily', 'weekly']).optional(),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
  weekday: z.number().int().min(0).max(6).optional(),
})

const triggerSchema = z.object({
  type: z.enum(TRIGGER_DEFINITIONS.map((item) => item.type) as [string, ...string[]]),
  config: triggerConfigSchema.default({}),
})

const conditionSchema = z.object({
  id: z.string().trim().regex(idPattern, 'Condition id is invalid.'),
  field: z.string().trim().regex(keyPattern, 'Condition field is invalid.'),
  operator: z.enum(CONDITION_OPERATORS.map((item) => item.value) as [string, ...string[]]),
  value: z.union([z.string().max(500), z.number().finite(), z.boolean()]).optional(),
})

const actionSchema = z.object({
  id: z.string().trim().regex(idPattern, 'Action id is invalid.'),
  actionKey: z.enum(ACTION_DEFINITIONS.map((item) => item.key) as [string, ...string[]]),
  label: z.string().trim().max(120).optional(),
  branch: z.enum(['always', 'when_met', 'when_unmet']).default('always'),
  inputs: z.record(z.string().max(60), z.union([z.string().max(2000), z.number().finite(), z.boolean()])).default({}),
  onError: z.enum(['stop', 'continue']).default('stop'),
  retry: z.object({ maxAttempts: z.number().int().min(1).max(3) }).default({ maxAttempts: 1 }),
})

const definitionSchema = z.object({
  version: z.literal(1).default(1),
  trigger: triggerSchema,
  conditionMatch: z.enum(['all', 'any']).default('all'),
  conditions: z.array(conditionSchema).max(20, 'A workflow can have at most 20 conditions.').default([]),
  actions: z.array(actionSchema).min(1, 'Add at least one action.').max(10, 'A workflow can have at most 10 actions.').default([]),
  settings: z
    .object({
      maxRetries: z.number().int().min(0).max(3).default(1),
      timeoutMs: z.number().int().min(500).max(8000).default(5000),
    })
    .default({ maxRetries: 1, timeoutMs: 5000 }),
})

export type ValidationResult =
  | { ok: true; definition: WorkflowDefinition }
  | { ok: false; errors: string[] }

function normalizeId(value: string): string {
  return value.trim()
}

function validateScheduleConfig(definition: WorkflowDefinition, errors: string[]): void {
  const { type, config } = definition.trigger
  if (type !== 'schedule') return
  if (!config.frequency) {
    errors.push('Choose a schedule frequency.')
    return
  }
  if (config.frequency === 'daily' && !config.time) errors.push('Choose a time of day for the daily schedule.')
  if (config.frequency === 'weekly') {
    if (!config.time) errors.push('Choose a time of day for the weekly schedule.')
    if (config.weekday === undefined) errors.push('Choose a weekday for the weekly schedule.')
  }
}

function validateConditions(definition: WorkflowDefinition, errors: string[]): void {
  const triggerDef = getTriggerDefinition(definition.trigger.type)
  const allowedFields = new Set(getTriggerFields(definition.trigger.type).map((field) => field.key))
  const seenIds = new Set<string>()
  for (const condition of definition.conditions) {
    if (seenIds.has(condition.id)) errors.push('Condition ids must be unique.')
    seenIds.add(condition.id)
    if (!allowedFields.has(condition.field)) {
      errors.push(`Condition field "${condition.field}" is not available for ${triggerDef.shortLabel} triggers.`)
    }
    const fieldDef = getTriggerFields(definition.trigger.type).find((field) => field.key === condition.field)
    const operatorDef = CONDITION_OPERATORS.find((item) => item.value === condition.operator)
    if (!operatorDef) {
      errors.push('Choose a valid condition operator.')
      continue
    }
    const rawValue = condition.value
    const hasValue = rawValue !== undefined && rawValue !== null && String(rawValue).trim() !== ''
    if (operatorDef.valueRequired && !hasValue) {
      errors.push(`Condition on "${fieldDef?.label ?? condition.field}" needs a value to compare.`)
    }
    if (!operatorDef.valueRequired && hasValue) {
      errors.push(`Condition on "${fieldDef?.label ?? condition.field}" does not take a value.`)
    }
    if (operatorDef.numeric && hasValue && !Number.isFinite(Number(rawValue))) {
      errors.push(`Condition on "${fieldDef?.label ?? condition.field}" requires a number.`)
    }
    if (
      fieldDef?.type === 'select' &&
      fieldDef.options &&
      typeof rawValue === 'string' &&
      !rawValue.includes('{{') &&
      !fieldDef.options.includes(rawValue)
    ) {
      errors.push(`Condition value for "${fieldDef.label}" must be one of: ${fieldDef.options.join(', ')}.`)
    }
  }
}

function validateActions(definition: WorkflowDefinition, errors: string[]): void {
  const seenIds = new Set<string>()
  const hasConditions = definition.conditions.length > 0
  for (const action of definition.actions) {
    if (seenIds.has(action.id)) errors.push('Action ids must be unique.')
    seenIds.add(action.id)
    if (!hasConditions && action.branch !== 'always') {
      errors.push('Add a condition before using conditional branches on an action.')
    }
    if (action.retry.maxAttempts > definition.settings.maxRetries + 1) {
      errors.push(`Action "${action.label ?? action.actionKey}" allows more retries than the workflow retry setting.`)
    }
    const actionDef = ACTION_DEFINITIONS.find((item) => item.key === action.actionKey)
    if (!actionDef) {
      errors.push(`Action "${action.actionKey}" is not available.`)
      continue
    }
    const allowedKeys = new Set(actionDef.fields.map((field) => field.key))
    for (const key of Object.keys(action.inputs)) {
      if (!allowedKeys.has(key)) errors.push(`Unknown input "${key}" for ${actionDef.label}.`)
    }
    for (const field of actionDef.fields) {
      const raw = action.inputs[field.key]
      const textValue = raw === undefined || raw === null ? '' : String(raw).trim()
      if (field.required && !textValue) {
        errors.push(`"${field.label}" is required for ${actionDef.label}.`)
        continue
      }
      if (!textValue) continue
      if (field.type === 'number' && !textValue.includes('{{')) {
        const numeric = Number(textValue)
        if (!Number.isFinite(numeric)) {
          errors.push(`"${field.label}" must be a number.`)
          continue
        }
        if (field.min !== undefined && numeric < field.min) errors.push(`"${field.label}" must be at least ${field.min}.`)
        if (field.max !== undefined && numeric > field.max) errors.push(`"${field.label}" must be at most ${field.max}.`)
      }
      if (field.type === 'select' && field.options && !textValue.includes('{{')) {
        if (!field.options.some((option) => option.value === textValue)) {
          errors.push(`"${field.label}" must be one of the listed options.`)
        }
      }
    }
  }
}

export function validateWorkflowDefinition(input: unknown): ValidationResult {
  const parsed = definitionSchema.safeParse(input)
  if (!parsed.success) {
    const errors = parsed.error.issues.map((issue) => {
      const path = issue.path.length ? `${issue.path.join('.')}: ` : ''
      return `${path}${issue.message}`
    })
    return { ok: false, errors }
  }

  const data = parsed.data
  const inputErrors: string[] = []
  for (const action of data.actions) {
    const actionDef = ACTION_DEFINITIONS.find((item) => item.key === action.actionKey)
    if (!actionDef) continue
    const allowedKeys = new Set(actionDef.fields.map((field) => field.key))
    for (const key of Object.keys(action.inputs)) {
      if (!allowedKeys.has(key)) inputErrors.push(`Unknown input "${key}" for ${actionDef.label}.`)
    }
  }
  if (inputErrors.length > 0) return { ok: false, errors: inputErrors }
  const triggerDef = getTriggerDefinition(data.trigger.type as WorkflowDefinition['trigger']['type'])
  const normalizedTriggerConfig =
    triggerDef.type === 'schedule'
      ? {
          frequency: data.trigger.config.frequency,
          time: data.trigger.config.time,
          weekday: data.trigger.config.weekday,
        }
      : {}

  const definition = {
    version: 1,
    trigger: { type: triggerDef.type, config: normalizedTriggerConfig },
    conditionMatch: data.conditionMatch,
    conditions: data.conditions.map((condition) => ({
      ...condition,
      id: normalizeId(condition.id),
      field: condition.field.trim(),
      value: condition.value,
    })),
    actions: data.actions.map((action) => {
      const def = getActionDefinition(action.actionKey as WorkflowDefinition['actions'][number]['actionKey'])
      const cleanedInputs: Record<string, string | number | boolean> = {}
      for (const field of def.fields) {
        const raw = action.inputs[field.key]
        if (raw === undefined) continue
        cleanedInputs[field.key] = typeof raw === 'string' ? raw.trim() : raw
      }
      return {
        id: normalizeId(action.id),
        actionKey: def.key,
        label: action.label ? action.label.trim() : undefined,
        branch: action.branch,
        inputs: cleanedInputs,
        onError: action.onError,
        retry: { maxAttempts: action.retry.maxAttempts },
      }
    }),
    settings: {
      maxRetries: data.settings.maxRetries,
      timeoutMs: data.settings.timeoutMs,
    },
  } as WorkflowDefinition

  const shapeErrors: string[] = []
  validateScheduleConfig(definition, shapeErrors)
  validateConditions(definition, shapeErrors)
  validateActions(definition, shapeErrors)
  if (shapeErrors.length > 0) return { ok: false, errors: shapeErrors }
  return { ok: true, definition }
}

export function formatValidationErrors(errors: string[]): string {
  return errors.slice(0, 3).join(' ')
}

/** Ensures a definition has unique, stable ids before validation or persistence. */
export function normalizeDefinitionIds(input: unknown): unknown {
  if (!input || typeof input !== 'object') return input
  const candidate = input as Record<string, unknown>
  const conditions = Array.isArray(candidate.conditions)
    ? candidate.conditions.map((condition, index) => {
        if (!condition || typeof condition !== 'object') return condition
        const row = condition as Record<string, unknown>
        const id = typeof row.id === 'string' && row.id.trim() ? row.id : `cond_${index + 1}`
        return { ...row, id }
      })
    : candidate.conditions
  const actions = Array.isArray(candidate.actions)
    ? candidate.actions.map((action, index) => {
        if (!action || typeof action !== 'object') return action
        const row = action as Record<string, unknown>
        const id = typeof row.id === 'string' && row.id.trim() ? row.id : `act_${index + 1}`
        return { ...row, id }
      })
    : candidate.actions
  return { ...candidate, conditions, actions }
}
