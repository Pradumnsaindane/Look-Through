import test, { after, before, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

let vite
let handleAutomations
let handleExecutions
let handleTriggers
let handleTemplates
let handleIntegrations
let handleCron
let clearRunRateLimit
let dbModule
let originalSelect
let originalFetch

const ORG_A = '00000000-0000-0000-0000-0000000000aa'
const ORG_B = '00000000-0000-0000-0000-0000000000bb'
const USER_A = '00000000-0000-0000-0000-00000000000a'
const USER_B = '00000000-0000-0000-0000-00000000000b'

class MockAuthError extends Error {
  constructor(status, code, message) {
    super(message)
    this.name = 'AuthError'
    this.status = status
    this.code = code
  }
}

const permissionSets = {
  owner: [
    'automations.read',
    'automations.create',
    'automations.update',
    'automations.activate',
    'automations.execute',
    'automations.delete',
  ],
  viewer: ['automations.read'],
  executeOnly: ['automations.read', 'automations.execute'],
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

let currentIdentity = null

function setIdentity(identity) {
  currentIdentity = identity
}

function installMockFetch() {
  globalThis.fetch = async (url) => {
    if (!String(url).includes('/get-session')) throw new Error(`Unexpected fetch: ${url}`)
    if (!currentIdentity) return new Response('{}', { status: 401 })
    return new Response(
      JSON.stringify({
        user: { id: currentIdentity.userId, email: `${currentIdentity.userId}@lookthrough.io` },
        session: {
          userId: currentIdentity.userId,
          activeOrganizationId: currentIdentity.organizationId,
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
        },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    )
  }
}

function installMockDb() {
  dbModule.select = (spec) => {
    const keys = spec ? Object.keys(spec) : []
    let rows = []
    if (keys.includes('roleName')) {
      rows = currentIdentity
        ? [
            {
              organizationId: currentIdentity.organizationId,
              roleId: currentIdentity.roleId,
              roleName: currentIdentity.roleName,
            },
          ]
        : []
    } else if (keys.length === 1 && keys[0] === 'key') {
      rows = (currentIdentity?.permissions ?? []).map((key) => ({ key }))
    } else if (keys.includes('displayName')) {
      rows = []
    }
    const chain = {
      from() {
        return chain
      },
      leftJoin() {
        return chain
      },
      innerJoin() {
        return chain
      },
      where() {
        return chain
      },
      limit() {
        return chain
      },
      orderBy() {
        return Promise.resolve(rows)
      },
      then(resolve, reject) {
        return Promise.resolve(rows).then(resolve, reject)
      },
    }
    return chain
  }
}

async function call(handler, req) {
  const res = createRes()
  await handler(
    {
      query: {},
      headers: { cookie: 'better-auth.session_token=test-token' },
      ...req,
    },
    res
  )
  return res
}

before(async () => {
  process.env.DATABASE_URL ||= 'postgresql://test:test@localhost:5432/test'
  process.env.NEON_AUTH_BASE_URL = 'https://ep-holy-lake.neonauth.c-14.us-east-1.aws.neon.tech/neondb/auth'
  process.env.VITE_NEON_AUTH_URL = process.env.NEON_AUTH_BASE_URL

  vite = await createServer({
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: 'custom',
    logLevel: 'error',
  })
  handleAutomations = (await vite.ssrLoadModule('/api/automations.ts')).default
  handleExecutions = (await vite.ssrLoadModule('/api/automation-executions.ts')).default
  clearRunRateLimit = (
    await vite.ssrLoadModule('/api/automation-executions.ts')
  )._clearAutomationRunRateLimitForTests
  handleTriggers = (await vite.ssrLoadModule('/api/automation-triggers.ts')).default
  handleTemplates = (req, res) =>
    handleAutomations({ ...req, query: { ...(req.query ?? {}), view: 'templates' } }, res)
  handleIntegrations = (req, res) =>
    handleAutomations({ ...req, query: { ...(req.query ?? {}), view: 'integrations' } }, res)
  handleCron = (await vite.ssrLoadModule('/api/automation-cron.ts')).default
  dbModule = (await vite.ssrLoadModule('/src/server/persistence/drizzle.ts')).db

  originalSelect = dbModule.select
  originalFetch = globalThis.fetch
  installMockFetch()
  installMockDb()
})

beforeEach(() => {
  currentIdentity = null
  clearRunRateLimit()
  installMockFetch()
  installMockDb()
})

after(async () => {
  globalThis.fetch = originalFetch
  dbModule.select = originalSelect
  if (vite) await vite.close()
})

test('every automation API route rejects unauthenticated requests with 401', async () => {
  const requests = [
    [handleAutomations, { method: 'GET' }],
    [handleExecutions, { method: 'GET' }],
    [handleTriggers, { method: 'POST', body: {} }],
    [handleTemplates, { method: 'GET' }],
    [handleIntegrations, { method: 'GET' }],
  ]
  for (const [handler, req] of requests) {
    const res = createRes()
    await handler({ method: req.method, query: {}, body: req.body, headers: {} }, res)
    assert.equal(res.statusCode, 401)
    assert.equal(res.body.ok, false)
    assert.equal(res.body.error.code, 'UNAUTHENTICATED')
  }
})

test('unauthenticated session payload without a user is rejected before DB access', async () => {
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ user: null, session: null }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    })
  const res = createRes()
  await handleAutomations({ method: 'GET', query: {}, headers: { cookie: 'x' } }, res)
  assert.equal(res.statusCode, 401)
  assert.equal(res.body.error.code, 'UNAUTHENTICATED')
})

test('viewer can read templates and integrations but cannot mutate or execute', async () => {
  setIdentity({ userId: USER_A, organizationId: ORG_A, roleId: 'role-viewer', roleName: 'Viewer', permissions: permissionSets.viewer })

  const templates = await call(handleTemplates, { method: 'GET' })
  assert.equal(templates.statusCode, 200)
  assert.equal(templates.body.data.templates.length, 5)
  assert.equal(templates.body.data.capabilities.read, true)
  assert.equal(templates.body.data.capabilities.create, false)

  const integrations = await call(handleIntegrations, { method: 'GET' })
  assert.equal(integrations.statusCode, 200)
  assert.equal(integrations.body.data.nativeModules.length, 5)
  assert.equal(integrations.body.data.externalProviders.length, 5)
  assert.ok(integrations.body.data.externalProviders.every((provider) => provider.available === false && provider.status === 'planned'))
  assert.deepEqual(integrations.body.data.security, { credentialStorage: 'server-side', secretsExposedToClient: false })

  const createResAttempt = await call(handleAutomations, {
    method: 'POST',
    body: { name: 'Test', permissions: permissionSets.owner, organizationId: ORG_B },
  })
  assert.equal(createResAttempt.statusCode, 403)
  assert.equal(createResAttempt.body.error.code, 'FORBIDDEN')

  const patchAttempt = await call(handleAutomations, { method: 'PATCH', body: { id: ORG_A } })
  assert.equal(patchAttempt.statusCode, 403)

  const deleteAttempt = await call(handleAutomations, { method: 'DELETE', query: { id: 'x' } })
  assert.equal(deleteAttempt.statusCode, 403)

  const activateAttempt = await call(handleAutomations, {
    method: 'POST',
    body: { action: 'activate', id: 'x' },
  })
  assert.equal(activateAttempt.statusCode, 403)

  const executeAttempt = await call(handleExecutions, {
    method: 'POST',
    body: { action: 'test', automationId: 'x' },
  })
  assert.equal(executeAttempt.statusCode, 403)

  const triggerAttempt = await call(handleTriggers, { method: 'POST', body: {} })
  assert.equal(triggerAttempt.statusCode, 403)
})

test('templates and integrations reject non-GET methods for authorized users', async () => {
  setIdentity({ userId: USER_A, organizationId: ORG_A, roleId: 'role-owner', roleName: 'Owner', permissions: permissionSets.owner })
  const templatesPost = await call(handleTemplates, { method: 'POST', body: {} })
  assert.equal(templatesPost.statusCode, 405)
  const integrationsPost = await call(handleIntegrations, { method: 'POST', body: {} })
  assert.equal(integrationsPost.statusCode, 405)
})

test('automation routes validate ids, templates and workflow definitions before writing', async () => {
  setIdentity({ userId: USER_A, organizationId: ORG_A, roleId: 'role-owner', roleName: 'Owner', permissions: permissionSets.owner })

  const badId = await call(handleAutomations, { method: 'GET', query: { id: 'not-a-uuid' } })
  assert.equal(badId.statusCode, 422)
  assert.equal(badId.body.error.code, 'VALIDATION_ERROR')

  const badPatchId = await call(handleAutomations, { method: 'PATCH', body: { id: 'not-a-uuid' } })
  assert.equal(badPatchId.statusCode, 422)

  const badDeleteId = await call(handleAutomations, { method: 'DELETE', query: { id: 'not-a-uuid' } })
  assert.equal(badDeleteId.statusCode, 422)

  const missingTemplate = await call(handleAutomations, {
    method: 'POST',
    body: { templateId: 'does-not-exist' },
  })
  assert.equal(missingTemplate.statusCode, 404)

  const invalidDefinition = await call(handleAutomations, {
    method: 'POST',
    body: {
      name: 'Invalid workflow',
      category: 'general',
      definition: {
        version: 1,
        trigger: { type: 'manual', config: {} },
        conditionMatch: 'all',
        conditions: [],
        actions: [],
        settings: { maxRetries: 1, timeoutMs: 5000 },
      },
    },
  })
  assert.equal(invalidDefinition.statusCode, 422)
  assert.equal(invalidDefinition.body.error.code, 'VALIDATION_ERROR')
  assert.match(invalidDefinition.body.error.message, /at least one action/i)

  const badCategory = await call(handleAutomations, {
    method: 'POST',
    body: { name: 'Bad category', category: 'not-a-category' },
  })
  assert.equal(badCategory.statusCode, 422)

  const badExecutionId = await call(handleExecutions, { method: 'GET', query: { id: 'not-a-uuid' } })
  assert.equal(badExecutionId.statusCode, 422)

  const unknownAction = await call(handleExecutions, {
    method: 'POST',
    body: { action: 'delete-everything', automationId: '00000000-0000-0000-0000-000000000001' },
  })
  assert.equal(unknownAction.statusCode, 422)
  assert.equal(unknownAction.body.error.code, 'VALIDATION_ERROR')
})

test('unsupported HTTP methods return 405 for authorized requests', async () => {
  setIdentity({ userId: USER_A, organizationId: ORG_A, roleId: 'role-owner', roleName: 'Owner', permissions: permissionSets.owner })
  const putAutomations = await call(handleAutomations, { method: 'PUT', body: {} })
  assert.equal(putAutomations.statusCode, 405)
  const deleteExecutions = await call(handleExecutions, { method: 'DELETE' })
  assert.equal(deleteExecutions.statusCode, 405)
  const getTriggers = await call(handleTriggers, { method: 'GET' })
  assert.equal(getTriggers.statusCode, 405)
})

test('execution API rate limits requests per organization and user', async () => {
  setIdentity({ userId: USER_A, organizationId: ORG_A, roleId: 'role-owner', roleName: 'Owner', permissions: permissionSets.owner })
  for (let index = 0; index < 60; index += 1) {
    const res = await call(handleExecutions, {
      method: 'POST',
      body: { action: 'unknown', automationId: '00000000-0000-0000-0000-000000000001' },
    })
    assert.ok(res.statusCode === 422, `request ${index + 1} should reach action validation, got ${res.statusCode}`)
  }
  const limited = await call(handleExecutions, {
    method: 'POST',
    body: { action: 'unknown', automationId: '00000000-0000-0000-0000-000000000001' },
  })
  assert.equal(limited.statusCode, 429)
  assert.equal(limited.body.error.code, 'RATE_LIMITED')

  // A different user gets an independent quota.
  setIdentity({ userId: USER_B, organizationId: ORG_B, roleId: 'role-owner', roleName: 'Owner', permissions: permissionSets.owner })
  const otherUser = await call(handleExecutions, {
    method: 'POST',
    body: { action: 'unknown', automationId: '00000000-0000-0000-0000-000000000001' },
  })
  assert.equal(otherUser.statusCode, 422)
})

test('cron endpoint requires a server-side CRON_SECRET and a valid bearer credential', async () => {
  const previousSecret = process.env.CRON_SECRET
  try {
    delete process.env.CRON_SECRET

    const wrongMethod = createRes()
    await handleCron({ method: 'PUT', headers: {} }, wrongMethod)
    assert.equal(wrongMethod.statusCode, 405)

    const unconfigured = createRes()
    await handleCron({ method: 'POST', headers: {} }, unconfigured)
    assert.equal(unconfigured.statusCode, 503)
    assert.equal(unconfigured.body.error.code, 'CRON_NOT_CONFIGURED')

    process.env.CRON_SECRET = 'test-cron-secret-value'

    const missingHeader = createRes()
    await handleCron({ method: 'GET', headers: {} }, missingHeader)
    assert.equal(missingHeader.statusCode, 401)

    const wrongHeader = createRes()
    await handleCron({ method: 'GET', headers: { authorization: 'Bearer wrong-secret' } }, wrongHeader)
    assert.equal(wrongHeader.statusCode, 401)

    // processDueTriggers queries active triggers; mock an empty selection to verify the endpoint succeeds.
    dbModule.select = () => ({
      from() {
        return this
      },
      innerJoin() {
        return this
      },
      where() {
        return this
      },
      limit() {
        return Promise.resolve([])
      },
    })

    const ok = createRes()
    await handleCron(
      { method: 'POST', headers: { authorization: 'Bearer test-cron-secret-value' } },
      ok
    )
    assert.equal(ok.statusCode, 200)
    assert.equal(ok.body.ok, true)
    assert.deepEqual(ok.body.data, { processed: 0, executions: [] })
  } finally {
    if (previousSecret === undefined) delete process.env.CRON_SECRET
    else process.env.CRON_SECRET = previousSecret
  }
})

test('unexpected automation handler failures return a safe generic error', async () => {
  const previousConsole = console.error
  console.error = () => {}
  try {
    dbModule.select = () => {
      throw new Error('unexpected internal detail')
    }
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          user: { id: USER_A, email: 'a@lookthrough.io' },
          session: { userId: USER_A, activeOrganizationId: ORG_A, expiresAt: new Date(Date.now() + 60_000).toISOString() },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    const res = createRes()
    await handleAutomations({ method: 'GET', query: {}, headers: { cookie: 'x' } }, res)
    assert.equal(res.statusCode, 500)
    assert.equal(res.body.ok, false)
    assert.equal(res.body.error.code, 'AUTOMATION_OPERATION_FAILED')
    assert.equal(res.body.error.message, 'The automation request could not be completed.')
    assert.equal(JSON.stringify(res.body).includes('unexpected internal detail'), false)
  } finally {
    console.error = previousConsole
  }
})

// Ensures the local MockAuthError class remains referenced for type-checking parity with the real session error shape.
void MockAuthError
