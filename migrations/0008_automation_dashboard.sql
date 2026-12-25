-- Automation Dashboard schema and RBAC permissions.
-- Forward-only and idempotent: safe to run once after 0007 on existing databases.

create table if not exists automations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  name text not null,
  description text not null default '',
  category text not null default 'general' check (category in (
    'customer-follow-up', 'project-monitoring', 'task-management',
    'invoice-monitoring', 'meeting-follow-up', 'general'
  )),
  status text not null default 'draft' check (status in ('draft', 'active', 'paused', 'archived')),
  current_version_id uuid,
  created_by uuid references users(id) on delete set null,
  updated_by uuid references users(id) on delete set null,
  last_run_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists automation_versions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  automation_id uuid not null references automations(id) on delete cascade,
  version_number integer not null check (version_number > 0),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  definition jsonb not null default '{}'::jsonb,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  published_at timestamptz,
  unique (automation_id, version_number)
);

create table if not exists automation_triggers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  automation_id uuid not null references automations(id) on delete cascade,
  version_id uuid references automation_versions(id) on delete cascade,
  type text not null check (type in ('manual', 'schedule', 'customer_created', 'invoice_overdue', 'task_overdue')),
  config jsonb not null default '{}'::jsonb,
  enabled boolean not null default false,
  last_triggered_at timestamptz,
  next_run_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists automation_executions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  automation_id uuid not null references automations(id) on delete cascade,
  version_id uuid references automation_versions(id) on delete set null,
  trigger_id uuid references automation_triggers(id) on delete set null,
  trigger_source text not null default 'manual',
  trigger_event_key text,
  status text not null default 'pending' check (status in ('pending', 'running', 'successful', 'failed', 'cancelled')),
  mode text not null default 'live' check (mode in ('live', 'test')),
  attempt integer not null default 1 check (attempt >= 1),
  max_attempts integer not null default 3 check (max_attempts >= 1),
  input jsonb not null default '{}'::jsonb,
  output jsonb,
  error_code text,
  error_message text,
  retry_of uuid references automation_executions(id) on delete set null,
  created_by uuid references users(id) on delete set null,
  scheduled_at timestamptz not null default now(),
  started_at timestamptz,
  completed_at timestamptz,
  duration_ms integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists automation_execution_steps (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  execution_id uuid not null references automation_executions(id) on delete cascade,
  automation_id uuid not null references automations(id) on delete cascade,
  step_id text not null,
  step_index integer not null default 0,
  step_type text not null check (step_type in ('trigger', 'condition', 'action')),
  step_name text not null,
  action_key text,
  status text not null default 'pending' check (status in ('pending', 'running', 'successful', 'failed', 'skipped')),
  attempt integer not null default 1,
  input jsonb,
  output jsonb,
  error_code text,
  error_message text,
  started_at timestamptz,
  completed_at timestamptz,
  duration_ms integer,
  created_at timestamptz not null default now(),
  unique (execution_id, step_index)
);

-- Connection metadata for future external connectors. Secret material is never stored here:
-- credential_ref holds a server-side secret-manager/env reference, not a credential value.
create table if not exists automation_integrations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  provider text not null,
  display_name text not null,
  category text not null default 'native',
  status text not null default 'available' check (status in ('available', 'connected', 'disabled', 'error')),
  config jsonb not null default '{}'::jsonb,
  credential_ref text,
  last_connected_at timestamptz,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, provider)
);

create index if not exists automations_org_updated_idx on automations (organization_id, updated_at desc);
create index if not exists automations_org_status_idx on automations (organization_id, status);
create index if not exists automation_versions_org_idx on automation_versions (organization_id, automation_id, version_number desc);
create index if not exists automation_triggers_org_enabled_idx on automation_triggers (organization_id, enabled, next_run_at);
create index if not exists automation_triggers_automation_idx on automation_triggers (automation_id);
create index if not exists automation_executions_org_created_idx on automation_executions (organization_id, created_at desc);
create index if not exists automation_executions_automation_created_idx on automation_executions (automation_id, created_at desc);
create index if not exists automation_executions_status_idx on automation_executions (organization_id, status);
create unique index if not exists automation_executions_dedupe_idx
  on automation_executions (organization_id, automation_id, trigger_event_key)
  where trigger_event_key is not null;
create unique index if not exists automation_executions_retry_unique_idx
  on automation_executions (organization_id, retry_of)
  where retry_of is not null;
create index if not exists automation_execution_steps_execution_idx on automation_execution_steps (execution_id, step_index);

insert into permissions (key, description)
values
  ('automations.read', 'View automations, templates, integrations and execution history'),
  ('automations.create', 'Create automations and workflows from templates'),
  ('automations.update', 'Edit automation drafts'),
  ('automations.activate', 'Activate, publish and pause automations'),
  ('automations.execute', 'Test, run, retry and trigger automations'),
  ('automations.delete', 'Delete automations')
on conflict (key) do update set description = excluded.description, updated_at = now();

do $$
declare
  role_name text;
  permission_keys text[];
  target_role_id uuid;
  permission_key text;
begin
  for role_name, permission_keys in select * from (values
    ('Owner', array[
      'automations.read','automations.create','automations.update',
      'automations.activate','automations.execute','automations.delete'
    ]::text[]),
    ('Admin', array[
      'automations.read','automations.create','automations.update',
      'automations.activate','automations.execute','automations.delete'
    ]::text[]),
    ('Manager', array[
      'automations.read','automations.create','automations.update',
      'automations.activate','automations.execute'
    ]::text[]),
    ('Employee', array[
      'automations.read','automations.create','automations.update','automations.execute'
    ]::text[]),
    ('Viewer', array['automations.read']::text[])
  ) as seeded(name, keys) loop
    select r.id into target_role_id
    from roles r
    where r.organization_id is null and r.name = role_name
    limit 1;

    if target_role_id is null then
      insert into roles (organization_id, name) values (null, role_name) returning id into target_role_id;
    end if;

    foreach permission_key in array permission_keys loop
      insert into role_permissions (role_id, permission_id)
      select target_role_id, p.id from permissions p where p.key = permission_key
      on conflict do nothing;
    end loop;
  end loop;
end $$;
