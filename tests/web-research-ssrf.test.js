import test from 'node:test'
import assert from 'node:assert/strict'

import { validatePublicHttpUrl, assertSafePublicUrl, isPrivateIp } from '../src/server/modules/webResearch/ssrf.ts'

test('accepts a valid public https URL', () => {
  const result = validatePublicHttpUrl('https://example.com/path?q=1')
  assert.equal(result.ok, true)
  if (result.ok) assert.equal(result.url.hostname, 'example.com')
})

test('rejects non-http protocols', () => {
  const result = validatePublicHttpUrl('file:///etc/passwd')
  assert.equal(result.ok, false)
})

test('rejects localhost and loopback hosts', async () => {
  assert.equal(validatePublicHttpUrl('http://localhost/admin').ok, false)
  assert.equal(validatePublicHttpUrl('http://127.0.0.1:8080/').ok, false)
  await assert.rejects(() => assertSafePublicUrl('http://127.0.0.1/'), /not allowed/i)
})

test('rejects private and link-local IP literals', async () => {
  for (const url of [
    'http://10.0.0.5/',
    'http://172.16.0.1/',
    'http://192.168.1.2/',
    'http://169.254.169.254/latest/meta-data/',
    'http://[::1]/',
    'http://[fe80::1]/',
  ]) {
    await assert.rejects(() => assertSafePublicUrl(url), (err) => err && err.code === 'URL_NOT_ALLOWED')
  }
})

test('detects private ipv4 ranges', () => {
  assert.equal(isPrivateIp('10.1.2.3'), true)
  assert.equal(isPrivateIp('172.20.0.1'), true)
  assert.equal(isPrivateIp('192.168.0.10'), true)
  assert.equal(isPrivateIp('169.254.169.254'), true)
  assert.equal(isPrivateIp('8.8.8.8'), false)
})

test('rejects malformed URLs and embedded credentials', () => {
  assert.equal(validatePublicHttpUrl('not a url').ok, false)
  assert.equal(validatePublicHttpUrl('https://user:pass@example.com').ok, false)
  assert.equal(validatePublicHttpUrl('').ok, false)
})

test('accepts public IPv6 literal and rejects private/loopback/mapped IPv6 literals (H1)', async () => {
  const publicResult = validatePublicHttpUrl('https://[2606:4700:4700::1111]/path?q=1')
  assert.equal(publicResult.ok, true)
  const safe = await assertSafePublicUrl('https://[2606:4700:4700::1111]/path?q=1', async () => {
    throw new Error('DNS should not be called for IP literals')
  })
  assert.equal(safe.url.hostname, '[2606:4700:4700::1111]')

  for (const bad of ['http://[::1]/', 'http://[fd00::1]/', 'http://[fe80::2]/', 'http://[::ffff:127.0.0.1]/']) {
    assert.equal(validatePublicHttpUrl(bad).ok, false)
    await assert.rejects(() => assertSafePublicUrl(bad), (err) => err && err.code === 'URL_NOT_ALLOWED')
  }
})

test('rejects hostname resolving to private IPv4 address (mocked DNS)', async () => {
  await assert.rejects(
    () => assertSafePublicUrl('https://public.example/path', async () => [{ address: '10.0.0.8', family: 4 }]),
    (err) => err && err.code === 'URL_NOT_ALLOWED'
  )
})

test('rejects mixed public/private DNS records (mocked DNS)', async () => {
  await assert.rejects(
    () => assertSafePublicUrl('https://public.example/path', async () => [
      { address: '93.184.216.34', family: 4 },
      { address: '127.0.0.1', family: 4 },
    ]),
    (err) => err && err.code === 'URL_NOT_ALLOWED'
  )
})

test('accepts public hostname when DNS resolves to public addresses only (mocked DNS)', async () => {
  const safe = await assertSafePublicUrl('https://public.example/path', async () => [
    { address: '93.184.216.34', family: 4 },
    { address: '2606:2800:220:1:248:1893:25c8:1946', family: 6 },
  ])
  assert.equal(safe.normalized, 'https://public.example/path')
})
