import type {
  ActionKey,
  AutomationCategory,
  ConditionOperator,
  TriggerType,
  WorkflowDefinition,
} from './types.js'

export interface CategoryDefinition {
  id: AutomationCategory
  label: string
  description: string
}

export const AUTOMATION_CATEGORIES: readonly CategoryDefinition[] = [
  { id: 'customer-follow-up', label: 'Customer follow-up', description: 'Welcome, onboard and re-engage customers.' },
  { id: 'project-monitoring', label: 'Project monitoring', description: 'Keep projects and their open work visible.' },
  { id: 'task-management', label: 'Task management', description: 'Create, assign and follow up on internal tasks.' },
  { id: 'invoice-monitoring', label: 'Invoice monitoring', description: 'Follow up on overdue receivables.' },
  { id: 'meeting-follow-up', label: 'Meeting follow-up', description: 'Turn meeting outcomes into action items.' },
  { id: 'general', label: 'General', description: 'Any other internal workflow.' },
]

export function categoryLabel(category: string): string {
  return AUTOMATION_CATEGORIES.find((item) => item.id === category)?.label ?? 'General'
}

export interface TriggerFieldDefinition {
  key: string
  label: string
  type: 'string' | 'number' | 'select'
  options?: readonly string[]
  token?: boolean
  group?: string
}

export interface TriggerDefinition {
  type: TriggerType
  label: string
  shortLabel: string
  description: string
  fields: readonly TriggerFieldDefinition[]
  needsSample: 'customer' | 'invoice' | 'task' | 'none'
}

export const TRIGGER_DEFINITIONS: readonly TriggerDefinition[] = [
  {
    type: 'manual',
    label: 'Run manually',
    shortLabel: 'Manual',
    description: 'Start this workflow from the builder or Automations list. Useful for follow-ups after a meeting or any repeated process.',
    needsSample: 'none',
    fields: [
      { key: 'input.title', label: 'Input title', type: 'string', token: true, group: 'Manual input' },
      { key: 'input.notes', label: 'Input notes', type: 'string', token: true, group: 'Manual input' },
    ],
  },
  {
    type: 'schedule',
    label: 'On a schedule',
    shortLabel: 'Schedule',
    description: 'Run on a repeating schedule. Due schedules are picked up by the serverless trigger check.',
    needsSample: 'none',
    fields: [
      { key: 'now.hour', label: 'Current hour (0–23)', type: 'number', token: true, group: 'Current time' },
      { key: 'now.weekday', label: 'Current weekday (0 = Sunday)', type: 'number', token: true, group: 'Current time' },
      { key: 'now.date', label: 'Current date', type: 'string', token: true, group: 'Current time' },
    ],
  },
  {
    type: 'customer_created',
    label: 'When a customer is added',
    shortLabel: 'New customer',
    description: 'Triggers once for each new customer record created in this workspace.',
    needsSample: 'customer',
    fields: [
      { key: 'customer.name', label: 'Customer name', type: 'string', token: true, group: 'Customer' },
      { key: 'customer.email', label: 'Customer email', type: 'string', token: true, group: 'Customer' },
      { key: 'customer.status', label: 'Customer status', type: 'select', options: ['active', 'prospect', 'inactive'], token: true, group: 'Customer' },
      { key: 'customer.phone', label: 'Customer phone', type: 'string', token: true, group: 'Customer' },
    ],
  },
  {
    type: 'invoice_overdue',
    label: 'When an invoice is overdue',
    shortLabel: 'Overdue invoice',
    description: 'Triggers once per overdue invoice and due date when the trigger check runs.',
    needsSample: 'invoice',
    fields: [
      { key: 'invoice.number', label: 'Invoice number', type: 'string', token: true, group: 'Invoice' },
      { key: 'invoice.status', label: 'Invoice status', type: 'string', token: true, group: 'Invoice' },
      { key: 'invoice.days_overdue', label: 'Days overdue', type: 'number', token: true, group: 'Invoice' },
      { key: 'invoice.total_minor', label: 'Total (minor units)', type: 'number', token: true, group: 'Invoice' },
      { key: 'invoice.customer_name', label: 'Customer name', type: 'string', token: true, group: 'Invoice' },
      { key: 'invoice.due_at', label: 'Due date', type: 'string', token: true, group: 'Invoice' },
    ],
  },
  {
    type: 'task_overdue',
    label: 'When a task is overdue',
    shortLabel: 'Overdue task',
    description: 'Triggers once per overdue open task when the trigger check runs.',
    needsSample: 'task',
    fields: [
      { key: 'task.title', label: 'Task title', type: 'string', token: true, group: 'Task' },
      { key: 'task.priority', label: 'Task priority', type: 'select', options: ['low', 'medium', 'high', 'urgent'], token: true, group: 'Task' },
      { key: 'task.status', label: 'Task status', type: 'string', token: true, group: 'Task' },
      { key: 'task.days_overdue', label: 'Days overdue', type: 'number', token: true, group: 'Task' },
      { key: 'task.due_at', label: 'Due date', type: 'string', token: true, group: 'Task' },
    ],
  },
]

export function getTriggerDefinition(type: TriggerType): TriggerDefinition {
  return TRIGGER_DEFINITIONS.find((item) => item.type === type) ?? TRIGGER_DEFINITIONS[0]
}

export function triggerLabel(type: TriggerType): string {
  return getTriggerDefinition(type).shortLabel
}

export function getTriggerFields(type: TriggerType): readonly TriggerFieldDefinition[] {
  return getTriggerDefinition(type).fields
}

export function getTriggerTokens(type: TriggerType): string[] {
  return getTriggerFields(type).filter((field) => field.token).map((field) => `{{${field.key}}}`)
}

export interface ConditionOperatorDefinition {
  value: ConditionOperator
  label: string
  valueRequired: boolean
  numeric?: boolean
}

export const CONDITION_OPERATORS: readonly ConditionOperatorDefinition[] = [
  { value: 'equals', label: 'equals', valueRequired: true },
  { value: 'not_equals', label: 'does not equal', valueRequired: true },
  { value: 'contains', label: 'contains', valueRequired: true },
  { value: 'greater_than', label: 'is greater than', valueRequired: true, numeric: true },
  { value: 'less_than', label: 'is less than', valueRequired: true, numeric: true },
  { value: 'exists', label: 'has a value', valueRequired: false },
  { value: 'not_exists', label: 'is empty', valueRequired: false },
]

export interface ActionFieldDefinition {
  key: string
  label: string
  type: 'text' | 'textarea' | 'select' | 'number'
  required?: boolean
  options?: readonly { value: string; label: string }[]
  placeholder?: string
  hint?: string
  defaultValue?: string | number
  min?: number
  max?: number
  supportsVariables?: boolean
}

export interface ActionDefinition {
  key: ActionKey
  label: string
  description: string
  requiredPermission: string
  risk: 'write' | 'privileged'
  destructive: boolean
  requiresApproval: boolean
  fields: readonly ActionFieldDefinition[]
  outputSummary: string
}

export const ACTION_DEFINITIONS: readonly ActionDefinition[] = [
  {
    key: 'create_task',
    label: 'Create a task',
    description: 'Adds a task to the workspace task list.',
    requiredPermission: 'tasks.create',
    risk: 'write',
    destructive: false,
    requiresApproval: false,
    outputSummary: 'Task record',
    fields: [
      { key: 'title', label: 'Task title', type: 'text', required: true, placeholder: 'Follow up with {{customer.name}}', supportsVariables: true },
      { key: 'description', label: 'Description', type: 'textarea', placeholder: 'What should be done?', supportsVariables: true },
      {
        key: 'priority',
        label: 'Priority',
        type: 'select',
        options: [
          { value: 'low', label: 'Low' },
          { value: 'medium', label: 'Medium' },
          { value: 'high', label: 'High' },
          { value: 'urgent', label: 'Urgent' },
        ],
        defaultValue: 'medium',
      },
      { key: 'dueInDays', label: 'Due in (days)', type: 'number', defaultValue: 3, min: 0, max: 30, hint: '0 means due today.' },
    ],
  },
  {
    key: 'create_notification',
    label: 'Send an in-app notification',
    description: 'Adds a notification for the person who owns this automation.',
    requiredPermission: 'automations.execute',
    risk: 'write',
    destructive: false,
    requiresApproval: false,
    outputSummary: 'Notification record',
    fields: [
      { key: 'title', label: 'Notification title', type: 'text', required: true, placeholder: 'Overdue invoice {{invoice.number}}', supportsVariables: true },
      { key: 'body', label: 'Message', type: 'textarea', placeholder: 'Add context for the workspace team.', supportsVariables: true },
    ],
  },
  {
    key: 'log_activity',
    label: 'Log an activity',
    description: 'Records an entry in the workspace activity log for traceability.',
    requiredPermission: 'automations.execute',
    risk: 'write',
    destructive: false,
    requiresApproval: false,
    outputSummary: 'Activity record',
    fields: [
      { key: 'note', label: 'Activity note', type: 'textarea', placeholder: 'Automation ran for {{customer.name}}.', supportsVariables: true },
    ],
  },
  {
    key: 'update_task_status',
    label: 'Update a task status',
    description: 'Changes the status of an existing task. Requires an explicit approval for live runs.',
    requiredPermission: 'tasks.update',
    risk: 'privileged',
    destructive: false,
    requiresApproval: true,
    outputSummary: 'Updated task record',
    fields: [
      { key: 'taskId', label: 'Task ID', type: 'text', required: true, defaultValue: '{{task.id}}', supportsVariables: true, hint: 'Use {{task.id}} for overdue-task workflows or paste a task UUID.' },
      {
        key: 'status',
        label: 'New status',
        type: 'select',
        options: [
          { value: 'todo', label: 'To do' },
          { value: 'in_progress', label: 'In progress' },
          { value: 'done', label: 'Done' },
        ],
        defaultValue: 'done',
      },
    ],
  },
  {
    key: 'update_customer_status',
    label: 'Update a customer status',
    description: 'Changes the status of an existing customer. Requires an explicit approval for live runs.',
    requiredPermission: 'customers.update',
    risk: 'privileged',
    destructive: false,
    requiresApproval: true,
    outputSummary: 'Updated customer record',
    fields: [
      { key: 'customerId', label: 'Customer ID', type: 'text', required: true, defaultValue: '{{customer.id}}', supportsVariables: true, hint: 'Use {{customer.id}} for customer workflows or paste a customer UUID.' },
      {
        key: 'status',
        label: 'New status',
        type: 'select',
        options: [
          { value: 'active', label: 'Active' },
          { value: 'prospect', label: 'Prospect' },
          { value: 'inactive', label: 'Inactive' },
        ],
        defaultValue: 'active',
      },
    ],
  },
]

export function getActionDefinition(key: ActionKey): ActionDefinition {
  const found = ACTION_DEFINITIONS.find((item) => item.key === key)
  if (!found) throw new Error(`Unknown action: ${key}`)
  return found
}

export function actionLabel(key: string): string {
  return ACTION_DEFINITIONS.find((item) => item.key === key)?.label ?? key
}

export function defaultInputsForAction(key: ActionKey): Record<string, string | number> {
  const def = getActionDefinition(key)
  const inputs: Record<string, string | number> = {}
  for (const field of def.fields) {
    if (field.defaultValue !== undefined) inputs[field.key] = field.defaultValue
    else if (field.required) inputs[field.key] = ''
    else inputs[field.key] = ''
  }
  return inputs
}

export const TRIGGER_TYPES: readonly TriggerType[] = TRIGGER_DEFINITIONS.map((item) => item.type)
export const ACTION_KEYS: readonly ActionKey[] = ACTION_DEFINITIONS.map((item) => item.key)
export const CONDITION_FIELD_FALLBACK = 'trigger.source'

export interface AutomationTemplateDefinition {
  id: string
  name: string
  description: string
  category: AutomationCategory
  triggerSummary: string
  actionSummary: readonly string[]
  definition: WorkflowDefinition
}

export const AUTOMATION_TEMPLATES: readonly AutomationTemplateDefinition[] = [
  {
    id: 'new-customer-follow-up',
    name: 'New customer follow-up',
    description: 'Welcome active customers with a follow-up task, or qualify new prospects with a separate task.',
    category: 'customer-follow-up',
    triggerSummary: 'When a customer is added',
    actionSummary: ['If active: create welcome follow-up task', 'Otherwise: create qualification task', 'Notify the owner'],
    definition: {
      version: 1,
      trigger: { type: 'customer_created', config: {} },
      conditionMatch: 'all',
      conditions: [{ id: 'cond_status', field: 'customer.status', operator: 'equals', value: 'active' }],
      actions: [
        {
          id: 'act_welcome_task',
          actionKey: 'create_task',
          label: 'Welcome follow-up task',
          branch: 'when_met',
          inputs: {
            title: 'Welcome follow-up: {{customer.name}}',
            description: 'Check in with the new customer, confirm onboarding details and agree on next steps.',
            priority: 'medium',
            dueInDays: 2,
          },
          onError: 'stop',
          retry: { maxAttempts: 1 },
        },
        {
          id: 'act_qualify_task',
          actionKey: 'create_task',
          label: 'Qualify new prospect',
          branch: 'when_unmet',
          inputs: {
            title: 'Qualify new prospect: {{customer.name}}',
            description: 'Confirm requirements, budget and timeline before moving this prospect forward.',
            priority: 'medium',
            dueInDays: 1,
          },
          onError: 'stop',
          retry: { maxAttempts: 1 },
        },
        {
          id: 'act_notify',
          actionKey: 'create_notification',
          label: 'Notify owner',
          branch: 'always',
          inputs: {
            title: 'New customer added: {{customer.name}}',
            body: 'A follow-up task was created by the New customer follow-up automation.',
          },
          onError: 'continue',
          retry: { maxAttempts: 1 },
        },
      ],
      settings: { maxRetries: 1, timeoutMs: 5000 },
    },
  },
  {
    id: 'overdue-task-notification',
    name: 'Overdue task notification',
    description: 'Raises an in-app notification and logs an activity when an open task is past its due date.',
    category: 'task-management',
    triggerSummary: 'When a task is overdue',
    actionSummary: ['Notify the owner', 'Log an activity entry'],
    definition: {
      version: 1,
      trigger: { type: 'task_overdue', config: {} },
      conditionMatch: 'all',
      conditions: [{ id: 'cond_overdue', field: 'task.days_overdue', operator: 'greater_than', value: 0 }],
      actions: [
        {
          id: 'act_notify',
          actionKey: 'create_notification',
          label: 'Overdue task notification',
          branch: 'always',
          inputs: {
            title: 'Overdue task: {{task.title}}',
            body: 'This {{task.priority}} priority task is {{task.days_overdue}} day(s) overdue. Review the owner and due date.',
          },
          onError: 'stop',
          retry: { maxAttempts: 1 },
        },
        {
          id: 'act_log',
          actionKey: 'log_activity',
          label: 'Log overdue task',
          branch: 'always',
          inputs: { note: 'Overdue task notification sent for "{{task.title}}".' },
          onError: 'continue',
          retry: { maxAttempts: 1 },
        },
      ],
      settings: { maxRetries: 1, timeoutMs: 5000 },
    },
  },
  {
    id: 'project-status-notification',
    name: 'Project status notification',
    description: 'Creates a daily project status reminder task and notifies the owner so active projects stay reviewed.',
    category: 'project-monitoring',
    triggerSummary: 'On a schedule — daily at 09:00',
    actionSummary: ['Notify the owner', 'Create a daily review task'],
    definition: {
      version: 1,
      trigger: { type: 'schedule', config: { frequency: 'daily', time: '09:00' } },
      conditionMatch: 'all',
      conditions: [],
      actions: [
        {
          id: 'act_notify',
          actionKey: 'create_notification',
          label: 'Daily project status reminder',
          branch: 'always',
          inputs: {
            title: 'Daily project status check',
            body: 'Review active projects, overdue work and blockers for {{now.date}}.',
          },
          onError: 'continue',
          retry: { maxAttempts: 1 },
        },
        {
          id: 'act_review_task',
          actionKey: 'create_task',
          label: 'Create review task',
          branch: 'always',
          inputs: {
            title: 'Review active project status ({{now.date}})',
            description: 'Check active project progress, overdue tasks and blockers, then update stakeholders.',
            priority: 'medium',
            dueInDays: 0,
          },
          onError: 'stop',
          retry: { maxAttempts: 1 },
        },
      ],
      settings: { maxRetries: 1, timeoutMs: 5000 },
    },
  },
  {
    id: 'invoice-follow-up',
    name: 'Invoice follow-up',
    description: 'Creates a high-priority follow-up task and notification for each overdue invoice.',
    category: 'invoice-monitoring',
    triggerSummary: 'When an invoice is overdue',
    actionSummary: ['Create follow-up task', 'Notify the owner', 'Log an activity entry'],
    definition: {
      version: 1,
      trigger: { type: 'invoice_overdue', config: {} },
      conditionMatch: 'all',
      conditions: [{ id: 'cond_overdue', field: 'invoice.days_overdue', operator: 'greater_than', value: 0 }],
      actions: [
        {
          id: 'act_follow_up_task',
          actionKey: 'create_task',
          label: 'Invoice follow-up task',
          branch: 'always',
          inputs: {
            title: 'Follow up on invoice {{invoice.number}}',
            description: 'Invoice for {{invoice.customer_name}} is {{invoice.days_overdue}} day(s) overdue. Confirm payment status and next action.',
            priority: 'high',
            dueInDays: 1,
          },
          onError: 'stop',
          retry: { maxAttempts: 1 },
        },
        {
          id: 'act_notify',
          actionKey: 'create_notification',
          label: 'Overdue invoice notification',
          branch: 'always',
          inputs: {
            title: 'Overdue invoice {{invoice.number}}',
            body: '{{invoice.customer_name}} has an overdue invoice ({{invoice.days_overdue}} day(s) past due).',
          },
          onError: 'continue',
          retry: { maxAttempts: 1 },
        },
        {
          id: 'act_log',
          actionKey: 'log_activity',
          label: 'Log invoice follow-up',
          branch: 'always',
          inputs: { note: 'Invoice follow-up created for {{invoice.number}} ({{invoice.customer_name}}).' },
          onError: 'continue',
          retry: { maxAttempts: 1 },
        },
      ],
      settings: { maxRetries: 1, timeoutMs: 5000 },
    },
  },
  {
    id: 'meeting-action-item-creation',
    name: 'Meeting action-item creation',
    description: 'Turns a meeting follow-up run into a clear action-item task and in-app notification.',
    category: 'meeting-follow-up',
    triggerSummary: 'Run manually after a meeting',
    actionSummary: ['Create action-item task', 'Notify the owner'],
    definition: {
      version: 1,
      trigger: { type: 'manual', config: {} },
      conditionMatch: 'all',
      conditions: [],
      actions: [
        {
          id: 'act_meeting_task',
          actionKey: 'create_task',
          label: 'Meeting action-item task',
          branch: 'always',
          inputs: {
            title: 'Follow up on meeting: {{input.title}}',
            description: 'Capture meeting notes, confirm owners and due dates.\n\nNotes: {{input.notes}}',
            priority: 'medium',
            dueInDays: 1,
          },
          onError: 'stop',
          retry: { maxAttempts: 1 },
        },
        {
          id: 'act_meeting_notify',
          actionKey: 'create_notification',
          label: 'Meeting follow-up notification',
          branch: 'always',
          inputs: {
            title: 'Meeting follow-up ready: {{input.title}}',
            body: 'An action-item task was created from the meeting notes.',
          },
          onError: 'continue',
          retry: { maxAttempts: 1 },
        },
      ],
      settings: { maxRetries: 1, timeoutMs: 5000 },
    },
  },
]

export function getTemplateDefinition(id: string): AutomationTemplateDefinition | null {
  return AUTOMATION_TEMPLATES.find((template) => template.id === id) ?? null
}
