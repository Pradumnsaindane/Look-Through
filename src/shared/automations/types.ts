export type AutomationCategory =
  | 'customer-follow-up'
  | 'project-monitoring'
  | 'task-management'
  | 'invoice-monitoring'
  | 'meeting-follow-up'
  | 'general'

export type AutomationStatus = 'draft' | 'active' | 'paused' | 'archived'

export type TriggerType = 'manual' | 'schedule' | 'customer_created' | 'invoice_overdue' | 'task_overdue'

export type ConditionOperator =
  | 'equals'
  | 'not_equals'
  | 'contains'
  | 'greater_than'
  | 'less_than'
  | 'exists'
  | 'not_exists'

export type ConditionMatch = 'all' | 'any'

export type ActionKey =
  | 'create_task'
  | 'create_notification'
  | 'log_activity'
  | 'update_task_status'
  | 'update_customer_status'

export type ActionBranch = 'always' | 'when_met' | 'when_unmet'

export type ActionInputValue = string | number | boolean

export interface TriggerConfig {
  frequency?: 'hourly' | 'daily' | 'weekly'
  time?: string
  weekday?: number
}

export interface WorkflowTrigger {
  type: TriggerType
  config: TriggerConfig
}

export interface AutomationCondition {
  id: string
  field: string
  operator: ConditionOperator
  value?: string | number | boolean
}

export interface WorkflowAction {
  id: string
  actionKey: ActionKey
  label?: string
  branch: ActionBranch
  inputs: Record<string, ActionInputValue>
  onError: 'stop' | 'continue'
  retry: { maxAttempts: number }
}

export interface WorkflowDefinition {
  version: 1
  trigger: WorkflowTrigger
  conditionMatch: ConditionMatch
  conditions: AutomationCondition[]
  actions: WorkflowAction[]
  settings: {
    maxRetries: number
    timeoutMs: number
  }
}

export type ExecutionStatus = 'pending' | 'running' | 'successful' | 'failed' | 'cancelled'
export type ExecutionMode = 'live' | 'test'
export type StepStatus = 'pending' | 'running' | 'successful' | 'failed' | 'skipped'

export interface AutomationCapabilities {
  read: boolean
  create: boolean
  update: boolean
  activate: boolean
  execute: boolean
  delete: boolean
}

export interface AutomationVersionRecord {
  id: string
  automationId: string
  versionNumber: number
  status: 'draft' | 'published' | 'archived'
  definition: WorkflowDefinition
  createdAt: string
  publishedAt: string | null
}

export interface AutomationTriggerRecord {
  id: string
  automationId: string
  versionId: string | null
  type: TriggerType
  config: TriggerConfig
  enabled: boolean
  lastTriggeredAt: string | null
  nextRunAt: string | null
}

export interface AutomationSummary {
  id: string
  name: string
  description: string
  category: AutomationCategory
  status: AutomationStatus
  currentVersionId: string | null
  currentVersionNumber: number | null
  hasDraft: boolean
  triggerType: TriggerType
  triggerLabel: string
  executionCount: number
  lastRunAt: string | null
  lastExecutionStatus: ExecutionStatus | null
  createdAt: string
  updatedAt: string
}

export interface AutomationDetail {
  automation: AutomationSummary & {
    createdBy: string | null
    updatedBy: string | null
  }
  draftVersion: AutomationVersionRecord | null
  publishedVersion: AutomationVersionRecord | null
  versions: AutomationVersionRecord[]
  triggers: AutomationTriggerRecord[]
  recentExecutions: ExecutionSummary[]
}

export interface ExecutionSummary {
  id: string
  organizationId: string
  automationId: string
  automationName: string
  versionId: string | null
  versionNumber: number | null
  triggerId: string | null
  triggerSource: string
  status: ExecutionStatus
  mode: ExecutionMode
  attempt: number
  maxAttempts: number
  startedAt: string | null
  completedAt: string | null
  durationMs: number | null
  errorCode: string | null
  errorMessage: string | null
  retryOf: string | null
  createdAt: string
}

export interface ExecutionStepRecord {
  id: string
  executionId: string
  stepId: string
  stepIndex: number
  stepType: 'trigger' | 'condition' | 'action'
  stepName: string
  actionKey: string | null
  status: StepStatus
  attempt: number
  input: unknown
  output: unknown
  errorCode: string | null
  errorMessage: string | null
  startedAt: string | null
  completedAt: string | null
  durationMs: number | null
  createdAt: string
}

export interface ExecutionDetail {
  execution: ExecutionSummary
  steps: ExecutionStepRecord[]
  input: unknown
  output: unknown
  approvalRequired: boolean
}

export interface AutomationOverviewStats {
  total: number
  active: number
  drafts: number
  paused: number
  executions30d: number
  successful30d: number
  failed30d: number
  successRate: number | null
}

export interface AutomationOverview {
  stats: AutomationOverviewStats
  activeAutomations: AutomationSummary[]
  recentExecutions: ExecutionSummary[]
  capabilities: AutomationCapabilities
}

export interface ExecutionListResponse {
  rows: ExecutionSummary[]
  total: number
  page: number
  pageSize: number
  capabilities: AutomationCapabilities
}

export interface TestDataResponse {
  customers: Array<{ id: string; name: string; status: string }>
  invoices: Array<{ id: string; number: string; status: string; totalMinor: number; daysOverdue: number; customerName: string | null }>
  tasks: Array<{ id: string; title: string; status: string; priority: string; daysOverdue: number }>
}

export interface AutomationRunSample {
  customerId?: string
  invoiceId?: string
  taskId?: string
  values?: Record<string, string | number | boolean>
}

export interface AutomationProviderInfo {
  key: string
  name: string
  category: 'native' | 'email' | 'calendar' | 'communication' | 'spreadsheet' | 'webhook'
  status: 'ready' | 'planned'
  available: boolean
  description: string
  capabilities: string[]
  note?: string
}

export interface AutomationIntegrationsResponse {
  nativeModules: AutomationProviderInfo[]
  externalProviders: AutomationProviderInfo[]
  connections: Array<{
    id: string
    provider: string
    displayName: string
    status: 'available' | 'connected' | 'disabled' | 'error'
    lastConnectedAt: string | null
    updatedAt: string
  }>
  security: { credentialStorage: 'server-side'; secretsExposedToClient: false }
}

export interface AutomationRunResponse {
  execution: ExecutionSummary
  steps?: ExecutionStepRecord[]
  deduplicated?: boolean
}

export interface AutomationTestResultResponse {
  execution: ExecutionSummary
  steps: ExecutionStepRecord[]
  conditionsMet: boolean
  simulated: boolean
}

export interface AutomationTemplatesResponse {
  templates: import('./catalog.js').AutomationTemplateDefinition[]
  capabilities: AutomationCapabilities
}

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
