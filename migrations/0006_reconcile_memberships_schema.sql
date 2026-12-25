-- Forward-only reconciliation for legacy 0001_foundation.sql memberships table
-- to the canonical 0002_production_domains.sql / Drizzle schema.
-- Safe and idempotent on both fresh (0001 -> 0002) and already-canonical databases.

do $$
declare
  has_role_col boolean;
  has_role_id_col boolean;
  has_id_col boolean;
  has_updated_at_col boolean;
  pk_name text;
  pk_cols text[];
  unmapped_role text;
begin
  select exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'memberships' and column_name = 'role'
  ) into has_role_col;

  select exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'memberships' and column_name = 'role_id'
  ) into has_role_id_col;

  select exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'memberships' and column_name = 'id'
  ) into has_id_col;

  select exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'memberships' and column_name = 'updated_at'
  ) into has_updated_at_col;

  if not has_id_col then
    alter table memberships add column id uuid;
    update memberships set id = gen_random_uuid() where id is null;
    alter table memberships alter column id set default gen_random_uuid();
    alter table memberships alter column id set not null;
  end if;

  if not has_updated_at_col then
    alter table memberships add column updated_at timestamptz not null default now();
  end if;

  if not has_role_id_col then
    alter table memberships add column role_id uuid references roles(id) on delete restrict;
  end if;

  if has_role_col then
    -- Ensure canonical global roles exist before mapping legacy text roles.
    insert into roles (organization_id, name)
    select null, v.name
    from (values ('Owner'), ('Admin'), ('Manager'), ('Employee'), ('Viewer')) as v(name)
    where not exists (
      select 1 from roles r where r.organization_id is null and r.name = v.name
    );

    -- Check for any unmappable legacy role values before modifying data.
    select m.role into unmapped_role
    from memberships m
    where m.role_id is null
      and not exists (
        select 1 from roles r
        where (r.organization_id = m.organization_id or r.organization_id is null)
          and lower(r.name) = case
            when lower(trim(m.role)) = 'member' then 'employee'
            else lower(trim(m.role))
          end
      )
    limit 1;

    if unmapped_role is not null then
      raise exception 'Cannot reconcile memberships: unmappable legacy role "%"', unmapped_role;
    end if;

    -- Deterministically resolve role_id (prefer org-scoped role, then global role).
    update memberships m
    set role_id = coalesce(
      (
        select r.id from roles r
        where r.organization_id = m.organization_id
          and lower(r.name) = case when lower(trim(m.role)) = 'member' then 'employee' else lower(trim(m.role)) end
        limit 1
      ),
      (
        select r.id from roles r
        where r.organization_id is null
          and lower(r.name) = case when lower(trim(m.role)) = 'member' then 'employee' else lower(trim(m.role)) end
        limit 1
      )
    )
    where m.role_id is null;

    -- Allow Drizzle inserts that omit the legacy text column.
    alter table memberships alter column role drop not null;
  end if;

  -- Reconcile primary key to (id) and ensure unique (organization_id, user_id).
  select tc.constraint_name, array_agg(kcu.column_name order by kcu.ordinal_position)
  into pk_name, pk_cols
  from information_schema.table_constraints tc
  join information_schema.key_column_usage kcu
    on tc.constraint_name = kcu.constraint_name and tc.table_schema = kcu.table_schema
  where tc.table_schema = 'public'
    and tc.table_name = 'memberships'
    and tc.constraint_type = 'PRIMARY KEY'
  group by tc.constraint_name;

  if pk_name is not null and pk_cols <> array['id']::text[] then
    execute format('alter table memberships drop constraint %I', pk_name);
    alter table memberships add primary key (id);
  elsif pk_name is null then
    alter table memberships add primary key (id);
  end if;

  if not exists (
    select 1 from information_schema.table_constraints tc
    join information_schema.key_column_usage kcu
      on tc.constraint_name = kcu.constraint_name and tc.table_schema = kcu.table_schema
    where tc.table_schema = 'public'
      and tc.table_name = 'memberships'
      and tc.constraint_type = 'UNIQUE'
    group by tc.constraint_name
    having array_agg(kcu.column_name::text order by kcu.ordinal_position) = array['organization_id', 'user_id']
  ) then
    alter table memberships add constraint memberships_organization_id_user_id_key unique (organization_id, user_id);
  end if;
end $$;

create index if not exists memberships_user_id_idx on memberships (user_id);
create index if not exists memberships_org_id_idx on memberships (organization_id);
