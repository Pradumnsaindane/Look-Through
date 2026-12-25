import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

let vite
let handleWebResearch
let _clearWebResearchRateLimitForTests

before(async () => {
  vite = await createServer({
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: 'custom',
    logLevel: 'error',
  })
  const module = await vite.ssrLoadModule('/api/web-research.ts')
  handleWebResearch = module.handleWebResearch
  _clearWebResearchRateLimitForTests = module._clearWebResearchRateLimitForTests
})

after(async () => {
  if (vite) await vite.close()
})

class AuthError extends Error {
  constructor(status, code, message) { super(message); this.name='AuthError'; this.status=status; this.code=code }
}

function createRes() {
  return {
    statusCode: 0,
    body: null,
    headers: {},
    status(code) { this.statusCode = code; return this },
    json(body) { this.body = body; return this },
    setHeader(name, value) { this.headers[name.toLowerCase()] = value },
  }
}

const context = { userId: 'user-1', organizationId: 'org-1', roles: ['Owner'], permissions: ['ai.read'] }

test('rejects non-POST', async () => {
  _clearWebResearchRateLimitForTests()
  const res = createRes()
  let scrapeCalls = 0
  await handleWebResearch({ method: 'GET', body: {} }, res, {
    requireOrganizationContext: async () => context,
    requirePermission: () => {},
    getWebResearchCachedResult: () => null,
    scrapeWebResearch: async () => { scrapeCalls++; return null },
  })
  assert.equal(res.statusCode, 405)
  assert.equal(scrapeCalls, 0)
})

test('rejects unauthenticated request and never calls scrape', async () => {
  _clearWebResearchRateLimitForTests()
  const res = createRes()
  let scrapeCalls = 0
  await handleWebResearch({ method: 'POST', body: { url: 'https://example.com' } }, res, {
    requireOrganizationContext: async () => { throw new AuthError(401, 'UNAUTHENTICATED', 'Sign in to continue.') },
    requirePermission: () => {},
    getWebResearchCachedResult: () => { throw new Error('should not check cache before auth') },
    scrapeWebResearch: async () => { scrapeCalls++; return null },
  })
  assert.equal(res.statusCode, 401)
  assert.equal(scrapeCalls, 0)
})

test('rejects missing org context / forbidden org and never calls scrape', async () => {
  _clearWebResearchRateLimitForTests()
  const res = createRes()
  let scrapeCalls = 0
  await handleWebResearch({ method: 'POST', body: { url: 'https://example.com' } }, res, {
    requireOrganizationContext: async () => { throw new AuthError(403, 'NO_ORGANIZATION_ACCESS', 'No org') },
    requirePermission: () => {},
    getWebResearchCachedResult: () => null,
    scrapeWebResearch: async () => { scrapeCalls++; return null },
  })
  assert.equal(res.statusCode, 403)
  assert.equal(scrapeCalls, 0)
})

test('rejects missing ai.read permission and never calls scrape', async () => {
  _clearWebResearchRateLimitForTests()
  const res = createRes()
  let scrapeCalls = 0
  await handleWebResearch({ method: 'POST', body: { url: 'https://example.com' } }, res, {
    requireOrganizationContext: async () => context,
    requirePermission: () => { throw new AuthError(403, 'FORBIDDEN', 'No permission') },
    getWebResearchCachedResult: () => null,
    scrapeWebResearch: async () => { scrapeCalls++; return null },
  })
  assert.equal(res.statusCode, 403)
  assert.equal(scrapeCalls, 0)
})

test('rejects invalid/missing/non-string URLs', async () => {
  _clearWebResearchRateLimitForTests()
  for (const body of [{}, { url: '' }, { url: 123 }, { url: null }, { url: ['https://x.com'] }]) {
    const res = createRes()
    let scrapeCalls = 0
    await handleWebResearch({ method: 'POST', body }, res, {
      requireOrganizationContext: async () => context,
      requirePermission: () => {},
      getWebResearchCachedResult: () => null,
      scrapeWebResearch: async () => { scrapeCalls++; return null },
    })
    assert.equal(res.statusCode, 422)
    assert.equal(scrapeCalls, 0)
  }
})

test('uses org identity from authenticated context only and ignores body org/user fields', async () => {
  _clearWebResearchRateLimitForTests()
  const res = createRes()
  let seen
  await handleWebResearch({ method: 'POST', body: { url: 'https://example.com', organizationId: 'evil-org', userId: 'evil-user' } }, res, {
    requireOrganizationContext: async () => ({ ...context, organizationId: 'org-from-session', userId: 'user-from-session' }),
    requirePermission: () => {},
    getWebResearchCachedResult: () => null,
    scrapeWebResearch: async (input) => { seen = input; return { ok: true, status: 'complete', sourceUrl: input.url, finalUrl: input.url, requestedAt: new Date().toISOString(), markdown: { requested: true, success: true, data: '# x', errorCode: null, message: null }, metadata: { title: null }, cache: { hit: false, ageMs: null }, warnings: [] } },
  })
  assert.equal(res.statusCode, 200)
  assert.equal(seen.organizationId, 'org-from-session')
  assert.equal(seen.url, 'https://example.com')
})

test('rate limited request does not invoke scrape', async () => {
  _clearWebResearchRateLimitForTests()
  let scrapeCalls = 0
  const deps = {
    requireOrganizationContext: async () => context,
    requirePermission: () => {},
    getWebResearchCachedResult: () => null,
    scrapeWebResearch: async () => { scrapeCalls++; return { ok: true, status: 'complete', sourceUrl: 'https://example.com', finalUrl: 'https://example.com', requestedAt: new Date().toISOString(), markdown: { requested: true, success: true, data: '# x', errorCode: null, message: null }, metadata: { title: null }, cache: { hit: false, ageMs: null }, warnings: [] } },
  }
  for (let i = 0; i < 8; i++) {
    const res = createRes()
    await handleWebResearch({ method: 'POST', body: { url: `https://example.com/${i}` } }, res, deps)
    assert.equal(res.statusCode, 200)
  }
  const limited = createRes()
  await handleWebResearch({ method: 'POST', body: { url: 'https://example.com/9' } }, limited, deps)
  assert.equal(limited.statusCode, 429)
  assert.equal(scrapeCalls, 8)
})

test('cache hit does not consume rate-limit quota or call scrape', async () => {
  _clearWebResearchRateLimitForTests()
  let scrapeCalls = 0
  const deps = {
    requireOrganizationContext: async () => context,
    requirePermission: () => {},
    getWebResearchCachedResult: () => ({ ok: true, status: 'complete', sourceUrl: 'https://example.com', finalUrl: 'https://example.com', requestedAt: new Date().toISOString(), markdown: { requested: true, success: true, data: '# cached', errorCode: null, message: null }, metadata: { title: null }, cache: { hit: true, ageMs: 1 }, warnings: [] }),
    scrapeWebResearch: async () => { scrapeCalls++; return null },
  }
  for (let i = 0; i < 10; i++) {
    const res = createRes()
    await handleWebResearch({ method: 'POST', body: { url: 'https://example.com' } }, res, deps)
    assert.equal(res.statusCode, 200)
  }
  assert.equal(scrapeCalls, 0)
})
