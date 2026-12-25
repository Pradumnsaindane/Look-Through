import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

let vite
let scrapeWebResearch
let WebResearchError
let _clearWebResearchInFlightForTests
let OrgScopedResearchCache

before(async () => {
  vite = await createServer({
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: 'custom',
    logLevel: 'error',
  })
  const client = await vite.ssrLoadModule('/src/server/modules/webResearch/contextDevClient.ts')
  const cache = await vite.ssrLoadModule('/src/server/modules/webResearch/cache.ts')
  scrapeWebResearch = client.scrapeWebResearch
  WebResearchError = client.WebResearchError
  _clearWebResearchInFlightForTests = client._clearWebResearchInFlightForTests
  OrgScopedResearchCache = cache.OrgScopedResearchCache
})

after(async () => {
  if (vite) await vite.close()
})

const ORG = 'org-1'
const OTHER_ORG = 'org-2'
const URL = 'https://93.184.216.34/test'

function jsonResponse(body, init = {}) {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' }, ...init })
}

test('returns normalized markdown result on success and sends expected request', async () => {
  const cache = new OrgScopedResearchCache()
  let seen
  const fetchImpl = async (input, init) => {
    seen = { input, init }
    return jsonResponse({
      url: URL,
      markdown: { requested: true, success: true, data: '# Example Domain' },
      metadata: { title: 'Example Domain' },
      cache_metadata: { status: 'miss', age_ms: 0 },
    })
  }
  const result = await scrapeWebResearch({ url: URL, organizationId: ORG, fetchImpl, env: { CONTEXT_DEV_API_KEY: 'secret-key' }, cache })
  assert.equal(result.ok, true)
  assert.equal(result.status, 'complete')
  assert.equal(result.markdown.data, '# Example Domain')
  assert.equal(result.metadata.title, 'Example Domain')
  assert.equal(seen.init.method, 'POST')
  assert.equal(seen.init.headers.Authorization, 'Bearer secret-key')
  const body = JSON.parse(seen.init.body)
  assert.equal(body.url, URL)
  assert.deepEqual(body.formats, { markdown: true })
  assert.deepEqual(body.sharedParams, { theme: 'light', dismissPopups: true, settleAnimations: true, mainContentOnly: true, includeFrames: true })
  assert.equal(body.zdr, 'enabled')
  assert.equal(body.maxAgeMs, 86400000)
  assert.equal(body.timeoutOpts.milliseconds, 60000)
})

test('fails clearly when API key is missing', async () => {
  const cache = new OrgScopedResearchCache()
  await assert.rejects(
    () => scrapeWebResearch({ url: URL, organizationId: ORG, fetchImpl: async () => { throw new Error('should not fetch') }, env: {}, cache }),
    (err) => err instanceof WebResearchError && err.code === 'CONTEXT_DEV_NOT_CONFIGURED'
  )
})

test('blocks unsafe URLs before calling fetch', async () => {
  const cache = new OrgScopedResearchCache()
  await assert.rejects(
    () => scrapeWebResearch({ url: 'http://127.0.0.1/private', organizationId: ORG, fetchImpl: async () => { throw new Error('should not fetch') }, env: { CONTEXT_DEV_API_KEY: 'k' }, cache }),
    (err) => err instanceof WebResearchError && err.code === 'URL_NOT_ALLOWED'
  )
})

test('maps 401 auth failure', async () => {
  const cache = new OrgScopedResearchCache()
  const fetchImpl = async () => jsonResponse({ error_code: 'NOT_FOUND', message: 'Invalid key' }, { status: 401 })
  await assert.rejects(
    () => scrapeWebResearch({ url: URL, organizationId: ORG, fetchImpl, env: { CONTEXT_DEV_API_KEY: 'k' }, cache }),
    (err) => err instanceof WebResearchError && err.code === 'CONTEXT_DEV_AUTH_FAILED'
  )
})

test('retries once on 429 and respects Retry-After', async () => {
  const cache = new OrgScopedResearchCache()
  let calls = 0
  const sleeps = []
  const fetchImpl = async () => {
    calls++
    if (calls === 1) return jsonResponse({ error_code: 'RATE_LIMITED', message: 'slow down' }, { status: 429, headers: { 'content-type': 'application/json', 'retry-after': '1' } })
    return jsonResponse({ url: URL, markdown: { requested: true, success: true, data: '# OK' } })
  }
  const result = await scrapeWebResearch({ url: URL, organizationId: ORG, fetchImpl, env: { CONTEXT_DEV_API_KEY: 'k' }, cache, sleepImpl: async (ms) => { sleeps.push(ms) } })
  assert.equal(calls, 2)
  assert.deepEqual(sleeps, [1000])
  assert.equal(result.ok, true)
})

test('retries once on 500 then returns error when still failing', async () => {
  const cache = new OrgScopedResearchCache()
  let calls = 0
  const fetchImpl = async () => { calls++; return jsonResponse({ error_code: 'INTERNAL', message: 'boom' }, { status: 500 }) }
  await assert.rejects(
    () => scrapeWebResearch({ url: URL, organizationId: ORG, fetchImpl, env: { CONTEXT_DEV_API_KEY: 'k' }, cache, sleepImpl: async () => {} }),
    (err) => err instanceof WebResearchError && err.code === 'CONTEXT_DEV_UPSTREAM'
  )
  assert.equal(calls, 2)
})

test('does not retry on 400 validation error', async () => {
  const cache = new OrgScopedResearchCache()
  let calls = 0
  const fetchImpl = async () => { calls++; return jsonResponse({ error_code: 'INVALID_REQUEST', message: 'bad' }, { status: 400 }) }
  await assert.rejects(
    () => scrapeWebResearch({ url: URL, organizationId: ORG, fetchImpl, env: { CONTEXT_DEV_API_KEY: 'k' }, cache, sleepImpl: async () => {} }),
    (err) => err instanceof WebResearchError && err.code === 'CONTEXT_DEV_BAD_REQUEST'
  )
  assert.equal(calls, 1)
})

test('surfaces ZDR unavailable and does not silently disable', async () => {
  const cache = new OrgScopedResearchCache()
  let calls = 0
  const fetchImpl = async (_input, init) => {
    calls++
    const body = JSON.parse(init.body)
    assert.equal(body.zdr, 'enabled')
    return jsonResponse({ error_code: 'ZDR_NOT_ENABLED', message: 'ZDR not enabled' }, { status: 403 })
  }
  await assert.rejects(
    () => scrapeWebResearch({ url: URL, organizationId: ORG, fetchImpl, env: { CONTEXT_DEV_API_KEY: 'k' }, cache }),
    (err) => err instanceof WebResearchError && err.code === 'ZDR_UNAVAILABLE'
  )
  assert.equal(calls, 1)
})

test('handles partial/failed markdown output in a 200 response and does not cache it (H2)', async () => {
  const cache = new OrgScopedResearchCache()
  let calls = 0
  const fetchImpl = async () => {
    calls++
    return jsonResponse({ url: URL, markdown: { requested: true, success: false, data: null, error_code: 'REQUEST_TIMEOUT', message: 'Not ready' } })
  }
  const result = await scrapeWebResearch({ url: URL, organizationId: ORG, fetchImpl, env: { CONTEXT_DEV_API_KEY: 'k' }, cache })
  assert.equal(result.ok, false)
  assert.equal(result.status, 'failed')
  assert.equal(result.markdown.success, false)
  assert.equal(result.markdown.errorCode, 'REQUEST_TIMEOUT')
  const again = await scrapeWebResearch({ url: URL, organizationId: ORG, fetchImpl, env: { CONTEXT_DEV_API_KEY: 'k' }, cache })
  assert.equal(again.ok, false)
  assert.equal(calls, 2)
})

test('handles empty markdown as no readable content and does not cache it (H2)', async () => {
  const cache = new OrgScopedResearchCache()
  let calls = 0
  const fetchImpl = async () => { calls++; return jsonResponse({ url: URL, markdown: { requested: true, success: true, data: '   ' } }) }
  const result = await scrapeWebResearch({ url: URL, organizationId: ORG, fetchImpl, env: { CONTEXT_DEV_API_KEY: 'k' }, cache })
  assert.equal(result.ok, false)
  assert.equal(result.markdown.data, null)
  const second = await scrapeWebResearch({ url: URL, organizationId: ORG, fetchImpl, env: { CONTEXT_DEV_API_KEY: 'k' }, cache })
  assert.equal(second.ok, false)
  assert.equal(calls, 2)
})

test('handles malformed/non-json response', async () => {
  const cache = new OrgScopedResearchCache()
  const fetchImpl = async () => new Response('<html>oops</html>', { status: 200, headers: { 'content-type': 'text/html' } })
  await assert.rejects(
    () => scrapeWebResearch({ url: URL, organizationId: ORG, fetchImpl, env: { CONTEXT_DEV_API_KEY: 'k' }, cache }),
    (err) => err instanceof WebResearchError && err.code === 'CONTEXT_DEV_INVALID_RESPONSE'
  )
})

test('cache is organization-scoped and does not cross tenants', async () => {
  const cache = new OrgScopedResearchCache()
  let calls = 0
  const fetchImpl = async () => { calls++; return jsonResponse({ url: URL, markdown: { requested: true, success: true, data: '# OK' } }) }
  const a = await scrapeWebResearch({ url: URL, organizationId: ORG, fetchImpl, env: { CONTEXT_DEV_API_KEY: 'k' }, cache })
  const b = await scrapeWebResearch({ url: URL, organizationId: ORG, fetchImpl, env: { CONTEXT_DEV_API_KEY: 'k' }, cache })
  const c = await scrapeWebResearch({ url: URL, organizationId: OTHER_ORG, fetchImpl, env: { CONTEXT_DEV_API_KEY: 'k' }, cache })
  assert.equal(a.cache.hit, false)
  assert.equal(b.cache.hit, true)
  assert.equal(c.cache.hit, false)
  assert.equal(calls, 2)
})

test('does not retry on 408 when total deadline has no remaining budget (H3)', async () => {
  _clearWebResearchInFlightForTests()
  const cache = new OrgScopedResearchCache()
  let calls = 0
  let now = 0
  const fetchImpl = async () => {
    calls++
    now += 54_500 // consume almost all deadline during the attempt
    return jsonResponse({ error_code: 'REQUEST_TIMEOUT', message: 'timeout' }, { status: 408 })
  }
  await assert.rejects(
    () => scrapeWebResearch({ url: 'https://93.184.216.34/h3-budget', organizationId: ORG, fetchImpl, env: { CONTEXT_DEV_API_KEY: 'k' }, cache, sleepImpl: async () => { throw new Error('should not sleep') }, now: () => now, maxTotalMs: 55_000 }),
    (err) => err instanceof WebResearchError && err.code === 'CONTEXT_DEV_TIMEOUT'
  )
  assert.equal(calls, 1)
})

test('retries 408 when deadline allows (H3 consistency)', async () => {
  _clearWebResearchInFlightForTests()
  const cache = new OrgScopedResearchCache()
  let calls = 0
  let now = 0
  const sleeps = []
  const fetchImpl = async () => {
    calls++
    if (calls === 1) return jsonResponse({ error_code: 'REQUEST_TIMEOUT', message: 'timeout' }, { status: 408 })
    return jsonResponse({ url: 'https://93.184.216.34/h3-retry', markdown: { requested: true, success: true, data: '# OK' } })
  }
  const result = await scrapeWebResearch({ url: 'https://93.184.216.34/h3-retry', organizationId: ORG, fetchImpl, env: { CONTEXT_DEV_API_KEY: 'k' }, cache, sleepImpl: async (ms) => { sleeps.push(ms); now += ms }, now: () => now, maxTotalMs: 55_000 })
  assert.equal(result.ok, true)
  assert.equal(calls, 2)
  assert.deepEqual(sleeps, [500])
})

test('does not wait for Retry-After beyond remaining deadline (H3)', async () => {
  _clearWebResearchInFlightForTests()
  const cache = new OrgScopedResearchCache()
  let calls = 0
  let now = 0
  const fetchImpl = async () => {
    calls++
    now += 54_000
    return jsonResponse({ error_code: 'RATE_LIMITED', message: 'slow down' }, { status: 429, headers: { 'content-type': 'application/json', 'retry-after': '10' } })
  }
  await assert.rejects(
    () => scrapeWebResearch({ url: 'https://93.184.216.34/h3-retry-after', organizationId: ORG, fetchImpl, env: { CONTEXT_DEV_API_KEY: 'k' }, cache, sleepImpl: async () => { throw new Error('should not sleep') }, now: () => now, maxTotalMs: 55_000 }),
    (err) => err instanceof WebResearchError && (err.code === 'CONTEXT_DEV_RATE_LIMITED' || err.code === 'CONTEXT_DEV_TIMEOUT')
  )
  assert.equal(calls, 1)
})

test('dedupes concurrent identical requests (M1) and isolates orgs', async () => {
  _clearWebResearchInFlightForTests()
  const cache = new OrgScopedResearchCache()
  let calls = 0
  let release
  const gate = new Promise((r) => { release = r })
  const fetchImpl = async () => {
    calls++
    await gate
    return jsonResponse({ url: URL, markdown: { requested: true, success: true, data: '# OK' } })
  }
  const p1 = scrapeWebResearch({ url: URL, organizationId: ORG, fetchImpl, env: { CONTEXT_DEV_API_KEY: 'k' }, cache })
  const p2 = scrapeWebResearch({ url: URL, organizationId: ORG, fetchImpl, env: { CONTEXT_DEV_API_KEY: 'k' }, cache })
  const p3 = scrapeWebResearch({ url: URL, organizationId: OTHER_ORG, fetchImpl, env: { CONTEXT_DEV_API_KEY: 'k' }, cache })
  release()
  const [a, b, c] = await Promise.all([p1, p2, p3])
  assert.equal(a.markdown.data, '# OK')
  assert.equal(b.markdown.data, '# OK')
  assert.equal(c.markdown.data, '# OK')
  assert.equal(calls, 2) // same org deduped, different org separate
})

test('rejected in-flight request does not poison future attempts (M1)', async () => {
  _clearWebResearchInFlightForTests()
  const cache = new OrgScopedResearchCache()
  let calls = 0
  const fetchImpl = async () => {
    calls++
    if (calls <= 2) return jsonResponse({ error_code: 'INTERNAL', message: 'boom' }, { status: 500 })
    return jsonResponse({ url: URL, markdown: { requested: true, success: true, data: '# OK' } })
  }
  await assert.rejects(() => scrapeWebResearch({ url: URL, organizationId: ORG, fetchImpl, env: { CONTEXT_DEV_API_KEY: 'k' }, cache, sleepImpl: async () => {} }))
  const result = await scrapeWebResearch({ url: URL, organizationId: ORG, fetchImpl, env: { CONTEXT_DEV_API_KEY: 'k' }, cache, sleepImpl: async () => {} })
  assert.equal(result.ok, true)
  assert.equal(calls, 3) // 2 for first (retry then fail) + 1 for second success
})

test('rejects oversized response body (M2)', async () => {
  const cache = new OrgScopedResearchCache()
  const big = 'a'.repeat(2_000_100)
  const fetchImpl = async () => new Response(big, { status: 200, headers: { 'content-type': 'application/json' } })
  await assert.rejects(
    () => scrapeWebResearch({ url: URL, organizationId: ORG, fetchImpl, env: { CONTEXT_DEV_API_KEY: 'k' }, cache }),
    (err) => err instanceof WebResearchError && err.code === 'CONTEXT_DEV_RESPONSE_TOO_LARGE'
  )
})

test('rejects oversized markdown payload (M2)', async () => {
  const cache = new OrgScopedResearchCache()
  const hugeMd = '# Big\n' + 'x'.repeat(200_500)
  const fetchImpl = async () => jsonResponse({ url: URL, markdown: { requested: true, success: true, data: hugeMd } })
  await assert.rejects(
    () => scrapeWebResearch({ url: URL, organizationId: ORG, fetchImpl, env: { CONTEXT_DEV_API_KEY: 'k' }, cache }),
    (err) => err instanceof WebResearchError && err.code === 'CONTEXT_DEV_RESPONSE_TOO_LARGE'
  )
})
