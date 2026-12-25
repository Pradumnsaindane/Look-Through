import { bigint, boolean, char, integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}

export const users = pgTable('users', {
  id: uuid('id').primaryKey(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull(),
  ...timestamps,
})

export const roles = pgTable('roles', {
  id: uuid('id').defaultRandom().primaryKey(),
  organizationId: uuid('organization_id'),
  name: text('name').notNull(),
  ...timestamps,
})

export const permissions = pgTable('permissions', {
  id: uuid('id').defaultRandom().primaryKey(),
  key: text('key').notNull(),
  description: text('description').notNull().default(''),
  ...timestamps,
})

export const memberships = pgTable('memberships', {
  id: uuid('id').defaultRandom().primaryKey(),
  organizationId: uuid('organization_id').notNull(),
  userId: uuid('user_id').notNull(),
  roleId: uuid('role_id'),
  ...timestamps,
})

export const rolePermissions = pgTable('role_permissions', {
  roleId: uuid('role_id').notNull(),
  permissionId: uuid('permission_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const organizations = pgTable('organizations', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  ...timestamps,
})

export const customers = pgTable('customers', {
  id: uuid('id').defaultRandom().primaryKey(),
  organizationId: uuid('organization_id').notNull(),
  name: text('name').notNull(),
  email: text('email'),
  phone: text('phone'),
  status: text('status').notNull().default('active'),
  ...timestamps,
})

export const deals = pgTable('deals', {
  id: uuid('id').defaultRandom().primaryKey(),
  organizationId: uuid('organization_id').notNull(),
  customerId: uuid('customer_id'),
  leadId: uuid('lead_id'),
  name: text('name').notNull(),
  amountMinor: bigint('amount_minor', { mode: 'number' }).notNull().default(0),
  currency: char('currency', { length: 3 }).notNull().default('USD'),
  stage: text('stage').notNull().default('lead'),
  ...timestamps,
})

export const invoices = pgTable('invoices', {
  id: uuid('id').defaultRandom().primaryKey(),
  organizationId: uuid('organization_id').notNull(),
  customerId: uuid('customer_id'),
  number: text('number').notNull(),
  status: text('status').notNull().default('draft'),
  currency: char('currency', { length: 3 }).notNull().default('USD'),
  totalMinor: bigint('total_minor', { mode: 'number' }).notNull().default(0),
  dueAt: timestamp('due_at', { withTimezone: true }),
  ...timestamps,
})

export const tasks = pgTable('tasks', {
  id: uuid('id').defaultRandom().primaryKey(),
  organizationId: uuid('organization_id').notNull(),
  projectId: uuid('project_id'),
  assigneeId: uuid('assignee_id'),
  title: text('title').notNull(),
  status: text('status').notNull().default('todo'),
  priority: text('priority').notNull().default('medium'),
  dueAt: timestamp('due_at', { withTimezone: true }),
  ...timestamps,
})

export const aiRuns = pgTable('ai_runs', {
  id: uuid('id').defaultRandom().primaryKey(),
  organizationId: uuid('organization_id').notNull(),
  conversationId: uuid('conversation_id'),
  actorId: uuid('actor_id'),
  requestedMode: text('requested_mode'),
  prompt: text('prompt'),
  model: text('model').notNull(),
  input: jsonb('input').notNull().default({}),
  output: jsonb('output'),
  groundedSources: jsonb('grounded_sources'),
  status: text('status').notNull().default('queued'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  completedAt: timestamp('completed_at', { withTimezone: true }),
})

export const aiActions = pgTable('ai_actions', {
  id: uuid('id').defaultRandom().primaryKey(),
  runId: uuid('run_id'),
  organizationId: uuid('organization_id').notNull(),
  actorId: uuid('actor_id'),
  createdBy: uuid('created_by'),
  toolName: text('tool_name'),
  actionType: text('action_type').notNull(),
  permissionLevel: text('permission_level'),
  status: text('status').notNull().default('proposed'),
  input: jsonb('input'),
  payload: jsonb('payload').notNull().default({}),
  output: jsonb('output'),
  approvalRequired: boolean('approval_required'),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  executedAt: timestamp('executed_at', { withTimezone: true }),
  idempotencyKey: text('idempotency_key'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export const activities = pgTable('activities', {
  id: uuid('id').defaultRandom().primaryKey(),
  organizationId: uuid('organization_id').notNull(),
  actorId: uuid('actor_id'),
  entityType: text('entity_type').notNull(),
  entityId: uuid('entity_id'),
  action: text('action').notNull(),
  metadata: jsonb('metadata').notNull().default({}),
  ...timestamps,
})

export const notifications = pgTable('notifications', {
  id: uuid('id').defaultRandom().primaryKey(),
  organizationId: uuid('organization_id').notNull(),
  userId: uuid('user_id').notNull(),
  title: text('title').notNull(),
  body: text('body').notNull().default(''),
  readAt: timestamp('read_at', { withTimezone: true }),
  ...timestamps,
})

export const auditLogs = pgTable('audit_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  organizationId: uuid('organization_id').notNull(),
  actorId: uuid('actor_id'),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: uuid('entity_id'),
  aiRunId: uuid('ai_run_id'),
  aiActionId: uuid('ai_action_id'),
  beforeData: jsonb('before_data'),
  afterData: jsonb('after_data'),
  requestId: text('request_id').notNull(),
  ...timestamps,
})

export const contactSubmissions = pgTable('contact_submissions', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  company: text('company'),
  topic: text('topic').notNull(),
  message: text('message').notNull(),
  source: text('source').notNull().default('landing-contact'),
  ...timestamps,
})

export const automations = pgTable('automations', {
  id: uuid('id').defaultRandom().primaryKey(),
  organizationId: uuid('organization_id').notNull(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  category: text('category').notNull().default('general'),
  status: text('status').notNull().default('draft'),
  currentVersionId: uuid('current_version_id'),
  createdBy: uuid('created_by'),
  updatedBy: uuid('updated_by'),
  lastRunAt: timestamp('last_run_at', { withTimezone: true }),
  ...timestamps,
})

export const automationVersions = pgTable('automation_versions', {
  id: uuid('id').defaultRandom().primaryKey(),
  organizationId: uuid('organization_id').notNull(),
  automationId: uuid('automation_id').notNull(),
  versionNumber: integer('version_number').notNull(),
  status: text('status').notNull().default('draft'),
  definition: jsonb('definition').notNull().default({}),
  createdBy: uuid('created_by'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  publishedAt: timestamp('published_at', { withTimezone: true }),
})

export const automationTriggers = pgTable('automation_triggers', {
  id: uuid('id').defaultRandom().primaryKey(),
  organizationId: uuid('organization_id').notNull(),
  automationId: uuid('automation_id').notNull(),
  versionId: uuid('version_id'),
  type: text('type').notNull(),
  config: jsonb('config').notNull().default({}),
  enabled: boolean('enabled').notNull().default(false),
  lastTriggeredAt: timestamp('last_triggered_at', { withTimezone: true }),
  nextRunAt: timestamp('next_run_at', { withTimezone: true }),
  ...timestamps,
})

export const automationExecutions = pgTable('automation_executions', {
  id: uuid('id').defaultRandom().primaryKey(),
  organizationId: uuid('organization_id').notNull(),
  automationId: uuid('automation_id').notNull(),
  versionId: uuid('version_id'),
  triggerId: uuid('trigger_id'),
  triggerSource: text('trigger_source').notNull().default('manual'),
  triggerEventKey: text('trigger_event_key'),
  status: text('status').notNull().default('pending'),
  mode: text('mode').notNull().default('live'),
  attempt: integer('attempt').notNull().default(1),
  maxAttempts: integer('max_attempts').notNull().default(3),
  input: jsonb('input').notNull().default({}),
  output: jsonb('output'),
  errorCode: text('error_code'),
  errorMessage: text('error_message'),
  retryOf: uuid('retry_of'),
  createdBy: uuid('created_by'),
  scheduledAt: timestamp('scheduled_at', { withTimezone: true }).notNull().defaultNow(),
  startedAt: timestamp('started_at', { withTimezone: true }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  durationMs: integer('duration_ms'),
  ...timestamps,
})

export const automationExecutionSteps = pgTable('automation_execution_steps', {
  id: uuid('id').defaultRandom().primaryKey(),
  organizationId: uuid('organization_id').notNull(),
  executionId: uuid('execution_id').notNull(),
  automationId: uuid('automation_id').notNull(),
  stepId: text('step_id').notNull(),
  stepIndex: integer('step_index').notNull().default(0),
  stepType: text('step_type').notNull(),
  stepName: text('step_name').notNull(),
  actionKey: text('action_key'),
  status: text('status').notNull().default('pending'),
  attempt: integer('attempt').notNull().default(1),
  input: jsonb('input'),
  output: jsonb('output'),
  errorCode: text('error_code'),
  errorMessage: text('error_message'),
  startedAt: timestamp('started_at', { withTimezone: true }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  durationMs: integer('duration_ms'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const automationIntegrations = pgTable('automation_integrations', {
  id: uuid('id').defaultRandom().primaryKey(),
  organizationId: uuid('organization_id').notNull(),
  provider: text('provider').notNull(),
  displayName: text('display_name').notNull(),
  category: text('category').notNull().default('native'),
  status: text('status').notNull().default('available'),
  config: jsonb('config').notNull().default({}),
  credentialRef: text('credential_ref'),
  lastConnectedAt: timestamp('last_connected_at', { withTimezone: true }),
  createdBy: uuid('created_by'),
  ...timestamps,
})

export type ContactSubmissionRow = typeof contactSubmissions.$inferSelect
export type AutomationRow = typeof automations.$inferSelect
export type AutomationVersionRow = typeof automationVersions.$inferSelect
export type AutomationTriggerRow = typeof automationTriggers.$inferSelect
export type AutomationExecutionRow = typeof automationExecutions.$inferSelect
export type AutomationExecutionStepRow = typeof automationExecutionSteps.$inferSelect
export type AutomationIntegrationRow = typeof automationIntegrations.$inferSelect
export type CustomerRow = typeof customers.$inferSelect
export type NewCustomerRow = typeof customers.$inferInsert
export type DealRow = typeof deals.$inferSelect
export type InvoiceRow = typeof invoices.$inferSelect
export type TaskRow = typeof tasks.$inferSelect
