import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import React from 'react'
import { renderToString } from 'react-dom/server'

let vite
let modules
let originalInsert
let databaseUrl

function responseRecorder() {
  const result = { statusCode: 200, body: undefined }
  return {
    result,
    response: {
      status(code) { result.statusCode = code; return this },
      json(body) { result.body = body; return this },
      setHeader() {},
    },
  }
}

function request(body = {}) {
  return {
    method: 'POST',
    body,
    headers: { host: 'lookthrough.test', origin: 'https://lookthrough.test', 'content-type': 'application/json' },
  }
}

before(async () => {
  process.env.DATABASE_URL ||= 'postgresql://test:test@localhost:5432/test'
  databaseUrl = process.env.DATABASE_URL
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' })
  modules = {
    contact: (await vite.ssrLoadModule('/api/contact.ts')).default,
    db: (await vite.ssrLoadModule('/src/server/persistence/drizzle.ts')).db,
    pricing: (await vite.ssrLoadModule('/src/components/landing/PricingSection.tsx')).PricingSection,
    faq: (await vite.ssrLoadModule('/src/components/landing/FaqSection.tsx')).FaqSection,
    industry: (await vite.ssrLoadModule('/src/components/landing/IndustrySection.tsx')).IndustrySection,
    contactSection: await vite.ssrLoadModule('/src/components/landing/ContactSection.tsx'),
    hero: (await vite.ssrLoadModule('/src/components/landing/HeroSection.tsx')).HeroSection,
  }
  originalInsert = modules.db.insert
})

after(async () => {
  modules.db.insert = originalInsert
  process.env.DATABASE_URL = databaseUrl
  if (vite) await vite.close()
})

function installInsertMock() {
  let captured
  modules.db.insert = () => ({
    values(payload) {
      captured = payload
      return { returning: async () => [{ id: 'prismo-waitlist-ref' }] }
    },
  })
  return () => captured
}

test('hero renders the Look Through headline, dashboard and rating row', () => {
  const html = renderToString(React.createElement(modules.hero))
  assert.match(html, /Task Management Made/)
  assert.match(html, /Simple and Powerful/)
  assert.match(html, /Join Waitlist/)
  assert.match(html, /4\.9 rating/)
  assert.match(html, /PER-08/)
  assert.match(html, /Making Look Through/)
  assert.doesNotMatch(html, /Prisma/)
})

test('pricing shows Basic $10, Pro $25, Enterprise $39 per member / month with a billing switch', () => {
  const html = renderToString(React.createElement(modules.pricing))
  for (const price of ['$10', '$25', '$39']) assert.match(html, new RegExp(price.replace('$', '\\$')))
  assert.match(html, /per member \/ month/)
  assert.match(html, /Billed Monthly/)
  assert.match(html, /Billed yearly/)
  assert.match(html, /Get Started/)
  assert.match(html, /Start 7-day free trial/)
  assert.match(html, /Get 50% off/)
  assert.match(html, /Free 7 days trial/)
  assert.match(html, /No credit card required/)
})

test('FAQ renders all ten reference questions with the first answer expanded', () => {
  const html = renderToString(React.createElement(modules.faq))
  for (const q of [
    'What is Look Through?', 'How can I track team progress?', 'How does Look Through improve productivity?',
    'Can I manage multiple projects at once?', 'Is Look Through easy to use?', 'Does Look Through offer task automation?',
    'Can I integrate Look Through with other tools?', 'Is there a mobile version of Look Through?',
    'Is Look Through suitable for small teams?', 'How secure is Look Through?',
  ]) assert.match(html, new RegExp(q.replace(/[?]/g, '\\?')), q)
  assert.match(html, /connected workspace for teams/)
})

test('industry tabs default to Marketing insights with all five sectors present', () => {
  const html = renderToString(React.createElement(modules.industry))
  for (const label of ['Marketing', 'Management', 'Sales', 'Design', 'Development']) assert.match(html, new RegExp(label))
  assert.match(html, /Marketing Insights for Better Results/)
  assert.match(html, /70% Increase in Engagement/)
  assert.match(html, /50% Higher ROI/)
})

test('contact validation rejects bad email, short message and short name, accepts valid input', () => {
  const { validateContact } = modules.contactSection
  const valid = { name: 'Ada Lovelace', subject: 'Hello', email: 'ada@example.com', message: 'We would like to evaluate Look Through for our teams.', website: '' }
  assert.deepEqual(validateContact(valid), {})
  assert.match(validateContact({ ...valid, email: 'not-an-email' }).email, /valid/i)
  assert.match(validateContact({ ...valid, message: 'too short' }).message, /20/)
  assert.match(validateContact({ ...valid, name: 'A' }).name, /2 characters/)
})

test('waitlist topic is accepted by the contact endpoint and stored', async () => {
  const captured = installInsertMock()
  const result = responseRecorder()
  await modules.contact(request({
    name: 'Grace Hopper',
    email: 'grace@example.com',
    topic: 'waitlist',
    message: 'Please add me to the Look Through waitlist for early access to Look Through task management.',
  }), result.response)
  assert.equal(result.result.statusCode, 201)
  assert.equal(result.result.body.ok, true)
  assert.equal(captured().topic, 'waitlist')
})

test('waitlist submission with an invalid email is rejected before storage', async () => {
  const captured = installInsertMock()
  const result = responseRecorder()
  await modules.contact(request({
    name: 'Grace Hopper',
    email: 'not-an-email',
    topic: 'waitlist',
    message: 'Please add me to the Look Through waitlist for early access to Look Through task management.',
  }), result.response)
  assert.equal(result.result.statusCode, 422)
  assert.equal(result.result.body.error.code, 'VALIDATION_ERROR')
  assert.equal(captured(), undefined)
})

test('waitlist submission reports an unconfigured inbox instead of fake success', async () => {
  const captured = installInsertMock()
  delete process.env.DATABASE_URL
  try {
    const result = responseRecorder()
    await modules.contact(request({
      name: 'Grace Hopper',
      email: 'grace@example.com',
      topic: 'waitlist',
      message: 'Please add me to the Look Through waitlist for early access to Look Through task management.',
    }), result.response)
    assert.equal(result.result.statusCode, 503)
    assert.match(result.result.body.error.message, /nothing was sent/i)
    assert.equal(captured(), undefined)
  } finally {
    process.env.DATABASE_URL = databaseUrl
  }
})
