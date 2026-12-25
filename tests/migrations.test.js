import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { listMigrations, migrationsDir } from '../scripts/migrate.mjs'

test('migrations are discovered in a stable, ordered, complete sequence', () => {
  const files = listMigrations()
  assert.ok(files.length >= 6)
  assert.deepEqual(files, [...files].sort())
  assert.equal(files[0], '0001_foundation.sql')
  assert.ok(files.includes('0005_contact_submissions.sql'))
})

test('permission seed runs after the migration that creates the permissions table', () => {
  const files = listMigrations()
  const creator = files.find((file) => /create table if not exists permissions/i.test(readFileSync(join(migrationsDir, file), 'utf8')))
  assert.ok(creator)
  assert.ok(files.indexOf('0003_seed_authorization_permissions.sql') > files.indexOf(creator))
})

test('migrations are idempotent (no bare CREATE TABLE) so re-running is safe', () => {
  for (const file of listMigrations()) {
    const sql = readFileSync(join(migrationsDir, file), 'utf8')
    assert.doesNotMatch(sql, /create table (?!if not exists)/i, `${file} has a non-idempotent CREATE TABLE`)
  }
})

test('0006 reconciles legacy memberships schema safely and 0007 seeds all policy permissions', () => {
  const files = listMigrations()
  const idx0005 = files.indexOf('0005_contact_submissions.sql')
  const idx0006 = files.indexOf('0006_reconcile_memberships_schema.sql')
  const idx0007 = files.indexOf('0007_seed_complete_permissions.sql')
  assert.ok(idx0006 > idx0005)
  assert.ok(idx0007 > idx0006)

  const sql0006 = readFileSync(join(migrationsDir, '0006_reconcile_memberships_schema.sql'), 'utf8')
  assert.match(sql0006, /raise exception 'Cannot reconcile memberships: unmappable legacy role "%"'/i)
  assert.match(sql0006, /add primary key \(id\)/i)
  assert.match(sql0006, /unique \(organization_id, user_id\)/i)
  assert.match(sql0006, /memberships_user_id_idx/i)

  const sql0007 = readFileSync(join(migrationsDir, '0007_seed_complete_permissions.sql'), 'utf8')
  for (const key of ['tasks.read', 'tasks.create', 'tasks.update', 'tasks.delete', 'deals.read', 'invoices.read', 'expenses.approve', 'settings.manage']) {
    assert.ok(sql0007.includes(`'${key}'`), `0007 missing permission ${key}`)
  }
  assert.match(sql0007, /has_existing_grants/i)
})

test('0008 adds automation tables, dedupe indexes and RBAC permission seeds after 0007', () => {
  const files = listMigrations()
  const idx0007 = files.indexOf('0007_seed_complete_permissions.sql')
  const idx0008 = files.indexOf('0008_automation_dashboard.sql')
  assert.ok(idx0007 >= 0)
  assert.ok(idx0008 > idx0007)

  const sql = readFileSync(join(migrationsDir, '0008_automation_dashboard.sql'), 'utf8')
  for (const table of [
    'automations',
    'automation_versions',
    'automation_triggers',
    'automation_executions',
    'automation_execution_steps',
    'automation_integrations',
  ]) {
    assert.match(sql, new RegExp(`create table if not exists ${table}\\b`, 'i'), `0008 missing table ${table}`)
  }
  assert.match(sql, /create unique index if not exists automation_executions_dedupe_idx/i)
  assert.match(sql, /create unique index if not exists automation_executions_retry_unique_idx/i)
  for (const permission of [
    'automations.read',
    'automations.create',
    'automations.update',
    'automations.activate',
    'automations.execute',
    'automations.delete',
  ]) {
    assert.ok(sql.includes(`'${permission}'`), `0008 missing permission ${permission}`)
  }
  for (const role of ['Owner', 'Admin', 'Manager', 'Employee', 'Viewer']) {
    assert.ok(sql.includes(`'${role}'`), `0008 missing role seed ${role}`)
  }
  assert.match(sql, /credential_ref text/)
})

test('migrate.mjs wraps each migration in a transaction and only records applied on commit', () => {
  const runnerSource = readFileSync(join(migrationsDir, '..', 'scripts', 'migrate.mjs'), 'utf8')
  assert.match(runnerSource, /await client\.query\('begin'\)/)
  assert.match(runnerSource, /insert into schema_migrations \(filename\) values \(\$1\)/)
  assert.match(runnerSource, /await client\.query\('commit'\)/)
  assert.match(runnerSource, /await client\.query\('rollback'\)/)
})
