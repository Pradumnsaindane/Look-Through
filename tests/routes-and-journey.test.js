import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

let vite
let resolveAppRoute
let normalizePathname
let authHandler
let dashboardHandler
let dbModule
let originalFetch
const originalDb = {}

function createRecorder() {
  const result = { statusCode: 200, body: undefined, headers: {} }
  const response = {
    status(code) {
      result.statusCode = code
      return response
    },
    json(body) {
      result.body = body
      return response
    },
    send(text) {
      result.body = text
      return response
    },
    setHeader(name, value) {
      result.headers[name.toLowerCase()] = value
    },
  }
  return { result, response }
}

before(async () => {
  process.env.DATABASE_URL ||= 'postgresql://test:test@localhost:5432/test'
  process.env.NEON_AUTH_BASE_URL = 'https://ep-holy-lake.neonauth.c-14.us-east-1.aws.neon.tech/neondb/auth'
  process.env.VITE_NEON_AUTH_URL = process.env.NEON_AUTH_BASE_URL

  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' })
  const routesMod = await vite.ssrLoadModule('/src/auth/routes.ts')
  resolveAppRoute = routesMod.resolveAppRoute
  normalizePathname = routesMod.normalizePathname
  authHandler = (await vite.ssrLoadModule('/api/auth.ts')).default
  dashboardHandler = (await vite.ssrLoadModule('/api/dashboard.ts')).default
  dbModule = (await vite.ssrLoadModule('/src/server/persistence/drizzle.ts')).db

  originalDb.select = dbModule.select
  originalDb.execute = dbModule.execute
  originalDb.transaction = dbModule.transaction
  originalFetch = globalThis.fetch
})

after(async () => {
  globalThis.fetch = originalFetch
  dbModule.select = originalDb.select
  dbModule.execute = originalDb.execute
  dbModule.transaction = originalDb.transaction
  if (vite) await vite.close()
})

test('public, auth, and protected dashboard routes resolve accurately', () => {
  assert.equal(resolveAppRoute('/'), 'landing')
  assert.equal(resolveAppRoute('/intro'), 'landing')
  assert.equal(resolveAppRoute('/login'), 'login')
  assert.equal(resolveAppRoute('/login/'), 'login')
  assert.equal(resolveAppRoute('/signup'), 'signup')
  assert.equal(resolveAppRoute('/signup/'), 'signup')
  assert.equal(resolveAppRoute('/dashboard'), 'dashboard')
  assert.equal(resolveAppRoute('/dashboard/'), 'dashboard')
  assert.equal(resolveAppRoute('/non-existent-page'), 'not_found')
  assert.equal(normalizePathname('///'), '/')
})

test('session persistence and logout invalidate access to protected dashboard', async () => {
  const activeTokens = new Map()
  const user = { id: '00000000-0000-0000-0000-000000000777', email: 'qa@lookthrough.io', name: 'QA User' }
  const session = { userId: user.id, activeOrganizationId: null, expiresAt: new Date(Date.now() + 600_000).toISOString() }
  activeTokens.set('qa-tok-1', { user, session })

  globalThis.fetch = async (url, init = {}) => {
    const pathname = new URL(String(url)).pathname
    const headers = new Headers(init.headers || {})
    const cookie = headers.get('cookie') || ''
    const token = cookie.match(/better-auth\.session_token=([^;]+)/)?.[1]

    if (pathname.endsWith('/get-session')) {
      const entry = token ? activeTokens.get(token) : null
      return new Response(JSON.stringify(entry ?? {}), {
        status: entry ? 200 : 401,
        headers: { 'content-type': 'application/json' },
      })
    }

    if (pathname.endsWith('/sign-out')) {
      if (token) activeTokens.delete(token)
      const resHeaders = new Headers({ 'content-type': 'application/json' })
      resHeaders.append(
        'set-cookie',
        'better-auth.session_token=; Domain=ep-holy-lake.neonauth.c-14.us-east-1.aws.neon.tech; Path=/neondb/auth; Max-Age=0; HttpOnly; SameSite=None; Secure'
      )
      return new Response(JSON.stringify({ success: true }), { status: 200, headers: resHeaders })
    }

    return new Response('{}', { status: 404 })
  }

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
          ? [{ organizationId: '00000000-0000-0000-0000-org000000777', roleId: 'role-owner', roleName: 'Owner' }]
          : [{ key: 'analytics.read' }]
        return Promise.resolve(rows).then(resolve, reject)
      },
    }
    return chain
  }
  dbModule.execute = async () => ({
    rows: [{ revenue_minor: '0', receivables_minor: '0', customers: 0, overdue_invoices: 0, overdue_minor: '0', open_tasks: 0 }],
  })

  const cookieHeader = 'better-auth.session_token=qa-tok-1'

  // Unauthenticated request to /api/dashboard is rejected
  const unauthDash = createRecorder()
  await dashboardHandler({ method: 'GET', query: {}, headers: {} }, unauthDash.response)
  assert.equal(unauthDash.result.statusCode, 401)

  // Authenticated session persists across get-session and dashboard requests
  const sessionCheck = createRecorder()
  await authHandler(
    { method: 'GET', url: '/api/auth/get-session', query: { __auth_path: 'get-session' }, headers: { host: 'localhost:5173', cookie: cookieHeader } },
    sessionCheck.response
  )
  assert.equal(sessionCheck.result.statusCode, 200)
  assert.equal(sessionCheck.result.body.user.email, 'qa@lookthrough.io')

  const authDash = createRecorder()
  await dashboardHandler({ method: 'GET', query: {}, headers: { cookie: cookieHeader } }, authDash.response)
  assert.equal(authDash.result.statusCode, 200)
  assert.equal(authDash.result.body.ok, true)

  // Logout clears cookie with Path=/ and invalidates session
  const logoutRec = createRecorder()
  await authHandler(
    { method: 'POST', url: '/api/auth/sign-out', query: { __auth_path: 'sign-out' }, headers: { host: 'localhost:5173', cookie: cookieHeader }, body: {} },
    logoutRec.response
  )
  assert.equal(logoutRec.result.statusCode, 200)
  assert.ok(logoutRec.result.headers['set-cookie'][0].includes('Path=/'))
  assert.ok(logoutRec.result.headers['set-cookie'][0].includes('Max-Age=0'))

  // Subsequent dashboard request with old cookie is rejected
  const postLogoutDash = createRecorder()
  await dashboardHandler({ method: 'GET', query: {}, headers: { cookie: cookieHeader } }, postLogoutDash.response)
  assert.equal(postLogoutDash.result.statusCode, 401)
})

test('server-side RBAC enforces Owner, Admin, Manager, Employee, and Viewer permissions and blocks cross-org spoofing', async () => {
  const { requireOrganizationContext, requirePermission } = await vite.ssrLoadModule('/src/server/modules/authentication/session.ts')
  const { rolePermissions: policyRolePermissions } = await vite.ssrLoadModule('/src/server/modules/authorization/policy.ts')

  const roleMap = {
    'tok-owner': { userId: '00000000-0000-0000-0000-000000000001', orgId: '00000000-0000-0000-0000-org000000001', role: 'Owner' },
    'tok-admin': { userId: '00000000-0000-0000-0000-000000000002', orgId: '00000000-0000-0000-0000-org000000001', role: 'Admin' },
    'tok-manager': { userId: '00000000-0000-0000-0000-000000000003', orgId: '00000000-0000-0000-0000-org000000001', role: 'Manager' },
    'tok-employee': { userId: '00000000-0000-0000-0000-000000000004', orgId: '00000000-0000-0000-0000-org000000001', role: 'Employee' },
    'tok-viewer': { userId: '00000000-0000-0000-0000-000000000005', orgId: '00000000-0000-0000-0000-org000000001', role: 'Viewer' },
  }

  let activeIdentity = null
  globalThis.fetch = async (_url, init = {}) => {
    const cookie = String(new Headers(init.headers || {}).get('cookie') || '')
    const token = cookie.match(/better-auth\.session_token=([^;]+)/)?.[1]
    const identity = token ? roleMap[token] : null
    if (!identity) return new Response('{}', { status: 401 })
    activeIdentity = identity
    return new Response(
      JSON.stringify({
        user: { id: identity.userId, email: `${identity.role.toLowerCase()}@lookthrough.io` },
        session: { userId: identity.userId, activeOrganizationId: identity.orgId, expiresAt: new Date(Date.now() + 60_000).toISOString() },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    )
  }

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
          ? [{ organizationId: activeIdentity.orgId, roleId: `role-${activeIdentity.role}`, roleName: activeIdentity.role }]
          : (policyRolePermissions[activeIdentity.role] ?? []).map((key) => ({ key }))
        return Promise.resolve(rows).then(resolve, reject)
      },
    }
    return chain
  }

  const contexts = {}
  for (const [token, info] of Object.entries(roleMap)) {
    contexts[info.role] = await requireOrganizationContext({
      headers: {
        cookie: `better-auth.session_token=${token}`,
        'x-organization-id': '00000000-0000-0000-0000-spoofed000999',
        'x-role': 'Owner',
      },
    })
    assert.equal(contexts[info.role].organizationId, info.orgId)
  }

  // Owner has settings.manage and tasks.delete; Admin lacks settings.manage
  requirePermission(contexts.Owner, 'settings.manage')
  requirePermission(contexts.Owner, 'tasks.delete')
  assert.throws(() => requirePermission(contexts.Admin, 'settings.manage'), /FORBIDDEN|permission/i)

  // Manager can approve expenses & execute AI, cannot delete customers
  requirePermission(contexts.Manager, 'expenses.approve')
  requirePermission(contexts.Manager, 'ai.execute')
  assert.throws(() => requirePermission(contexts.Manager, 'customers.delete'), /FORBIDDEN|permission/i)

  // Employee can create tasks & customers, cannot approve expenses or execute AI
  requirePermission(contexts.Employee, 'tasks.create')
  requirePermission(contexts.Employee, 'customers.create')
  assert.throws(() => requirePermission(contexts.Employee, 'expenses.approve'), /FORBIDDEN|permission/i)
  assert.throws(() => requirePermission(contexts.Employee, 'ai.execute'), /FORBIDDEN|permission/i)

  // Viewer can read analytics & tasks, cannot create tasks or customers
  requirePermission(contexts.Viewer, 'analytics.read')
  requirePermission(contexts.Viewer, 'tasks.read')
  assert.throws(() => requirePermission(contexts.Viewer, 'tasks.create'), /FORBIDDEN|permission/i)
  assert.throws(() => requirePermission(contexts.Viewer, 'customers.create'), /FORBIDDEN|permission/i)
})
