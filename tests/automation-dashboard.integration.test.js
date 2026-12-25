import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const TEST_DATABASE_URL = process.env.AUTOMATION_TEST_DATABASE_URL
const skipReason = TEST_DATABASE_URL
  ? false
  : 'Set AUTOMATION_TEST_DATABASE_URL to an isolated localhost PostgreSQL test database to run real database integration tests.'

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]'])

function assertLocalDatabaseUrl(url) {
  const parsed = new URL(url)
  if (!LOCAL_HOSTS.has(parsed.hostname)) {
    throw new Error(`Refusing to run automation integration tests against non-local database host "${parsed.hostname}".`)
  }
  return parsed
}

function createRes() {
  return {
    statusCode: 0,
    body: null,
    headers: {},
    status(code) {
      this.statusCode = code
      return this
    },
    json(body) {
      this.body = body
      return this
    },
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value
    },
  }
}

function manualDefinition(actions, settings = { maxRetries: 1, timeoutMs: 5000 }) {
  return {
    version: 1,
    trigger: { type: 'manual', config: {} },
    conditionMatch: 'all',
    conditions: [],
    actions: actions.map((action, index) => ({
      id: action.id ?? `act_${index + 1}`,
      label: action.label,
      actionKey: action.actionKey,
      branch: action.branch ?? 'always',
      inputs: action.inputs,
      onError: action.onError ?? 'stop',
      retry: action.retry ?? { maxAttempts: 1 },
    })),
    settings,
  }
}

function taskOverdueDefinition(action) {
  return {
    version: 1,
    trigger: { type: 'task_overdue', config: {} },
    conditionMatch: 'all',
    conditions: [],
    actions: [action],
    settings: { maxRetries: 1, timeoutMs: 5000 },
  }
}

test('real PostgreSQL automation dashboard integration', { skip: skipReason, timeout: 60_000 }, async (t) => {
  assertLocalDatabaseUrl(TEST_DATABASE_URL)
  const { default: pg } = await import('pg')
  const { createServer } = await import('vite')

  const client = new pg.Client({
    connectionString: TEST_DATABASE_URL,
    ssl: false,
  })
  await client.connect()

  const previousEnv = {
    DATABASE_URL: process.env.DATABASE_URL,
    NEON_AUTH_BASE_URL: process.env.NEON_AUTH_BASE_URL,
    VITE_NEON_AUTH_URL: process.env.VITE_NEON_AUTH_URL,
  }
  const originalFetch = globalThis.fetch
  let vite = null
  let drizzleModule = null
  let ids = null

  try {
    // Verify the target database already has the prerequisite schema before running
    // the idempotent automation migration.
    const prerequisite = await client.query(`
      select
        to_regclass('public.permissions') as permissions,
        to_regclass('public.roles') as roles,
        to_regclass('public.customers') as customers
    `)
    if (!prerequisite.rows[0]?.permissions || !prerequisite.rows[0]?.roles || !prerequisite.rows[0]?.customers) {
      throw new Error('The integration test database must be migrated with migrations 0001-0007 before running this suite.')
    }
    const migration0008 = readFileSync(fileURLToPath(new URL('../migrations/0008_automation_dashboard.sql', import.meta.url)), 'utf8')
    await client.query(migration0008)

    const globalRoles = await client.query(
      "select name, id from roles where organization_id is null and name = any($1::text[])",
      [['Owner', 'Admin', 'Manager', 'Employee', 'Viewer']]
    )
    const roleIdByName = new Map(globalRoles.rows.map((row) => [row.name, row.id]))
    for (const role of ['Owner', 'Manager', 'Employee', 'Viewer']) {
      if (!roleIdByName.has(role)) throw new Error(`Missing seeded global role ${role}.`)
    }

    ids = {
      orgA: randomUUID(),
      orgB: randomUUID(),
      userOwnerA: randomUUID(),
      userManagerA: randomUUID(),
      userEmployeeA: randomUUID(),
      userViewerA: randomUUID(),
      userLimitedA: randomUUID(),
      userOwnerB: randomUUID(),
      customerA: randomUUID(),
      customerB: randomUUID(),
      invoiceA: randomUUID(),
      taskOverdue: randomUUID(),
      taskPrivileged: randomUUID(),
      taskB: randomUUID(),
    }
    const tag = randomUUID().slice(0, 8)
    const now = new Date()
    const twoDaysAgo = new Date(now.getTime() - 2 * 86_400_000)
    const fiveDaysAgo = new Date(now.getTime() - 5 * 86_400_000)
    const twoDaysAhead = new Date(now.getTime() + 2 * 86_400_000)

    await client.query(
      'insert into organizations (id, name) values ($1, $2), ($3, $4)',
      [ids.orgA, `Integration Org A ${tag}`, ids.orgB, `Integration Org B ${tag}`]
    )
    await client.query(
      `insert into users (id, email, display_name)
       values
         ($1, $2, 'Owner A'),
         ($3, $4, 'Manager A'),
         ($5, $6, 'Employee A'),
         ($7, $8, 'Viewer A'),
         ($9, $10, 'Limited A'),
         ($11, $12, 'Owner B')`,
      [
        ids.userOwnerA, `owner-a-${tag}@integration.lookthrough.test`,
        ids.userManagerA, `manager-a-${tag}@integration.lookthrough.test`,
        ids.userEmployeeA, `employee-a-${tag}@integration.lookthrough.test`,
        ids.userViewerA, `viewer-a-${tag}@integration.lookthrough.test`,
        ids.userLimitedA, `limited-a-${tag}@integration.lookthrough.test`,
        ids.userOwnerB, `owner-b-${tag}@integration.lookthrough.test`,
      ]
    )
    const customRole = await client.query(
      "insert into roles (organization_id, name) values ($1, 'Limited') returning id",
      [ids.orgA]
    )
    ids.roleLimited = customRole.rows[0].id
    await client.query(
      `insert into role_permissions (role_id, permission_id)
       select $1, id from permissions where key = any($2::text[])`,
      [
        ids.roleLimited,
        [
          'automations.read',
          'automations.create',
          'automations.update',
          'automations.activate',
          'automations.execute',
          'tasks.read',
        ],
      ]
    )
    await client.query(
      `insert into memberships (organization_id, user_id, role_id)
       values
         ($1, $2, $3),
         ($1, $4, $5),
         ($1, $6, $7),
         ($1, $8, $9),
         ($1, $10, $11),
         ($12, $13, $14)`,
      [
        ids.orgA, ids.userOwnerA, roleIdByName.get('Owner'),
        ids.userManagerA, roleIdByName.get('Manager'),
        ids.userEmployeeA, roleIdByName.get('Employee'),
        ids.userViewerA, roleIdByName.get('Viewer'),
        ids.userLimitedA, ids.roleLimited,
        ids.orgB, ids.userOwnerB, roleIdByName.get('Owner'),
      ]
    )
    await client.query(
      `insert into customers (id, organization_id, name, email, status)
       values
         ($1, $2, 'Acme Integration', 'acme@integration.test', 'active'),
         ($3, $4, 'Cross Org Customer', 'cross@integration.test', 'active')`,
      [ids.customerA, ids.orgA, ids.customerB, ids.orgB]
    )
    await client.query(
      `insert into invoices (id, organization_id, customer_id, number, status, total_minor, due_at)
       values ($1, $2, $3, 'INV-OVERDUE-1', 'overdue', 125000, $4)`,
      [ids.invoiceA, ids.orgA, ids.customerA, fiveDaysAgo]
    )
    await client.query(
      `insert into tasks (id, organization_id, assignee_id, title, status, priority, due_at)
       values
         ($1, $2, $3, 'Overdue integration task', 'todo', 'high', $4),
         ($5, $2, $3, 'Privileged status task', 'todo', 'medium', $6),
         ($7, $8, $9, 'Cross org task', 'todo', 'low', $6)`,
      [
        ids.taskOverdue, ids.orgA, ids.userOwnerA, twoDaysAgo,
        ids.taskPrivileged, twoDaysAhead,
        ids.taskB, ids.orgB, ids.userOwnerB,
      ]
    )

    process.env.DATABASE_URL = TEST_DATABASE_URL
    process.env.NEON_AUTH_BASE_URL = 'https://auth.integration.lookthrough.test/neondb/auth'
    process.env.VITE_NEON_AUTH_URL = process.env.NEON_AUTH_BASE_URL

    vite = await createServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'custom',
      logLevel: 'error',
    })
    drizzleModule = await vite.ssrLoadModule('/src/server/persistence/drizzle.ts')
    assert.equal(drizzleModule.getDatabaseUrl(), TEST_DATABASE_URL, 'integration DATABASE_URL must not be overridden by Vite env loading')
    const automationsHandler = (await vite.ssrLoadModule('/api/automations.ts')).default
    const executionsHandler = (await vite.ssrLoadModule('/api/automation-executions.ts')).default
    const triggersHandler = (await vite.ssrLoadModule('/api/automation-triggers.ts')).default
    const templatesHandler = (req, res) =>
      automationsHandler({ ...req, query: { ...(req.query ?? {}), view: 'templates' } }, res)
    const integrationsHandler = (req, res) =>
      automationsHandler({ ...req, query: { ...(req.query ?? {}), view: 'integrations' } }, res)
    const customersHandler = (await vite.ssrLoadModule('/api/customers.ts')).default
    const triggersModule = await vite.ssrLoadModule('/src/server/modules/automations/triggers.ts')

    const sessions = new Map([
      ['token-owner-a', { userId: ids.userOwnerA, organizationId: ids.orgA }],
      ['token-manager-a', { userId: ids.userManagerA, organizationId: ids.orgA }],
      ['token-employee-a', { userId: ids.userEmployeeA, organizationId: ids.orgA }],
      ['token-viewer-a', { userId: ids.userViewerA, organizationId: ids.orgA }],
      ['token-limited-a', { userId: ids.userLimitedA, organizationId: ids.orgA }],
      ['token-owner-b', { userId: ids.userOwnerB, organizationId: ids.orgB }],
    ])
    globalThis.fetch = async (url, init = {}) => {
      if (!String(url).includes('/get-session')) throw new Error(`Unexpected fetch during integration test: ${url}`)
      const cookieHeader = String(init.headers?.cookie ?? '')
      const token = /better-auth\.session_token=([^;]+)/.exec(cookieHeader)?.[1]
      const session = token ? sessions.get(token) : null
      if (!session) return new Response('{}', { status: 401 })
      return new Response(
        JSON.stringify({
          user: { id: session.userId, email: `${session.userId}@integration.lookthrough.test` },
          session: {
            userId: session.userId,
            activeOrganizationId: session.organizationId,
            expiresAt: new Date(Date.now() + 600_000).toISOString(),
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    }

    const call = async (handler, method, { token, query = {}, body } = {}) => {
      const res = createRes()
      await handler(
        {
          method,
          query,
          body,
          headers: token ? { cookie: `better-auth.session_token=${token}` } : {},
        },
        res
      )
      return { status: res.statusCode, body: res.body }
    }

    const countRows = async (table, where, params) => {
      const result = await client.query(`select count(*)::int as count from ${table} where ${where}`, params)
      return result.rows[0].count
    }

    const state = {}

    await t.test('real database RBAC enforces read/create/update/activate/execute/delete per role', async () => {
      const unauthenticated = await call(automationsHandler, 'GET')
      assert.equal(unauthenticated.status, 401)
      assert.equal(unauthenticated.body.error.code, 'UNAUTHENTICATED')

      const viewerList = await call(automationsHandler, 'GET', { token: 'token-viewer-a' })
      assert.equal(viewerList.status, 200)
      assert.equal(viewerList.body.data.rows.length, 0)
      assert.equal(viewerList.body.data.capabilities.read, true)
      assert.equal(viewerList.body.data.capabilities.create, false)

      assert.equal((await call(automationsHandler, 'POST', { token: 'token-viewer-a', body: { name: 'Blocked' } })).status, 403)
      assert.equal((await call(automationsHandler, 'PATCH', { token: 'token-viewer-a', body: { id: randomUUID(), name: 'Blocked' } })).status, 403)
      assert.equal((await call(automationsHandler, 'DELETE', { token: 'token-viewer-a', query: { id: randomUUID() } })).status, 403)
      assert.equal((await call(automationsHandler, 'POST', { token: 'token-viewer-a', body: { action: 'activate', id: randomUUID() } })).status, 403)
      assert.equal(
        (await call(executionsHandler, 'POST', { token: 'token-viewer-a', body: { action: 'test', automationId: randomUUID() } })).status,
        403
      )
      assert.equal((await call(triggersHandler, 'POST', { token: 'token-viewer-a' })).status, 403)

      const employeeDefinition = manualDefinition([
        { id: 'act_log', label: 'Log employee workflow', actionKey: 'log_activity', inputs: { note: 'Employee created {{input.title}}' } },
      ])
      const employeeCreate = await call(automationsHandler, 'POST', {
        token: 'token-employee-a',
        body: { name: 'Employee workflow', category: 'general', description: 'Created by Employee', definition: employeeDefinition },
      })
      assert.equal(employeeCreate.status, 201)
      const employeeAutomationId = employeeCreate.body.data.automation.id
      assert.equal(employeeCreate.body.data.automation.status, 'draft')

      const employeeUpdate = await call(automationsHandler, 'PATCH', {
        token: 'token-employee-a',
        body: { id: employeeAutomationId, name: 'Employee workflow updated' },
      })
      assert.equal(employeeUpdate.status, 200)
      assert.equal(employeeUpdate.body.data.automation.name, 'Employee workflow updated')

      const employeeTest = await call(executionsHandler, 'POST', {
        token: 'token-employee-a',
        body: { action: 'test', automationId: employeeAutomationId, sample: { values: { 'input.title': 'hello' } } },
      })
      assert.equal(employeeTest.status, 200)
      assert.equal(employeeTest.body.data.simulated, true)
      assert.equal(employeeTest.body.data.execution.status, 'successful')

      const employeeActivate = await call(automationsHandler, 'POST', {
        token: 'token-employee-a',
        body: { action: 'activate', id: employeeAutomationId },
      })
      assert.equal(employeeActivate.status, 403)
      assert.equal(employeeActivate.body.error.code, 'FORBIDDEN')

      const employeeDelete = await call(automationsHandler, 'DELETE', {
        token: 'token-employee-a',
        query: { id: employeeAutomationId },
      })
      assert.equal(employeeDelete.status, 403)

      const managerActivate = await call(automationsHandler, 'POST', {
        token: 'token-manager-a',
        body: { action: 'activate', id: employeeAutomationId },
      })
      assert.equal(managerActivate.status, 200)
      assert.equal(managerActivate.body.data.automation.status, 'active')

      const managerDelete = await call(automationsHandler, 'DELETE', {
        token: 'token-manager-a',
        query: { id: employeeAutomationId },
      })
      assert.equal(managerDelete.status, 403)

      const ownerDelete = await call(automationsHandler, 'DELETE', {
        token: 'token-owner-a',
        query: { id: employeeAutomationId },
      })
      assert.equal(ownerDelete.status, 200)
      assert.equal(ownerDelete.body.data.id, employeeAutomationId)
      assert.equal((await call(automationsHandler, 'GET', { token: 'token-owner-a', query: { id: employeeAutomationId } })).status, 404)
      state.employeeAutomationId = employeeAutomationId
    })

    await t.test('live API: template creation, draft versioning, activation, pausing and test data', async () => {
      const templates = await call(templatesHandler, 'GET', { token: 'token-owner-a' })
      assert.equal(templates.status, 200)
      assert.equal(templates.body.data.templates.length, 5)
      const integrations = await call(integrationsHandler, 'GET', { token: 'token-owner-a' })
      assert.equal(integrations.status, 200)
      assert.equal(integrations.body.data.externalProviders.every((provider) => provider.available === false), true)

      const created = await call(automationsHandler, 'POST', {
        token: 'token-owner-a',
        body: { templateId: 'new-customer-follow-up' },
      })
      assert.equal(created.status, 201)
      const detail = created.body.data
      const onboardingId = detail.automation.id
      state.onboardingId = onboardingId
      assert.equal(detail.automation.name, 'New customer follow-up')
      assert.equal(detail.automation.category, 'customer-follow-up')
      assert.equal(detail.automation.status, 'draft')
      assert.equal(detail.draftVersion.versionNumber, 1)
      assert.equal(detail.triggers[0].enabled, false)

      const testData = await call(automationsHandler, 'GET', {
        token: 'token-owner-a',
        query: { view: 'test-data' },
      })
      assert.equal(testData.status, 200)
      assert.ok(testData.body.data.customers.some((customer) => customer.id === ids.customerA))
      assert.ok(testData.body.data.invoices.some((invoice) => invoice.id === ids.invoiceA))
      assert.ok(testData.body.data.tasks.some((task) => task.id === ids.taskOverdue))

      const definitionV1 = structuredClone(detail.draftVersion.definition)
      definitionV1.actions[0].inputs.title = 'Welcome aboard {{customer.name}}'
      const savedV1 = await call(automationsHandler, 'PATCH', {
        token: 'token-owner-a',
        body: { id: onboardingId, name: 'Customer onboarding (edited)', definition: definitionV1 },
      })
      assert.equal(savedV1.status, 200)
      assert.equal(savedV1.body.data.automation.name, 'Customer onboarding (edited)')
      assert.equal(savedV1.body.data.draftVersion.versionNumber, 1)
      assert.equal(savedV1.body.data.publishedVersion, null)

      const activatedV1 = await call(automationsHandler, 'POST', {
        token: 'token-owner-a',
        body: { action: 'activate', id: onboardingId },
      })
      assert.equal(activatedV1.status, 200)
      assert.equal(activatedV1.body.data.automation.status, 'active')
      assert.equal(activatedV1.body.data.publishedVersion.versionNumber, 1)
      assert.equal(activatedV1.body.data.triggers[0].enabled, true)
      assert.equal(
        await countRows('automation_versions', 'organization_id = $1 and automation_id = $2 and status = $3', [ids.orgA, onboardingId, 'published']),
        1
      )

      const paused = await call(automationsHandler, 'POST', {
        token: 'token-owner-a',
        body: { action: 'deactivate', id: onboardingId },
      })
      assert.equal(paused.status, 200)
      assert.equal(paused.body.data.automation.status, 'paused')
      assert.equal(paused.body.data.triggers[0].enabled, false)

      const definitionV2 = structuredClone(definitionV1)
      definitionV2.actions[0].inputs.title = 'Welcome v2 {{customer.name}}'
      const savedV2 = await call(automationsHandler, 'PATCH', {
        token: 'token-owner-a',
        body: { id: onboardingId, definition: definitionV2 },
      })
      assert.equal(savedV2.status, 200)
      assert.equal(savedV2.body.data.draftVersion.versionNumber, 2)
      assert.equal(savedV2.body.data.publishedVersion.versionNumber, 1)
      assert.equal(savedV2.body.data.versions.length, 2)

      const activatedV2 = await call(automationsHandler, 'POST', {
        token: 'token-owner-a',
        body: { action: 'activate', id: onboardingId },
      })
      assert.equal(activatedV2.status, 200)
      assert.equal(activatedV2.body.data.automation.status, 'active')
      assert.equal(activatedV2.body.data.publishedVersion.versionNumber, 2)
      assert.equal(activatedV2.body.data.versions.length, 2)
      assert.equal(activatedV2.body.data.versions.filter((version) => version.status === 'published').length, 1)
      assert.equal(activatedV2.body.data.versions.filter((version) => version.status === 'archived').length, 1)
      assert.equal(activatedV2.body.data.triggers[0].enabled, true)
      assert.equal(activatedV2.body.data.triggers[0].versionId, activatedV2.body.data.publishedVersion.id)
    })

    await t.test('safe test mode simulates privileged actions with zero business writes and redacted history', async () => {
      const definition = manualDefinition([
        {
          id: 'act_update_task',
          label: 'Mark privileged task done',
          actionKey: 'update_task_status',
          inputs: { taskId: ids.taskPrivileged, status: 'done' },
        },
      ])
      const created = await call(automationsHandler, 'POST', {
        token: 'token-owner-a',
        body: { name: 'Privileged task completion', category: 'task-management', definition },
      })
      assert.equal(created.status, 201)
      const automationId = created.body.data.automation.id
      state.privilegedAutomationId = automationId
      const activated = await call(automationsHandler, 'POST', {
        token: 'token-owner-a',
        body: { action: 'activate', id: automationId },
      })
      assert.equal(activated.status, 200)

      const tasksBefore = await countRows('tasks', 'organization_id = $1', [ids.orgA])
      const testRun = await call(executionsHandler, 'POST', {
        token: 'token-owner-a',
        body: {
          action: 'test',
          automationId,
          sample: {
            values: { 'input.title': 'Dry run input' },
            accessToken: 'super-secret-token',
            nested: { password: 'hunter2' },
          },
        },
      })
      assert.equal(testRun.status, 200)
      assert.equal(testRun.body.data.simulated, true)
      assert.equal(testRun.body.data.execution.status, 'successful')
      assert.equal(testRun.body.data.execution.mode, 'test')
      const testExecutionId = testRun.body.data.execution.id
      state.testExecutionId = testExecutionId
      assert.equal(await countRows('tasks', 'organization_id = $1', [ids.orgA]), tasksBefore)
      const taskAfterTest = await client.query('select status from tasks where id = $1', [ids.taskPrivileged])
      assert.equal(taskAfterTest.rows[0].status, 'todo')

      const stored = await client.query('select input, output from automation_executions where id = $1', [testExecutionId])
      assert.equal(stored.rows[0].input.sample.accessToken, '[redacted]')
      assert.equal(stored.rows[0].input.sample.nested.password, '[redacted]')
      assert.equal(JSON.stringify(stored.rows[0]).includes('super-secret-token'), false)
      assert.equal(JSON.stringify(stored.rows[0]).includes('hunter2'), false)

      const detail = await call(executionsHandler, 'GET', {
        token: 'token-owner-a',
        query: { id: testExecutionId },
      })
      assert.equal(detail.status, 200)
      assert.equal(detail.body.data.execution.status, 'successful')
      assert.equal(detail.body.data.approvalRequired, true)
      assert.deepEqual(detail.body.data.steps.map((step) => step.stepType), ['trigger', 'condition', 'action'])
      assert.equal(detail.body.data.steps[2].status, 'successful')
      assert.equal(detail.body.data.steps[2].output.simulated, true)
      assert.equal(JSON.stringify(detail.body.data).includes('super-secret-token'), false)
    })

    await t.test('live privileged action blocks without explicit approval and writes when approved', async () => {
      const missingApproval = await call(executionsHandler, 'POST', {
        token: 'token-owner-a',
        body: { action: 'run', automationId: state.privilegedAutomationId, sample: { values: {} } },
      })
      assert.equal(missingApproval.status, 409)
      assert.equal(missingApproval.body.error.code, 'APPROVAL_REQUIRED')

      const stringApproval = await call(executionsHandler, 'POST', {
        token: 'token-owner-a',
        body: { action: 'run', automationId: state.privilegedAutomationId, sample: { values: {} }, approval: 'true' },
      })
      assert.equal(stringApproval.status, 409)
      assert.equal(stringApproval.body.error.code, 'APPROVAL_REQUIRED')

      const stillTodo = await client.query('select status from tasks where id = $1', [ids.taskPrivileged])
      assert.equal(stillTodo.rows[0].status, 'todo')
      assert.equal(
        await countRows('automation_executions', 'organization_id = $1 and automation_id = $2 and mode = $3', [ids.orgA, state.privilegedAutomationId, 'live']),
        0
      )

      const approved = await call(executionsHandler, 'POST', {
        token: 'token-owner-a',
        body: { action: 'run', automationId: state.privilegedAutomationId, sample: { values: {} }, approval: true },
      })
      assert.equal(approved.status, 200)
      assert.equal(approved.body.data.execution.status, 'successful')
      assert.equal(approved.body.data.execution.mode, 'live')
      assert.equal(approved.body.data.execution.triggerSource, 'manual')
      state.privilegedLiveExecutionId = approved.body.data.execution.id
      const updatedTask = await client.query('select status from tasks where id = $1', [ids.taskPrivileged])
      assert.equal(updatedTask.rows[0].status, 'done')
      const liveDetail = await call(executionsHandler, 'GET', {
        token: 'token-owner-a',
        query: { id: state.privilegedLiveExecutionId },
      })
      assert.equal(liveDetail.status, 200)
      assert.equal(liveDetail.body.data.approvalRequired, true)
      assert.equal(liveDetail.body.data.steps[2].output.status, 'done')
    })

    await t.test('failed execution persists error, retry is bounded and duplicate retries are rejected', async () => {
      const definition = manualDefinition(
        [
          {
            id: 'act_missing_task',
            label: 'Update a missing task',
            actionKey: 'update_task_status',
            inputs: { taskId: randomUUID(), status: 'done' },
          },
        ],
        { maxRetries: 2, timeoutMs: 5000 }
      )
      const created = await call(automationsHandler, 'POST', {
        token: 'token-owner-a',
        body: { name: 'Failing privileged workflow', category: 'task-management', definition },
      })
      assert.equal(created.status, 201)
      const automationId = created.body.data.automation.id
      state.failedAutomationId = automationId
      assert.equal(
        (await call(automationsHandler, 'POST', { token: 'token-owner-a', body: { action: 'activate', id: automationId } })).status,
        200
      )

      const failed = await call(executionsHandler, 'POST', {
        token: 'token-owner-a',
        body: { action: 'run', automationId, sample: { values: {} }, approval: true },
      })
      assert.equal(failed.status, 200)
      assert.equal(failed.body.data.execution.status, 'failed')
      assert.equal(failed.body.data.execution.errorCode, 'NOT_FOUND')
      assert.equal(failed.body.data.execution.attempt, 1)
      assert.equal(failed.body.data.execution.maxAttempts, 3)
      assert.match(failed.body.data.execution.errorMessage, /task was not found/i)
      const originalExecutionId = failed.body.data.execution.id
      state.failedExecutionId = originalExecutionId
      assert.equal(failed.body.data.steps[2].status, 'failed')
      assert.equal(failed.body.data.steps[2].errorCode, 'NOT_FOUND')

      const retryWithoutApproval = await call(executionsHandler, 'POST', {
        token: 'token-owner-a',
        body: { action: 'retry', executionId: originalExecutionId },
      })
      assert.equal(retryWithoutApproval.status, 409)
      assert.equal(retryWithoutApproval.body.error.code, 'APPROVAL_REQUIRED')

      const retry1 = await call(executionsHandler, 'POST', {
        token: 'token-owner-a',
        body: { action: 'retry', executionId: originalExecutionId, approval: true },
      })
      assert.equal(retry1.status, 200)
      assert.equal(retry1.body.data.execution.status, 'failed')
      assert.equal(retry1.body.data.execution.attempt, 2)
      assert.equal(retry1.body.data.execution.retryOf, originalExecutionId)
      const retry1Id = retry1.body.data.execution.id

      const duplicateRetry = await call(executionsHandler, 'POST', {
        token: 'token-owner-a',
        body: { action: 'retry', executionId: originalExecutionId, approval: true },
      })
      assert.equal(duplicateRetry.status, 409)
      assert.equal(duplicateRetry.body.error.code, 'RETRY_ALREADY_EXISTS')

      await assert.rejects(
        client.query(
          `insert into automation_executions (organization_id, automation_id, trigger_source, retry_of)
           values ($1, $2, 'manual_retry', $3)`,
          [ids.orgA, automationId, originalExecutionId]
        ),
        (error) => error.code === '23505'
      )

      const retry2 = await call(executionsHandler, 'POST', {
        token: 'token-owner-a',
        body: { action: 'retry', executionId: retry1Id, approval: true },
      })
      assert.equal(retry2.status, 200)
      assert.equal(retry2.body.data.execution.status, 'failed')
      assert.equal(retry2.body.data.execution.attempt, 3)
      assert.equal(retry2.body.data.execution.retryOf, retry1Id)
      const retry2Id = retry2.body.data.execution.id

      const retryLimit = await call(executionsHandler, 'POST', {
        token: 'token-owner-a',
        body: { action: 'retry', executionId: retry2Id, approval: true },
      })
      assert.equal(retryLimit.status, 409)
      assert.equal(retryLimit.body.error.code, 'RETRY_LIMIT')

      const notRetryable = await call(executionsHandler, 'POST', {
        token: 'token-owner-a',
        body: { action: 'retry', executionId: state.privilegedLiveExecutionId, approval: true },
      })
      assert.equal(notRetryable.status, 409)
      assert.equal(notRetryable.body.error.code, 'NOT_RETRYABLE')
    })

    await t.test('triggered execution uses the creator DB permissions and fails safely when permission is missing', async () => {
      const definition = taskOverdueDefinition({
        id: 'act_create_task',
        label: 'Create task from overdue trigger',
        actionKey: 'create_task',
        inputs: { title: 'Should not be created {{task.title}}', priority: 'medium', dueInDays: 1 },
      })
      const created = await call(automationsHandler, 'POST', {
        token: 'token-limited-a',
        body: { name: 'Limited permission trigger', category: 'task-management', definition },
      })
      assert.equal(created.status, 201)
      const automationId = created.body.data.automation.id
      state.limitedAutomationId = automationId
      const activated = await call(automationsHandler, 'POST', {
        token: 'token-limited-a',
        body: { action: 'activate', id: automationId },
      })
      assert.equal(activated.status, 200)

      const beforeTasks = await countRows('tasks', 'organization_id = $1', [ids.orgA])
      const summary = await triggersModule.processDueTriggers(ids.orgA, new Date())
      const executionRow = summary.executions.find((item) => item.automationId === automationId)
      assert.ok(executionRow, 'limited automation should produce a safe failed execution')
      assert.equal(executionRow.status, 'failed')
      assert.equal(summary.processed >= 1, true)
      assert.equal(await countRows('tasks', 'organization_id = $1', [ids.orgA]), beforeTasks)
      assert.equal(
        await countRows('tasks', 'organization_id = $1 and title like $2', [ids.orgA, 'Should not be created%']),
        0
      )
      const stored = await client.query(
        'select status, trigger_source, error_code from automation_executions where id = $1',
        [executionRow.executionId]
      )
      assert.equal(stored.rows[0].status, 'failed')
      assert.equal(stored.rows[0].trigger_source, 'task_overdue')
      assert.equal(stored.rows[0].error_code, 'PERMISSION_DENIED')
    })

    await t.test('real customer_created, task_overdue, invoice_overdue and schedule triggers execute once with dedupe', async () => {
      const createdCustomer = await call(customersHandler, 'POST', {
        token: 'token-owner-a',
        body: { name: 'Triggered Customer', email: `triggered-${randomUUID().slice(0, 8)}@integration.test` },
      })
      assert.equal(createdCustomer.status, 201)
      const customerId = createdCustomer.body.data.id
      const onboardingRow = await client.query(
        `select id, status, trigger_source, trigger_event_key
         from automation_executions
         where organization_id = $1 and automation_id = $2`,
        [ids.orgA, state.onboardingId]
      )
      assert.equal(onboardingRow.rows.length, 1)
      assert.equal(onboardingRow.rows[0].status, 'successful')
      assert.equal(onboardingRow.rows[0].trigger_source, 'customer_created')
      assert.equal(onboardingRow.rows[0].trigger_event_key, `customer_created:${customerId}`)
      const onboardingExecutionId = onboardingRow.rows[0].id
      const onboardingSteps = await client.query(
        'select step_id, status from automation_execution_steps where execution_id = $1 order by step_index',
        [onboardingExecutionId]
      )
      assert.deepEqual(
        onboardingSteps.rows.map((row) => [row.step_id, row.status]),
        [
          ['trigger', 'successful'],
          ['condition', 'successful'],
          ['act_welcome_task', 'successful'],
          ['act_qualify_task', 'skipped'],
          ['act_notify', 'successful'],
        ]
      )
      const createdTask = await client.query(
        'select title from tasks where organization_id = $1 and title = $2',
        [ids.orgA, 'Welcome v2 Triggered Customer']
      )
      assert.equal(createdTask.rows.length, 1)
      const createdNotification = await client.query(
        'select title from notifications where organization_id = $1 and title = $2',
        [ids.orgA, 'New customer added: Triggered Customer']
      )
      assert.equal(createdNotification.rows.length, 1)

      const duplicateDispatch = await triggersModule.dispatchCustomerCreated({
        organizationId: ids.orgA,
        customer: {
          id: customerId,
          name: 'Triggered Customer',
          email: createdCustomer.body.data.email,
          phone: null,
          status: 'active',
        },
      })
      assert.equal(duplicateDispatch.executions.some((item) => item.automationId === state.onboardingId && item.deduplicated), true)
      assert.equal(
        await countRows('automation_executions', 'organization_id = $1 and automation_id = $2 and trigger_event_key = $3', [
          ids.orgA,
          state.onboardingId,
          `customer_created:${customerId}`,
        ]),
        1
      )
      await assert.rejects(
        client.query(
          `insert into automation_executions (organization_id, automation_id, trigger_source, trigger_event_key)
           values ($1, $2, 'customer_created', $3)`,
          [ids.orgA, state.onboardingId, `customer_created:${customerId}`]
        ),
        (error) => error.code === '23505'
      )

      const scheduleDefinition = {
        version: 1,
        trigger: { type: 'schedule', config: { frequency: 'daily', time: '09:00' } },
        conditionMatch: 'all',
        conditions: [],
        actions: [
          {
            id: 'act_schedule_log',
            label: 'Log scheduled run',
            actionKey: 'log_activity',
            branch: 'always',
            inputs: { note: 'Scheduled run {{now.date}}' },
            onError: 'stop',
            retry: { maxAttempts: 1 },
          },
        ],
        settings: { maxRetries: 1, timeoutMs: 5000 },
      }
      const weekdayTemplates = [
        { templateId: 'overdue-task-notification', triggerType: 'task_overdue' },
        { templateId: 'invoice-follow-up', triggerType: 'invoice_overdue' },
        { triggerType: 'schedule', definition: scheduleDefinition },
      ]
      const triggerAutomationIds = {}
      for (const item of weekdayTemplates) {
        const created = await call(automationsHandler, 'POST', {
          token: 'token-owner-a',
          body: item.templateId
            ? { templateId: item.templateId }
            : { name: 'Scheduled activity workflow', category: 'project-monitoring', definition: item.definition },
        })
        assert.equal(created.status, 201)
        const automationId = created.body.data.automation.id
        triggerAutomationIds[item.triggerType] = automationId
        const activated = await call(automationsHandler, 'POST', {
          token: 'token-owner-a',
          body: { action: 'activate', id: automationId },
        })
        assert.equal(activated.status, 200)
      }
      state.triggerAutomationIds = triggerAutomationIds
      await client.query(
        `update automation_triggers
         set next_run_at = now() - interval '1 minute'
         where organization_id = $1 and automation_id = $2`,
        [ids.orgA, triggerAutomationIds.schedule]
      )

      const executionsBefore = await countRows('automation_executions', 'organization_id = $1', [ids.orgA])
      const due = await call(triggersHandler, 'POST', { token: 'token-owner-a' })
      assert.equal(due.status, 200)
      assert.equal(due.body.data.processed >= 3, true)
      const producedTriggers = new Set(due.body.data.executions.map((item) => item.triggerType))
      assert.equal(producedTriggers.has('task_overdue'), true)
      assert.equal(producedTriggers.has('invoice_overdue'), true)
      assert.equal(producedTriggers.has('schedule'), true)
      const executionsAfter = await countRows('automation_executions', 'organization_id = $1', [ids.orgA])
      assert.ok(executionsAfter > executionsBefore)

      for (const [triggerType, automationId] of Object.entries(triggerAutomationIds)) {
        const rows = await client.query(
          `select status, trigger_source from automation_executions
           where organization_id = $1 and automation_id = $2 and trigger_source = $3`,
          [ids.orgA, automationId, triggerType]
        )
        assert.equal(rows.rows.length, 1, `${triggerType} should execute once`)
        assert.equal(rows.rows[0].status, 'successful')
        assert.equal(rows.rows[0].trigger_source, triggerType)
      }
      const invoiceTask = await client.query(
        'select title from tasks where organization_id = $1 and title = $2',
        [ids.orgA, 'Follow up on invoice INV-OVERDUE-1']
      )
      assert.equal(invoiceTask.rows.length, 1)
      const overdueTaskNotification = await client.query(
        'select title from notifications where organization_id = $1 and title = $2',
        [ids.orgA, 'Overdue task: Overdue integration task']
      )
      assert.equal(overdueTaskNotification.rows.length, 1)
      const scheduleTrigger = await client.query(
        'select next_run_at, last_triggered_at from automation_triggers where organization_id = $1 and automation_id = $2',
        [ids.orgA, triggerAutomationIds.schedule]
      )
      assert.ok(new Date(scheduleTrigger.rows[0].next_run_at).getTime() > Date.now())
      assert.ok(scheduleTrigger.rows[0].last_triggered_at)

      const repeat = await call(triggersHandler, 'POST', { token: 'token-owner-a' })
      assert.equal(repeat.status, 200)
      assert.equal(repeat.body.data.processed, 0)
      assert.equal(await countRows('automation_executions', 'organization_id = $1', [ids.orgA]), executionsAfter)
    })

    await t.test('execution history persists sanitized details for live, test and failed runs', async () => {
      const expectedTotal = await countRows('automation_executions', 'organization_id = $1', [ids.orgA])
      const history = await call(executionsHandler, 'GET', {
        token: 'token-owner-a',
        query: { page: '1', pageSize: '100' },
      })
      assert.equal(history.status, 200)
      assert.equal(history.body.data.total, expectedTotal)
      assert.ok(history.body.data.rows.length >= 8)
      assert.ok(history.body.data.rows.every((row) => row.automationName && row.automationName !== 'Unknown automation'))
      assert.ok(history.body.data.rows.some((row) => row.triggerSource === 'customer_created'))
      assert.ok(history.body.data.rows.some((row) => row.triggerSource === 'schedule'))

      const failedHistory = await call(executionsHandler, 'GET', {
        token: 'token-owner-a',
        query: { automationId: state.failedAutomationId, status: 'failed', pageSize: '50' },
      })
      assert.equal(failedHistory.status, 200)
      assert.equal(failedHistory.body.data.total, 3)
      assert.ok(failedHistory.body.data.rows.every((row) => row.status === 'failed'))
      assert.deepEqual(failedHistory.body.data.rows.map((row) => row.attempt).sort(), [1, 2, 3])

      const failedDetail = await call(executionsHandler, 'GET', {
        token: 'token-owner-a',
        query: { id: state.failedExecutionId },
      })
      assert.equal(failedDetail.status, 200)
      assert.equal(failedDetail.body.data.approvalRequired, true)
      assert.equal(failedDetail.body.data.execution.errorCode, 'NOT_FOUND')
      assert.deepEqual(failedDetail.body.data.steps.map((step) => step.stepType), ['trigger', 'condition', 'action'])
      assert.equal(failedDetail.body.data.steps[2].status, 'failed')
      assert.equal(failedDetail.body.data.steps[2].errorCode, 'NOT_FOUND')

      const testDetail = await call(executionsHandler, 'GET', {
        token: 'token-owner-a',
        query: { id: state.testExecutionId },
      })
      assert.equal(testDetail.status, 200)
      assert.equal(JSON.stringify(testDetail.body.data).includes('super-secret-token'), false)
      assert.equal(testDetail.body.data.input.sample.accessToken, '[redacted]')
    })

    await t.test('cross-organization access is rejected and spoofed body identity is ignored', async () => {
      const crossDetail = await call(automationsHandler, 'GET', {
        token: 'token-owner-b',
        query: { id: state.onboardingId },
      })
      assert.equal(crossDetail.status, 404)
      const crossPatch = await call(automationsHandler, 'PATCH', {
        token: 'token-owner-b',
        body: { id: state.onboardingId, name: 'Hijack' },
      })
      assert.equal(crossPatch.status, 404)
      const crossDelete = await call(automationsHandler, 'DELETE', {
        token: 'token-owner-b',
        query: { id: state.onboardingId },
      })
      assert.equal(crossDelete.status, 404)
      const crossTest = await call(executionsHandler, 'POST', {
        token: 'token-owner-b',
        body: { action: 'test', automationId: state.onboardingId },
      })
      assert.equal(crossTest.status, 404)
      const crossRun = await call(executionsHandler, 'POST', {
        token: 'token-owner-b',
        body: { action: 'run', automationId: state.privilegedAutomationId, approval: true, sample: { values: {} } },
      })
      assert.equal(crossRun.status, 404)
      const crossRetry = await call(executionsHandler, 'POST', {
        token: 'token-owner-b',
        body: { action: 'retry', executionId: state.failedExecutionId, approval: true },
      })
      assert.equal(crossRetry.status, 404)
      const crossExecution = await call(executionsHandler, 'GET', {
        token: 'token-owner-b',
        query: { id: state.failedExecutionId },
      })
      assert.equal(crossExecution.status, 404)

      const createdInB = await call(automationsHandler, 'POST', {
        token: 'token-owner-b',
        body: {
          name: 'Org B workflow',
          category: 'general',
          organizationId: ids.orgA,
          userId: ids.userOwnerA,
          definition: manualDefinition([
            { id: 'act_log_b', actionKey: 'log_activity', inputs: { note: 'Org B note' } },
          ]),
        },
      })
      assert.equal(createdInB.status, 201)
      const orgBAutomationId = createdInB.body.data.automation.id
      state.orgBAutomationId = orgBAutomationId
      const stored = await client.query(
        'select organization_id, created_by from automations where id = $1',
        [orgBAutomationId]
      )
      assert.equal(stored.rows[0].organization_id, ids.orgB)
      assert.equal(stored.rows[0].created_by, ids.userOwnerB)

      const crossReadOtherWay = await call(automationsHandler, 'GET', {
        token: 'token-owner-a',
        query: { id: orgBAutomationId },
      })
      assert.equal(crossReadOtherWay.status, 404)

      const orgBTest = await call(executionsHandler, 'POST', {
        token: 'token-owner-b',
        body: { action: 'test', automationId: orgBAutomationId, sample: { values: { 'input.title': 'B run' } } },
      })
      assert.equal(orgBTest.status, 200)
      const orgBExecutionId = orgBTest.body.data.execution.id
      const storedExecution = await client.query(
        'select organization_id from automation_executions where id = $1',
        [orgBExecutionId]
      )
      assert.equal(storedExecution.rows[0].organization_id, ids.orgB)

      const listB = await call(executionsHandler, 'GET', {
        token: 'token-owner-b',
        query: { pageSize: '100' },
      })
      assert.equal(listB.status, 200)
      assert.equal(listB.body.data.total, 1)
      assert.equal(listB.body.data.rows[0].organizationId, ids.orgB)
    })

    await t.test('audit records persist automation lifecycle and execution events', async () => {
      const audit = await client.query(
        `select action, count(*)::int as count
         from audit_logs
         where organization_id = $1 and action like 'automation.%'
         group by action`,
        [ids.orgA]
      )
      const actions = new Map(audit.rows.map((row) => [row.action, row.count]))
      for (const expected of [
        'automation.created',
        'automation.draft_saved',
        'automation.activated',
        'automation.paused',
        'automation.deleted',
        'automation.tested',
        'automation.executed',
        'automation.execution_failed',
      ]) {
        assert.ok((actions.get(expected) ?? 0) > 0, `expected audit action ${expected}`)
      }
      const deletedAudit = await client.query(
        `select actor_id, after_data from audit_logs
         where organization_id = $1 and action = 'automation.deleted' and entity_id = $2`,
        [ids.orgA, state.employeeAutomationId]
      )
      assert.equal(deletedAudit.rows.length, 1)
      assert.equal(deletedAudit.rows[0].actor_id, ids.userOwnerA)
      assert.equal((await call(automationsHandler, 'GET', { token: 'token-owner-a', query: { view: 'overview' } })).status, 200)
    })
  } finally {
    globalThis.fetch = originalFetch
    if (drizzleModule?.getPool) {
      await drizzleModule.getPool().end().catch(() => {})
    }
    if (vite) await vite.close()
    if (ids) {
      await client
        .query('delete from memberships where organization_id = any($1::uuid[])', [[ids.orgA, ids.orgB]])
        .catch(() => {})
      await client
        .query('delete from organizations where id = any($1::uuid[])', [[ids.orgA, ids.orgB]])
        .catch(() => {})
      const userIds = [ids.userOwnerA, ids.userManagerA, ids.userEmployeeA, ids.userViewerA, ids.userLimitedA, ids.userOwnerB]
      await client.query('delete from users where id = any($1::uuid[])', [userIds]).catch(() => {})
    }
    await client.end().catch(() => {})
    process.env.DATABASE_URL = previousEnv.DATABASE_URL
    process.env.NEON_AUTH_BASE_URL = previousEnv.NEON_AUTH_BASE_URL
    process.env.VITE_NEON_AUTH_URL = previousEnv.VITE_NEON_AUTH_URL
    if (previousEnv.DATABASE_URL === undefined) delete process.env.DATABASE_URL
    if (previousEnv.NEON_AUTH_BASE_URL === undefined) delete process.env.NEON_AUTH_BASE_URL
    if (previousEnv.VITE_NEON_AUTH_URL === undefined) delete process.env.VITE_NEON_AUTH_URL
  }
})
