import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

let vite
let catalog
let validation
let engine
let sanitize
let policy

before(async () => {
  vite = await createServer({
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: 'custom',
    logLevel: 'error',
  })
  catalog = await vite.ssrLoadModule('/src/shared/automations/catalog.ts')
  validation = await vite.ssrLoadModule('/src/shared/automations/validation.ts')
  engine = await vite.ssrLoadModule('/src/server/modules/automations/engine.ts')
  sanitize = await vite.ssrLoadModule('/src/server/modules/automations/sanitize.ts')
  policy = await vite.ssrLoadModule('/src/server/modules/authorization/policy.ts')
})

after(async () => {
  if (vite) await vite.close()
})

function baseDefinition(overrides = {}) {
  return {
    version: 1,
    trigger: { type: 'manual', config: {} },
    conditionMatch: 'all',
    conditions: [],
    actions: [
      {
        id: 'act_1',
        actionKey: 'create_task',
        label: 'Create follow up',
        branch: 'always',
        inputs: { title: 'Follow up with {{input.title}}', priority: 'medium', dueInDays: 2 },
        onError: 'stop',
        retry: { maxAttempts: 1 },
      },
    ],
    settings: { maxRetries: 1, timeoutMs: 5000 },
    ...overrides,
  }
}

function baseContext(overrides = {}) {
  return {
    organizationId: '00000000-0000-0000-0000-0000000000aa',
    automationId: '00000000-0000-0000-0000-000000000001',
    automationName: 'Test workflow',
    automationVersionId: '00000000-0000-0000-0000-000000000002',
    executionId: '00000000-0000-0000-0000-000000000003',
    mode: 'test',
    triggerSource: 'test',
    actorId: '00000000-0000-0000-0000-00000000000a',
    permissions: ['automations.execute', 'tasks.create', 'tasks.update', 'customers.update'],
    approval: false,
    data: { 'input.title': 'Acme', 'input.notes': 'Call next week' },
    now: new Date('2026-01-15T09:30:00.000Z'),
    ...overrides,
  }
}

test('all five required templates exist and pass workflow validation', () => {
  const ids = catalog.AUTOMATION_TEMPLATES.map((template) => template.id)
  assert.deepEqual(ids, [
    'new-customer-follow-up',
    'overdue-task-notification',
    'project-status-notification',
    'invoice-follow-up',
    'meeting-action-item-creation',
  ])
  for (const template of catalog.AUTOMATION_TEMPLATES) {
    const result = validation.validateWorkflowDefinition(template.definition)
    assert.equal(result.ok, true, `${template.name} should validate: ${result.ok ? '' : result.errors.join('; ')}`)
    assert.ok(template.definition.actions.length >= 1)
    assert.ok(template.actionSummary.length >= 1)
  }
})

test('validation rejects missing actions, invalid condition fields and action inputs', () => {
  const noActions = validation.validateWorkflowDefinition({ ...baseDefinition(), actions: [] })
  assert.equal(noActions.ok, false)
  assert.match(noActions.errors.join(' '), /at least one action/i)

  const badField = validation.validateWorkflowDefinition({
    ...baseDefinition(),
    conditions: [{ id: 'c1', field: 'task.days_overdue', operator: 'greater_than', value: 0 }],
  })
  assert.equal(badField.ok, false)
  assert.match(badField.errors.join(' '), /not available for Manual triggers/i)

  const branchWithoutCondition = validation.validateWorkflowDefinition({
    ...baseDefinition(),
    conditions: [],
    actions: [{ ...baseDefinition().actions[0], branch: 'when_met' }],
  })
  assert.equal(branchWithoutCondition.ok, false)
  assert.match(branchWithoutCondition.errors.join(' '), /Add a condition/i)

  const missingTitle = validation.validateWorkflowDefinition({
    ...baseDefinition(),
    actions: [{ ...baseDefinition().actions[0], inputs: { title: '   ', priority: 'medium' } }],
  })
  assert.equal(missingTitle.ok, false)
  assert.match(missingTitle.errors.join(' '), /required for Create a task/i)

  const unknownInput = validation.validateWorkflowDefinition({
    ...baseDefinition(),
    actions: [{ ...baseDefinition().actions[0], inputs: { title: 'Call', unknownField: 'x' } }],
  })
  assert.equal(unknownInput.ok, false)
  assert.match(unknownInput.errors.join(' '), /Unknown input/i)

  const tooManyRetries = validation.validateWorkflowDefinition({
    ...baseDefinition(),
    settings: { maxRetries: 0, timeoutMs: 5000 },
    actions: [{ ...baseDefinition().actions[0], retry: { maxAttempts: 2 } }],
  })
  assert.equal(tooManyRetries.ok, false)
  assert.match(tooManyRetries.errors.join(' '), /more retries than the workflow retry setting/i)

  const badSchedule = validation.validateWorkflowDefinition({
    ...baseDefinition(),
    trigger: { type: 'schedule', config: { frequency: 'weekly', time: '09:00' } },
  })
  assert.equal(badSchedule.ok, false)
  assert.match(badSchedule.errors.join(' '), /weekday/i)
})

test('validation enforces condition value rules and normalizes ids/inputs', () => {
  const missingValue = validation.validateWorkflowDefinition({
    ...baseDefinition(),
    conditions: [{ id: 'c1', field: 'input.title', operator: 'equals', value: '' }],
  })
  assert.equal(missingValue.ok, false)
  assert.match(missingValue.errors.join(' '), /needs a value/i)

  const valueForExists = validation.validateWorkflowDefinition({
    ...baseDefinition(),
    conditions: [{ id: 'c1', field: 'input.title', operator: 'exists', value: 'x' }],
  })
  assert.equal(valueForExists.ok, false)
  assert.match(valueForExists.errors.join(' '), /does not take a value/i)

  const badNumeric = validation.validateWorkflowDefinition({
    ...baseDefinition(),
    trigger: { type: 'invoice_overdue', config: {} },
    conditions: [{ id: 'c1', field: 'invoice.days_overdue', operator: 'greater_than', value: 'soon' }],
  })
  assert.equal(badNumeric.ok, false)
  assert.match(badNumeric.errors.join(' '), /requires a number/i)

  const normalized = validation.normalizeDefinitionIds({
    ...baseDefinition(),
    actions: [{ ...baseDefinition().actions[0], id: undefined, inputs: { title: '  Call  ' } }],
  })
  const result = validation.validateWorkflowDefinition(normalized)
  assert.equal(result.ok, true)
  assert.equal(result.definition.actions[0].id, 'act_1')
  assert.equal(result.definition.actions[0].inputs.title, 'Call')
})

test('template rendering and conditional evaluation handle all supported operators', () => {
  assert.equal(
    engine.renderTemplate('Hi {{ customer.name }} at {{missing.value}}', { 'customer.name': 'Asha' }),
    'Hi Asha at '
  )
  const actionDef = catalog.getActionDefinition('create_task')
  const rendered = engine.renderActionInputs(
    {
      id: 'a1',
      actionKey: 'create_task',
      branch: 'always',
      inputs: { title: 'Call {{customer.name}}', priority: 'high', dueInDays: '{{invoice.days_overdue}}' },
      onError: 'stop',
      retry: { maxAttempts: 1 },
    },
    actionDef,
    { 'customer.name': 'Acme', 'invoice.days_overdue': '4' }
  )
  assert.deepEqual(rendered, { title: 'Call Acme', priority: 'high', dueInDays: 4 })

  const data = { text: 'Welcome Call', num: 4, blank: '', zero: 0 }
  assert.equal(engine.evaluateCondition({ id: '1', field: 'text', operator: 'equals', value: 'welcome call' }, data), true)
  assert.equal(engine.evaluateCondition({ id: '1', field: 'num', operator: 'equals', value: 4 }, data), true)
  assert.equal(engine.evaluateCondition({ id: '1', field: 'num', operator: 'not_equals', value: 5 }, data), true)
  assert.equal(engine.evaluateCondition({ id: '1', field: 'text', operator: 'contains', value: 'call' }, data), true)
  assert.equal(engine.evaluateCondition({ id: '1', field: 'num', operator: 'greater_than', value: 3 }, data), true)
  assert.equal(engine.evaluateCondition({ id: '1', field: 'num', operator: 'less_than', value: 3 }, data), false)
  assert.equal(engine.evaluateCondition({ id: '1', field: 'text', operator: 'exists' }, data), true)
  assert.equal(engine.evaluateCondition({ id: '1', field: 'blank', operator: 'not_exists' }, data), true)
  assert.equal(engine.evaluateCondition({ id: '1', field: 'zero', operator: 'exists' }, data), true)

  const all = engine.evaluateConditions(
    { ...baseDefinition(), conditionMatch: 'all', conditions: [
      { id: 'c1', field: 'text', operator: 'contains', value: 'call' },
      { id: 'c2', field: 'num', operator: 'greater_than', value: 10 },
    ] },
    data
  )
  assert.equal(all.met, false)
  const any = engine.evaluateConditions(
    { ...baseDefinition(), conditionMatch: 'any', conditions: [
      { id: 'c1', field: 'text', operator: 'contains', value: 'call' },
      { id: 'c2', field: 'num', operator: 'greater_than', value: 10 },
    ] },
    data
  )
  assert.equal(any.met, true)
  assert.equal(any.evaluations.length, 2)
})

test('branching runs matching actions, skips the other branch and records every step', async () => {
  const calls = []
  const definition = baseDefinition({
    conditions: [{ id: 'c1', field: 'input.title', operator: 'equals', value: 'VIP' }],
    actions: [
      {
        id: 'act_vip',
        actionKey: 'create_task',
        label: 'VIP follow-up',
        branch: 'when_met',
        inputs: { title: 'VIP follow up for {{input.title}}', priority: 'high', dueInDays: 1 },
        onError: 'stop',
        retry: { maxAttempts: 1 },
      },
      {
        id: 'act_other',
        actionKey: 'create_task',
        label: 'Standard follow-up',
        branch: 'when_unmet',
        inputs: { title: 'Standard follow up', priority: 'medium', dueInDays: 3 },
        onError: 'stop',
        retry: { maxAttempts: 1 },
      },
      {
        id: 'act_log',
        actionKey: 'log_activity',
        label: 'Log outcome',
        branch: 'always',
        inputs: { note: 'Handled {{input.title}}' },
        onError: 'continue',
        retry: { maxAttempts: 1 },
      },
    ],
  })

  const result = await engine.runDefinition({
    definition,
    context: baseContext({ data: { 'input.title': 'vip' } }),
    executeAction: async (request) => {
      calls.push({ actionKey: request.action.actionKey, inputs: request.inputs })
      return { ok: true }
    },
  })

  assert.equal(result.status, 'successful')
  assert.equal(result.conditionsMet, true)
  assert.equal(result.steps.length, 4)
  assert.deepEqual(result.steps.map((step) => step.stepType), ['condition', 'action', 'action', 'action'])
  assert.deepEqual(result.steps.map((step) => step.status), ['successful', 'successful', 'skipped', 'successful'])
  assert.deepEqual(calls.map((call) => call.actionKey), ['create_task', 'log_activity'])
  assert.equal(calls[0].inputs.title, 'VIP follow up for vip')
  assert.equal(result.output.conditionsMet, true)
  assert.equal(result.output.actionsExecuted, 2)
  assert.equal(result.output.actionsSkipped, 1)
  assert.equal(result.output.actionsFailed, 0)
})

test('non-matching conditions take the when_unmet branch', async () => {
  const calls = []
  const definition = baseDefinition({
    conditions: [{ id: 'c1', field: 'customer.status', operator: 'equals', value: 'active' }],
    actions: [
      {
        id: 'act_a',
        actionKey: 'create_task',
        branch: 'when_met',
        inputs: { title: 'Active task' },
        onError: 'stop',
        retry: { maxAttempts: 1 },
      },
      {
        id: 'act_b',
        actionKey: 'create_task',
        branch: 'when_unmet',
        inputs: { title: 'Prospect task' },
        onError: 'stop',
        retry: { maxAttempts: 1 },
      },
    ],
  })
  const result = await engine.runDefinition({
    definition,
    context: baseContext({ data: { 'customer.status': 'prospect' } }),
    executeAction: async (request) => {
      calls.push(request.action.id)
      return { ok: true }
    },
  })
  assert.equal(result.status, 'successful')
  assert.equal(result.conditionsMet, false)
  assert.deepEqual(calls, ['act_b'])
  assert.equal(result.steps[1].status, 'skipped')
  assert.equal(result.steps[2].status, 'successful')
})

test('action authorization enforces permissions and explicit live approval', async () => {
  const privileged = {
    ...baseDefinition().actions[0],
    id: 'act_update',
    actionKey: 'update_task_status',
    inputs: { taskId: '10000000-0000-0000-0000-000000000001', status: 'done' },
  }
  const definition = baseDefinition({ actions: [privileged] })
  let executed = 0
  const executor = async () => {
    executed += 1
    return { ok: true }
  }

  const denied = await engine.runDefinition({
    definition,
    context: baseContext({ permissions: ['automations.execute'], mode: 'live', approval: true }),
    executeAction: executor,
  })
  assert.equal(denied.status, 'failed')
  assert.equal(denied.errorCode, 'PERMISSION_DENIED')
  assert.equal(executed, 0)

  const needsApproval = await engine.runDefinition({
    definition,
    context: baseContext({ mode: 'live', approval: false }),
    executeAction: executor,
  })
  assert.equal(needsApproval.status, 'failed')
  assert.equal(needsApproval.errorCode, 'APPROVAL_REQUIRED')
  assert.equal(needsApproval.steps[1].status, 'failed')
  assert.equal(executed, 0)

  const approved = await engine.runDefinition({
    definition,
    context: baseContext({ mode: 'live', approval: true }),
    executeAction: executor,
  })
  assert.equal(approved.status, 'successful')
  assert.equal(executed, 1)

  // Test mode simulates privileged actions with permissions and without approval.
  const simulated = await engine.runDefinition({
    definition,
    context: baseContext({ mode: 'test', approval: false }),
    executeAction: executor,
  })
  assert.equal(simulated.status, 'successful')
  assert.equal(executed, 2)
})

test('action retry policy retries retryable failures and reports final attempt', async () => {
  const definition = baseDefinition({
    settings: { maxRetries: 2, timeoutMs: 5000 },
    actions: [
      {
        ...baseDefinition().actions[0],
        retry: { maxAttempts: 3 },
      },
    ],
  })
  let calls = 0
  const flaky = await engine.runDefinition({
    definition,
    context: baseContext(),
    executeAction: async () => {
      calls += 1
      if (calls < 3) throw new engine.AutomationActionError('TEMPORARY', 'Try again', true)
      return { taskId: 'created' }
    },
  })
  assert.equal(flaky.status, 'successful')
  assert.equal(calls, 3)
  assert.equal(flaky.steps[1].attempt, 3)
  assert.equal(flaky.steps[1].status, 'successful')

  let nonRetryableCalls = 0
  const nonRetryable = await engine.runDefinition({
    definition,
    context: baseContext(),
    executeAction: async () => {
      nonRetryableCalls += 1
      throw new engine.AutomationActionError('PERMISSION_DENIED', 'Nope', false)
    },
  })
  assert.equal(nonRetryable.status, 'failed')
  assert.equal(nonRetryableCalls, 1)
  assert.equal(nonRetryable.steps[1].attempt, 1)
  assert.equal(nonRetryable.errorCode, 'PERMISSION_DENIED')

  let exhaustedCalls = 0
  const exhausted = await engine.runDefinition({
    definition,
    context: baseContext(),
    executeAction: async () => {
      exhaustedCalls += 1
      throw new Error('network down')
    },
  })
  assert.equal(exhausted.status, 'failed')
  assert.equal(exhaustedCalls, 3)
  assert.equal(exhausted.steps[1].attempt, 3)
  assert.equal(exhausted.errorCode, 'ACTION_FAILED')
})

test('onError stop halts remaining actions while continue proceeds and keeps failed status', async () => {
  const definition = baseDefinition({
    actions: [
      {
        ...baseDefinition().actions[0],
        id: 'act_fail',
        onError: 'stop',
      },
      {
        ...baseDefinition().actions[0],
        id: 'act_after',
        actionKey: 'log_activity',
        inputs: { note: 'after' },
      },
    ],
  })
  const stopped = await engine.runDefinition({
    definition,
    context: baseContext(),
    executeAction: async () => {
      throw new engine.AutomationActionError('BOOM', 'Failed step', false)
    },
  })
  assert.equal(stopped.status, 'failed')
  assert.equal(stopped.steps.length, 2)
  assert.equal(stopped.steps[1].status, 'failed')

  const continueDef = {
    ...definition,
    actions: [{ ...definition.actions[0], onError: 'continue' }, definition.actions[1]],
  }
  let afterRan = false
  const continued = await engine.runDefinition({
    definition: continueDef,
    context: baseContext(),
    executeAction: async (request) => {
      if (request.action.id === 'act_fail') {
        throw new engine.AutomationActionError('BOOM', 'Failed step', false)
      }
      afterRan = true
      return { ok: true }
    },
  })
  assert.equal(continued.status, 'failed')
  assert.equal(afterRan, true)
  assert.equal(continued.steps[1].status, 'failed')
  assert.equal(continued.steps[2].status, 'successful')
})

test('step timeout fails safely and is recorded as STEP_TIMEOUT', async () => {
  const definition = baseDefinition({
    settings: { maxRetries: 0, timeoutMs: 500 },
    actions: [{ ...baseDefinition().actions[0], retry: { maxAttempts: 1 } }],
  })
  const result = await engine.runDefinition({
    definition,
    context: baseContext(),
    executeAction: async () => new Promise(() => {}),
  })
  assert.equal(result.status, 'failed')
  assert.equal(result.errorCode, 'STEP_TIMEOUT')
  assert.equal(result.steps[1].status, 'failed')
  assert.ok(result.steps[1].durationMs >= 450)
})

test('computeNextRun calculates UTC schedules deterministically', () => {
  const from = new Date('2026-01-15T09:30:15.000Z')
  assert.equal(engine.computeNextRun({ frequency: 'hourly' }, from).toISOString(), '2026-01-15T10:00:00.000Z')
  assert.equal(engine.computeNextRun({ frequency: 'daily', time: '09:00' }, from).toISOString(), '2026-01-16T09:00:00.000Z')
  assert.equal(engine.computeNextRun({ frequency: 'daily', time: '10:15' }, from).toISOString(), '2026-01-15T10:15:00.000Z')
  // 2026-01-15 is a Thursday (weekday 4); next Monday (weekday 1) is 2026-01-19.
  assert.equal(
    engine.computeNextRun({ frequency: 'weekly', time: '08:00', weekday: 1 }, from).toISOString(),
    '2026-01-19T08:00:00.000Z'
  )
})

test('action catalog marks privileged actions as approval-required and destructive actions never default to live', () => {
  const privileged = catalog.ACTION_DEFINITIONS.filter((action) => action.risk === 'privileged')
  assert.deepEqual(privileged.map((action) => action.key).sort(), ['update_customer_status', 'update_task_status'])
  for (const action of privileged) {
    assert.equal(action.requiresApproval, true)
    assert.ok(action.requiredPermission.length > 0)
  }
  for (const action of catalog.ACTION_DEFINITIONS) {
    assert.ok(action.requiredPermission.length > 0)
    assert.equal(action.destructive, false)
  }
})

test('history sanitization redacts secrets, bounds payloads and cleans error messages', () => {
  const sanitized = sanitize.sanitizeForHistory({
    customer: 'Acme',
    accessToken: 'super-secret',
    nested: {
      password: 'hunter2',
      api_key: 'key',
      authorization: 'Bearer abc',
      list: ['ok', 'x'.repeat(600)],
    },
    long: 'y'.repeat(700),
  })
  assert.equal(sanitized.customer, 'Acme')
  assert.equal(sanitized.accessToken, '[redacted]')
  assert.equal(sanitized.nested.password, '[redacted]')
  assert.equal(sanitized.nested.api_key, '[redacted]')
  assert.equal(sanitized.nested.authorization, '[redacted]')
  assert.ok(sanitized.long.length <= 501)
  assert.ok(sanitized.nested.list[1].length <= 501)

  const message = sanitize.safeErrorMessage(
    'Failed connecting to postgresql://user:pass@db.example.com/prod with Bearer abcdefghijklmnopqrstuvwxyz123456'
  )
  assert.equal(/postgres(?:ql)?:\/\//i.test(message), false)
  assert.equal(/Bearer abc/i.test(message), false)

  const bounded = sanitize.safeErrorMessage('x'.repeat(500))
  assert.ok(bounded.length <= 281)
})

test('RBAC policy seeds automation permissions for the expected roles', () => {
  const automationPermissions = [
    'automations.read',
    'automations.create',
    'automations.update',
    'automations.activate',
    'automations.execute',
    'automations.delete',
  ]
  for (const permission of automationPermissions) {
    assert.ok(policy.permissions.includes(permission))
  }
  for (const role of ['Owner', 'Admin']) {
    for (const permission of automationPermissions) {
      assert.equal(policy.hasPermission([role], permission), true, `${role} should have ${permission}`)
    }
  }
  for (const permission of automationPermissions.slice(0, 5)) {
    assert.equal(policy.hasPermission(['Manager'], permission), true, `Manager should have ${permission}`)
  }
  assert.equal(policy.hasPermission(['Manager'], 'automations.delete'), false)
  for (const permission of ['automations.read', 'automations.create', 'automations.update', 'automations.execute']) {
    assert.equal(policy.hasPermission(['Employee'], permission), true)
  }
  assert.equal(policy.hasPermission(['Employee'], 'automations.activate'), false)
  assert.equal(policy.hasPermission(['Employee'], 'automations.delete'), false)
  assert.equal(policy.hasPermission(['Viewer'], 'automations.read'), true)
  assert.equal(policy.hasPermission(['Viewer'], 'automations.create'), false)
  assert.equal(policy.hasPermission(['Viewer'], 'automations.execute'), false)
  assert.equal(policy.hasPermission(['UnknownRole'], 'automations.read'), false)
})
