import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

let vite
let requireOrganizationContext
let requirePermission
let tasksHandler
let customersHandler
let dbModule
let originalFetch
const originalDb = {}

function createRecorder() {
  const result = { statusCode: 200, body: undefined }
  const response = {
    status(code) {
      result.statusCode = code
      return response
    },
    json(body) {
      result.body = body
      return response
    },
    setHeader() {},
  }
  return { result, response }
}

before(async () => {
  process.env.DATABASE_URL ||= 'postgresql://test:test@localhost:5432/test'
  process.env.NEON_AUTH_BASE_URL = 'https://ep-holy-lake.neonauth.c-14.us-east-1.aws.neon.tech/neondb/auth'
  process.env.VITE_NEON_AUTH_URL = process.env.NEON_AUTH_BASE_URL

  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' })
  const sessionMod = await vite.ssrLoadModule('/src/server/modules/authentication/session.ts')
  requireOrganizationContext = sessionMod.requireOrganizationContext
  requirePermission = sessionMod.requirePermission
  tasksHandler = (await vite.ssrLoadModule('/api/tasks.ts')).default
  customersHandler = (await vite.ssrLoadModule('/api/customers.ts')).default
  dbModule = (await vite.ssrLoadModule('/src/server/persistence/drizzle.ts')).db

  originalDb.select = dbModule.select
  originalDb.update = dbModule.update
  originalFetch = globalThis.fetch
})

after(async () => {
  globalThis.fetch = originalFetch
  dbModule.select = originalDb.select
  dbModule.update = originalDb.update
  if (vite) await vite.close()
})

test('database-revoked permissions are never re-granted by policy defaults', async () => {
  const userId = '00000000-0000-0000-0000-000000000010'
  const orgId = '00000000-0000-0000-0000-org000000010'

  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        user: { id: userId, email: 'admin@lookthrough.io' },
        session: { userId, activeOrganizationId: orgId, expiresAt: new Date(Date.now() + 60_000).toISOString() },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    )

  // Admin role where customers.delete was intentionally revoked in DB role_permissions
  dbModule.select = (selectSpec) => {
    const keys = selectSpec ? Object.keys(selectSpec) : []
    const chain = {
      from() { return chain },
      leftJoin() { return chain },
      innerJoin() { return chain },
      where() { return chain },
      limit() { return chain },
      then(resolve, reject) {
        const rows = keys.includes('organizationId')
          ? [{ organizationId: orgId, roleId: 'role-admin', roleName: 'Admin' }]
          : [{ key: 'customers.read' }, { key: 'customers.create' }, { key: 'analytics.read' }]
        return Promise.resolve(rows).then(resolve, reject)
      },
    }
    return chain
  }

  const context = await requireOrganizationContext({ headers: { cookie: 'better-auth.session_token=tok-revoked' } })
  requirePermission(context, 'customers.create')
  assert.throws(() => requirePermission(context, 'customers.delete'), /FORBIDDEN|permission/i)
})

test('missing permission records in database deny access rather than falling back to defaults', async () => {
  const userId = '00000000-0000-0000-0000-000000000011'
  const orgId = '00000000-0000-0000-0000-org000000011'

  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        user: { id: userId, email: 'empty@lookthrough.io' },
        session: { userId, activeOrganizationId: orgId, expiresAt: new Date(Date.now() + 60_000).toISOString() },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    )

  dbModule.select = (selectSpec) => {
    const keys = selectSpec ? Object.keys(selectSpec) : []
    const chain = {
      from() { return chain },
      leftJoin() { return chain },
      innerJoin() { return chain },
      where() { return chain },
      limit() { return chain },
      then(resolve, reject) {
        const rows = keys.includes('organizationId')
          ? [{ organizationId: orgId, roleId: 'role-owner', roleName: 'Owner' }]
          : []
        return Promise.resolve(rows).then(resolve, reject)
      },
    }
    return chain
  }

  const context = await requireOrganizationContext({ headers: { cookie: 'better-auth.session_token=tok-empty-perms' } })
  assert.throws(() => requirePermission(context, 'analytics.read'), /FORBIDDEN|permission/i)
})

test('cross-tenant PATCH and DELETE on tasks and customers are rejected with 404 and never mutate', async () => {
  const orgA = '00000000-0000-0000-0000-org00000000a'
  const userA = '00000000-0000-0000-0000-00000000000a'
  let updateCalled = false

  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        user: { id: userA, email: 'a@lookthrough.io' },
        session: { userId: userA, activeOrganizationId: orgA, expiresAt: new Date(Date.now() + 60_000).toISOString() },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    )

  let selectCall = 0
  dbModule.select = () => {
    selectCall += 1
    const call = selectCall
    const chain = {
      from() { return chain },
      leftJoin() { return chain },
      innerJoin() { return chain },
      where() { return chain },
      limit() { return chain },
      then(resolve, reject) {
        // Call 1: membership; Call 2: permissions; Call 3: resource lookup scoped to orgA (empty => belongs to orgB)
        const rows =
          call % 3 === 1
            ? [{ organizationId: orgA, roleId: 'role-owner', roleName: 'Owner' }]
            : call % 3 === 2
              ? [{ key: 'tasks.update' }, { key: 'tasks.delete' }, { key: 'customers.update' }, { key: 'customers.delete' }]
              : []
        return Promise.resolve(rows).then(resolve, reject)
      },
    }
    return chain
  }
  dbModule.update = () => {
    updateCalled = true
    return { set: () => ({ where: () => ({ returning: async () => [] }) }) }
  }

  const taskPatch = createRecorder()
  await tasksHandler(
    {
      method: 'PATCH',
      query: {},
      body: { id: 'task-owned-by-org-b', title: 'Hijack' },
      headers: { cookie: 'better-auth.session_token=tok-a' },
    },
    taskPatch.response
  )
  assert.equal(taskPatch.result.statusCode, 404)

  const taskDelete = createRecorder()
  await tasksHandler(
    {
      method: 'DELETE',
      query: { id: 'task-owned-by-org-b' },
      headers: { cookie: 'better-auth.session_token=tok-a' },
    },
    taskDelete.response
  )
  assert.equal(taskDelete.result.statusCode, 404)

  const custPatch = createRecorder()
  await customersHandler(
    {
      method: 'PATCH',
      query: {},
      body: { id: 'cust-owned-by-org-b', name: 'Hijack' },
      headers: { cookie: 'better-auth.session_token=tok-a' },
    },
    custPatch.response
  )
  assert.equal(custPatch.result.statusCode, 404)

  const custDelete = createRecorder()
  await customersHandler(
    {
      method: 'DELETE',
      query: { id: 'cust-owned-by-org-b' },
      headers: { cookie: 'better-auth.session_token=tok-a' },
    },
    custDelete.response
  )
  assert.equal(custDelete.result.statusCode, 404)
  assert.equal(updateCalled, false)
})
