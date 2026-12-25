-- Seed the full canonical permission catalog from policy.ts so all implemented
-- endpoints (including tasks.*, deals.*, invoices.*, expenses.*, settings.manage)
-- have corresponding permission records. Preserves any prior admin revocations
-- on the original 7 permissions from 0003_seed_authorization_permissions.sql.

insert into permissions (key, description)
values
  ('customers.read', 'Read customers'),
  ('customers.create', 'Create customers'),
  ('customers.update', 'Update customers'),
  ('customers.delete', 'Archive customers'),
  ('leads.read', 'Read leads'),
  ('leads.create', 'Create leads'),
  ('leads.update', 'Update leads'),
  ('leads.delete', 'Delete leads'),
  ('deals.read', 'Read deals'),
  ('deals.create', 'Create deals'),
  ('deals.update', 'Update deals'),
  ('deals.delete', 'Delete deals'),
  ('invoices.read', 'Read invoices'),
  ('invoices.create', 'Create invoices'),
  ('invoices.update', 'Update invoices'),
  ('invoices.delete', 'Delete invoices'),
  ('expenses.read', 'Read expenses'),
  ('expenses.create', 'Create expenses'),
  ('expenses.update', 'Update expenses'),
  ('expenses.approve', 'Approve expenses'),
  ('tasks.read', 'Read tasks'),
  ('tasks.create', 'Create tasks'),
  ('tasks.update', 'Update tasks'),
  ('tasks.delete', 'Cancel or delete tasks'),
  ('analytics.read', 'Read dashboard analytics'),
  ('ai.read', 'Run read-only AI tools'),
  ('ai.execute', 'Execute approved AI write tools'),
  ('settings.manage', 'Manage organization settings')
on conflict (key) do update set description = excluded.description, updated_at = now();

do $$
declare
  role_name text;
  permission_keys text[];
  target_role_id uuid;
  permission_key text;
  has_existing_grants boolean;
  legacy_keys text[] := array[
    'customers.read','customers.create','customers.update','customers.delete',
    'analytics.read','ai.read','ai.execute'
  ];
begin
  for role_name, permission_keys in select * from (values
    ('Owner', array[
      'customers.read','customers.create','customers.update','customers.delete',
      'leads.read','leads.create','leads.update','leads.delete',
      'deals.read','deals.create','deals.update','deals.delete',
      'invoices.read','invoices.create','invoices.update','invoices.delete',
      'expenses.read','expenses.create','expenses.update','expenses.approve',
      'tasks.read','tasks.create','tasks.update','tasks.delete',
      'analytics.read','ai.read','ai.execute','settings.manage'
    ]::text[]),
    ('Admin', array[
      'customers.read','customers.create','customers.update','customers.delete',
      'leads.read','leads.create','leads.update','leads.delete',
      'deals.read','deals.create','deals.update','deals.delete',
      'invoices.read','invoices.create','invoices.update','invoices.delete',
      'expenses.read','expenses.create','expenses.update','expenses.approve',
      'tasks.read','tasks.create','tasks.update','tasks.delete',
      'analytics.read','ai.read','ai.execute'
    ]::text[]),
    ('Manager', array[
      'customers.read','customers.create','customers.update',
      'leads.read','leads.create','leads.update',
      'deals.read','deals.create','deals.update',
      'invoices.read','invoices.create','invoices.update',
      'expenses.read','expenses.update','expenses.approve',
      'tasks.read','tasks.create','tasks.update','tasks.delete',
      'analytics.read','ai.read','ai.execute'
    ]::text[]),
    ('Employee', array[
      'customers.read','customers.create','customers.update',
      'leads.read','leads.create','leads.update',
      'deals.read','deals.create','deals.update',
      'invoices.read','invoices.create','invoices.update',
      'expenses.read','expenses.update',
      'tasks.read','tasks.create','tasks.update',
      'analytics.read','ai.read'
    ]::text[]),
    ('Viewer', array[
      'customers.read','leads.read','deals.read','invoices.read',
      'expenses.read','tasks.read','analytics.read','ai.read'
    ]::text[])
  ) as seeded(name, keys) loop
    select r.id into target_role_id
    from roles r
    where r.organization_id is null and r.name = role_name
    limit 1;

    if target_role_id is null then
      insert into roles (organization_id, name) values (null, role_name) returning id into target_role_id;
    end if;

    select exists (
      select 1 from role_permissions rp where rp.role_id = target_role_id
    ) into has_existing_grants;

    foreach permission_key in array permission_keys loop
      -- If this role already had grants from 0003, only seed newly introduced keys
      -- so intentionally revoked 0003 permissions are not restored.
      if not has_existing_grants or not (permission_key = any(legacy_keys)) then
        insert into role_permissions (role_id, permission_id)
        select target_role_id, p.id from permissions p where p.key = permission_key
        on conflict do nothing;
      end if;
    end loop;
  end loop;
end $$;
