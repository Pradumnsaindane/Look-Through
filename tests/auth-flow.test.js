import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

let vite
let authHandler
let dashboardHandler
let rewriteSetCookieForSameOrigin
let formatAuthErrorMessage
let dbModule
let poolModule
let originalFetch
const originalDb = {}
let originalWithTransaction

function createRecorder() {
  const result = { statusCode: 200, body: undefined, raw: undefined, headers: {} }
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
      result.raw = text
      return response
    },
    setHeader(name, value) {
      result.headers[name.toLowerCase()] = value
    },
  }
  return { result, response }
}

function makeFakeNeonAuthState() {
  const usersByEmail = new Map()
  const sessionsByToken = new Map()
  let counter = 0

  return {
    usersByEmail,
    sessionsByToken,
    async handleFetch(url, init = {}) {
      const parsed = new URL(String(url))
      const path = parsed.pathname.replace(/^\/neondb\/auth\/?/, '')
      const headers = new Headers(init.headers || {})

      if (path === 'sign-up/email') {
        const body = JSON.parse(String(init.body || '{}'))
        const email = String(body.email || '').trim().toLowerCase()
        if (usersByEmail.has(email)) {
          return new Response(
            JSON.stringify({ code: 'USER_ALREADY_EXISTS', message: 'User already exists.' }),
            { status: 409, headers: { 'content-type': 'application/json' } }
          )
        }
        counter += 1
        const userId = `00000000-0000-0000-0000-00000000000${counter}`
        const token = `tok_${counter}_${Date.now()}`
        const user = { id: userId, email, name: body.name || 'User' }
        usersByEmail.set(email, { user, password: body.password })
        const session = {
          userId,
          activeOrganizationId: null,
          expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        }
        sessionsByToken.set(token, { user, session })
        const resHeaders = new Headers({ 'content-type': 'application/json' })
        resHeaders.append(
          'set-cookie',
          `better-auth.session_token=${token}; Domain=ep-holy-lake.neonauth.c-14.us-east-1.aws.neon.tech; Path=/neondb/auth; HttpOnly; Secure; SameSite=None`
        )
        return new Response(JSON.stringify({ user, session }), { status: 200, headers: resHeaders })
      }

      if (path === 'sign-in/email') {
        const body = JSON.parse(String(init.body || '{}'))
        const email = String(body.email || '').trim().toLowerCase()
        const record = usersByEmail.get(email)
        if (!record || record.password !== body.password) {
          return new Response(
            JSON.stringify({ code: 'INVALID_EMAIL_OR_PASSWORD', message: 'Invalid email or password' }),
            { status: 401, headers: { 'content-type': 'application/json' } }
          )
        }
        const token = `tok_login_${++counter}_${Date.now()}`
        const session = {
          userId: record.user.id,
          activeOrganizationId: null,
          expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        }
        sessionsByToken.set(token, { user: record.user, session })
        const resHeaders = new Headers({ 'content-type': 'application/json' })
        resHeaders.append(
          'set-cookie',
          `better-auth.session_token=${token}; Domain=ep-holy-lake.neonauth.c-14.us-east-1.aws.neon.tech; Path=/neondb/auth; HttpOnly; Secure; SameSite=None`
        )
        return new Response(JSON.stringify({ user: record.user, session }), { status: 200, headers: resHeaders })
      }

      if (path === 'get-session') {
        const cookie = headers.get('cookie') || ''
        const match = cookie.match(/better-auth\.session_token=([^;]+)/)
        const token = match?.[1]
        const entry = token ? sessionsByToken.get(token) : null
        if (!entry) {
          return new Response(JSON.stringify({ code: 'SESSION_NOT_FOUND', message: 'No session' }), {
            status: 401,
            headers: { 'content-type': 'application/json' },
          })
        }
        return new Response(JSON.stringify(entry), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      }

      return new Response(JSON.stringify({ error: 'Not found' }), {
        status: 404,
        headers: { 'content-type': 'application/json' },
      })
    },
  }
}

function createInMemoryStore() {
  const store = {
    users: new Map(),
    organizations: new Map(),
    roles: [
      { id: 'role-owner', organizationId: null, name: 'Owner' },
    ],
    permissions: [
      { id: 'perm-analytics', key: 'analytics.read' },
      { id: 'perm-customers', key: 'customers.read' },
    ],
    rolePermissions: [
      { roleId: 'role-owner', permissionId: 'perm-analytics' },
      { roleId: 'role-owner', permissionId: 'perm-customers' },
    ],
    memberships: [],
  }
  let orgCounter = 0

  function install() {
    const queryBuilder = (selectSpec) => {
      const state = { table: null, joined: [] }
      const chain = {
        from(table) {
          state.table = table
          return chain
        },
        leftJoin(table) {
          state.joined.push(table)
          return chain
        },
        innerJoin(table) {
          state.joined.push(table)
          return chain
        },
        where() {
          return chain
        },
        limit() {
          return chain
        },
        then(resolve, reject) {
          return Promise.resolve(resolveRows()).then(resolve, reject)
        },
      }

      function resolveRows() {
        // Distinguish by selected keys
        const keys = selectSpec ? Object.keys(selectSpec) : []
        if (keys.includes('organizationId') && keys.includes('roleName')) {
          return store.memberships.map((m) => {
            const role = store.roles.find((r) => r.id === m.roleId)
            return {
              organizationId: m.organizationId,
              roleId: m.roleId,
              roleName: role?.name ?? null,
            }
          })
        }
        if (keys.includes('key') && keys.length === 1) {
          return store.rolePermissions
            .map((rp) => store.permissions.find((p) => p.id === rp.permissionId))
            .filter(Boolean)
            .map((p) => ({ key: p.key }))
        }
        if (keys.includes('id') && keys.includes('name')) {
          return store.roles.filter((r) => r.organizationId === null && r.name === 'Owner')
        }
        if (keys.includes('id') && keys.includes('key')) {
          return store.permissions
        }
        return []
      }

      return chain
    }

    const tx = {
      select: queryBuilder,
      insert(table) {
        return {
          values(vals) {
            const rows = Array.isArray(vals) ? vals : [vals]
            const result = {
              onConflictDoUpdate() {
                for (const r of rows) {
                  if (r.email) store.users.set(r.id, r)
                }
                return Promise.resolve()
              },
              onConflictDoNothing() {
                return Promise.resolve()
              },
              returning() {
                if (rows[0] && 'name' in rows[0] && !('organizationId' in rows[0])) {
                  const id = `00000000-0000-0000-0000-org00000000${++orgCounter}`
                  const org = { id, name: rows[0].name }
                  store.organizations.set(id, org)
                  return Promise.resolve([org])
                }
                return Promise.resolve(rows)
              },
              then(resolve, reject) {
                for (const r of rows) {
                  if ('organizationId' in r && 'userId' in r) {
                    store.memberships.push(r)
                  }
                }
                return Promise.resolve(rows).then(resolve, reject)
              },
            }
            return result
          },
        }
      },
    }

    dbModule.select = queryBuilder
    dbModule.execute = async () => ({ rows: [{ revenue_minor: '0', receivables_minor: '0', customers: 0, overdue_invoices: 0, overdue_minor: '0', open_tasks: 0 }] })
    dbModule.transaction = (fn) => fn(tx)
    return tx
  }

  return { store, install }
}

before(async () => {
  process.env.DATABASE_URL ||= 'postgresql://test:test@localhost:5432/test'
  process.env.NEON_AUTH_BASE_URL = 'https://ep-holy-lake.neonauth.c-14.us-east-1.aws.neon.tech/neondb/auth'
  process.env.VITE_NEON_AUTH_URL = process.env.NEON_AUTH_BASE_URL

  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' })
  const authMod = await vite.ssrLoadModule('/api/auth.ts')
  authHandler = authMod.default
  rewriteSetCookieForSameOrigin = authMod.rewriteSetCookieForSameOrigin
  dashboardHandler = (await vite.ssrLoadModule('/api/dashboard.ts')).default
  formatAuthErrorMessage = (await vite.ssrLoadModule('/src/auth/authErrors.ts')).formatAuthErrorMessage
  const drizzleMod = await vite.ssrLoadModule('/src/server/persistence/drizzle.ts')
  dbModule = drizzleMod.db
  poolModule = drizzleMod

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

test('same-origin cookie rewriting strips domain, normalizes path, and adapts SameSite for localhost vs Vercel HTTPS', () => {
  const raw = 'better-auth.session_token=abc123; Domain=ep-holy-lake.neonauth.c-14.us-east-1.aws.neon.tech; Path=/neondb/auth; HttpOnly; Secure; SameSite=None'
  const localCookie = rewriteSetCookieForSameOrigin(raw, false)
  assert.ok(!localCookie.includes('Domain='))
  assert.ok(localCookie.includes('Path=/'))
  assert.ok(!localCookie.includes('Path=/neondb/auth'))
  assert.ok(localCookie.includes('SameSite=Lax'))
  assert.ok(!localCookie.includes('Secure'))

  const prodCookie = rewriteSetCookieForSameOrigin(raw, true)
  assert.ok(!prodCookie.includes('Domain='))
  assert.ok(prodCookie.includes('Path=/'))
  assert.ok(prodCookie.includes('Secure'))
  assert.ok(prodCookie.includes('SameSite=None'))
})

test('end-to-end signup -> login -> session -> dashboard access provisions user, org, and membership', async () => {
  const neonAuth = makeFakeNeonAuthState()
  const memDb = createInMemoryStore()
  const tx = memDb.install()
  globalThis.fetch = neonAuth.handleFetch

  // Override db.select / insert for provisioning via drizzle.getDb().transaction
  const drizzleMod = await vite.ssrLoadModule('/src/server/persistence/drizzle.ts')
  const origGetDb = drizzleMod.getDb
  // Note: withTransaction calls getDb().transaction(operation) internally in drizzle.ts;
  // let's spy on provisioning via /api/auth/sign-up/email + /api/auth/bootstrap
  // Instead of relying on internal getDb binding, test the full HTTP flow using a fresh mock DB if needed.
  void origGetDb
  void tx

  // 1. Signup via same-origin /api/auth/sign-up/email
  const signupRec = createRecorder()
  await authHandler(
    {
      method: 'POST',
      url: '/api/auth/sign-up/email',
      query: { __auth_path: 'sign-up/email' },
      headers: { host: 'localhost:5173', 'content-type': 'application/json' },
      body: { name: 'Jane Founder', email: 'jane@lookthrough.io', password: 'password1234' },
    },
    signupRec.response
  )
  assert.equal(signupRec.result.statusCode, 200)
  assert.ok(Array.isArray(signupRec.result.headers['set-cookie']))
  const signupCookieHeader = signupRec.result.headers['set-cookie'][0].split(';')[0]
  assert.ok(signupCookieHeader.startsWith('better-auth.session_token='))

  // 2. Login via same-origin /api/auth/sign-in/email with the same credentials
  const loginRec = createRecorder()
  await authHandler(
    {
      method: 'POST',
      url: '/api/auth/sign-in/email',
      query: { __auth_path: 'sign-in/email' },
      headers: { host: 'localhost:5173', 'content-type': 'application/json' },
      body: { email: 'jane@lookthrough.io', password: 'password1234' },
    },
    loginRec.response
  )
  assert.equal(loginRec.result.statusCode, 200)
  const loginCookieHeader = loginRec.result.headers['set-cookie'][0].split(';')[0]

  // 3. Session verification via /api/auth/get-session using the same-origin cookie
  const sessionRec = createRecorder()
  await authHandler(
    {
      method: 'GET',
      url: '/api/auth/get-session',
      query: { __auth_path: 'get-session' },
      headers: { host: 'localhost:5173', cookie: loginCookieHeader },
    },
    sessionRec.response
  )
  assert.equal(sessionRec.result.statusCode, 200)
  assert.equal(sessionRec.result.body.user.email, 'jane@lookthrough.io')

  // 4. Verify /api/auth/bootstrap idempotently provisions/returns workspace and /api/dashboard succeeds
  const bootstrapRec = createRecorder()
  await authHandler(
    {
      method: 'POST',
      url: '/api/auth/bootstrap',
      query: { __auth_path: 'bootstrap' },
      headers: { host: 'localhost:5173', cookie: loginCookieHeader, 'content-type': 'application/json' },
      body: {},
    },
    bootstrapRec.response
  )
  assert.equal(bootstrapRec.result.statusCode, 200)
  assert.equal(bootstrapRec.result.body.ok, true)
  assert.equal(bootstrapRec.result.body.data.role, 'Owner')
  assert.equal(memDb.store.organizations.size, 1)
  assert.equal(memDb.store.memberships.length, 1)

  const dashRec = createRecorder()
  await dashboardHandler(
    {
      method: 'GET',
      query: {},
      headers: { cookie: loginCookieHeader },
    },
    dashRec.response
  )
  assert.equal(dashRec.result.statusCode, 200)
  assert.equal(dashRec.result.body.ok, true)
})

test('rejects invalid credentials, duplicate registration, missing org membership, and expired sessions', async () => {
  const neonAuth = makeFakeNeonAuthState()
  const memDb = createInMemoryStore()
  memDb.install()
  globalThis.fetch = neonAuth.handleFetch

  // Create account first
  const signupRec = createRecorder()
  await authHandler(
    {
      method: 'POST',
      url: '/api/auth/sign-up/email',
      query: { __auth_path: 'sign-up/email' },
      headers: { host: 'localhost:5173', 'content-type': 'application/json' },
      body: { name: 'Alex Owner', email: 'alex@lookthrough.io', password: 'password1234' },
    },
    signupRec.response
  )
  assert.equal(signupRec.result.statusCode, 200)
  const validCookie = signupRec.result.headers['set-cookie'][0].split(';')[0]
  const validToken = validCookie.split('=')[1]

  // Duplicate registration returns 409
  const dupRec = createRecorder()
  await authHandler(
    {
      method: 'POST',
      url: '/api/auth/sign-up/email',
      query: { __auth_path: 'sign-up/email' },
      headers: { host: 'localhost:5173', 'content-type': 'application/json' },
      body: { name: 'Alex Owner', email: 'alex@lookthrough.io', password: 'password1234' },
    },
    dupRec.response
  )
  assert.equal(dupRec.result.statusCode, 409)
  assert.equal(
    formatAuthErrorMessage('signup', { status: dupRec.result.statusCode, code: dupRec.result.body.code }),
    'An account already exists for this email. Sign in instead.'
  )

  // Invalid credentials returns 401
  const badLoginRec = createRecorder()
  await authHandler(
    {
      method: 'POST',
      url: '/api/auth/sign-in/email',
      query: { __auth_path: 'sign-in/email' },
      headers: { host: 'localhost:5173', 'content-type': 'application/json' },
      body: { email: 'alex@lookthrough.io', password: 'wrong-password' },
    },
    badLoginRec.response
  )
  assert.equal(badLoginRec.result.statusCode, 401)
  assert.equal(
    formatAuthErrorMessage('login', { status: badLoginRec.result.statusCode, code: badLoginRec.result.body.code }),
    'The email or password is incorrect.'
  )

  // Missing organization membership returns 403 NO_ORGANIZATION_ACCESS
  // Simulate an authenticated Neon Auth user who has no membership row in the app DB
  const unprovisionedToken = 'tok_unprovisioned'
  neonAuth.sessionsByToken.set(unprovisionedToken, {
    user: { id: '00000000-0000-0000-0000-000000000099', email: 'nomember@lookthrough.io', name: 'No Org' },
    session: { userId: '00000000-0000-0000-0000-000000000099', activeOrganizationId: null, expiresAt: new Date(Date.now() + 60_000).toISOString() },
  })
  // Empty memberships in store for this check
  memDb.store.memberships.length = 0
  const noOrgRec = createRecorder()
  await dashboardHandler(
    {
      method: 'GET',
      query: {},
      headers: { cookie: `better-auth.session_token=${unprovisionedToken}` },
    },
    noOrgRec.response
  )
  assert.equal(noOrgRec.result.statusCode, 403)
  assert.equal(noOrgRec.result.body.error.code, 'NO_ORGANIZATION_ACCESS')

  // Expired session returns 401 UNAUTHENTICATED
  const sessionEntry = neonAuth.sessionsByToken.get(validToken)
  sessionEntry.session.expiresAt = new Date(Date.now() - 60_000).toISOString()
  const expiredRec = createRecorder()
  await dashboardHandler(
    {
      method: 'GET',
      query: {},
      headers: { cookie: validCookie },
    },
    expiredRec.response
  )
  assert.equal(expiredRec.result.statusCode, 401)
  assert.equal(expiredRec.result.body.error.code, 'UNAUTHENTICATED')
})

test('formatAuthErrorMessage maps non-credential errors accurately without blaming password', () => {
  assert.equal(
    formatAuthErrorMessage('login', { status: 403, code: 'EMAIL_NOT_VERIFIED' }),
    'Please verify your email address before signing in.'
  )
  assert.equal(
    formatAuthErrorMessage('login', { status: 401, code: 'SESSION_EXPIRED' }),
    'Your session could not be verified or has expired. Please sign in again.'
  )
  assert.equal(
    formatAuthErrorMessage('login', { status: 401, code: 'bad_jwt' }),
    'Your session could not be verified or has expired. Please sign in again.'
  )
  assert.equal(
    formatAuthErrorMessage('signup', { status: 422, code: 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL' }),
    'An account already exists for this email. Sign in instead.'
  )
  assert.equal(
    formatAuthErrorMessage('login', { status: 503, code: 'AUTH_UPSTREAM_UNAVAILABLE' }),
    'Authentication service is temporarily unavailable. Please try again.'
  )
})
