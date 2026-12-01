-- 0006: Reconcile schema drift and lock down read-only data tables.
-- Idempotent and additive: no drops of tables/columns, no data changes except backfilling missing profile rows.
--  1. Ensures the 0001 tables exist (credit_transactions and prediction_history were missing in the live DB).
--  2. Ensures the 0001 indexes exist.
--  3. Makes sensor_readings, solar_tracker_readings, energy_records, prediction_history, credit_transactions and
--     savings_history READ-ONLY for users (select own rows only); writes are service-role (backend) only.
--  4. Removes anon access and keeps user_settings / profiles owner-scoped.
-- If credit_transactions / prediction_history / savings_history were missing, also apply 0003, 0004 and 0005
-- (in that order) AFTER this file; they add the ledger/savings columns and RPC functions.

-- 1. Base tables (same shape as 0001) ---------------------------------------------------------------------------
create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  tariff_per_kwh numeric not null default 8,
  preferences jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.energy_records (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  recorded_at timestamptz not null default now(),
  voltage numeric,
  current numeric,
  power numeric,
  energy_kwh numeric
);

create table if not exists public.prediction_history (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  inputs jsonb not null,
  predicted_output numeric
);

create table if not exists public.credit_transactions (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  type text not null check (type in ('earned', 'used')),
  points numeric not null
);

create table if not exists public.savings_history (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  recorded_at timestamptz not null default now(),
  energy_saved_kwh numeric,
  amount_saved numeric
);

create table if not exists public.sensor_readings (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  recorded_at timestamptz not null default now(),
  data jsonb not null
);

create table if not exists public.solar_tracker_readings (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  recorded_at timestamptz not null default now(),
  azimuth numeric,
  elevation numeric,
  data jsonb
);

-- 2. Indexes (names match the ones 0001 auto-generates, so nothing is duplicated) ---------------------------------
create index if not exists energy_records_user_id_recorded_at_idx on public.energy_records (user_id, recorded_at desc);
create index if not exists prediction_history_user_id_created_at_idx on public.prediction_history (user_id, created_at desc);
create index if not exists credit_transactions_user_id_created_at_idx on public.credit_transactions (user_id, created_at desc);
create index if not exists savings_history_user_id_recorded_at_idx on public.savings_history (user_id, recorded_at desc);
create index if not exists sensor_readings_user_id_recorded_at_idx on public.sensor_readings (user_id, recorded_at desc);
create index if not exists solar_tracker_readings_user_id_recorded_at_idx on public.solar_tracker_readings (user_id, recorded_at desc);

-- 3. Read-only-for-users tables ------------------------------------------------------------------------------------
alter table public.energy_records enable row level security;
alter table public.prediction_history enable row level security;
alter table public.credit_transactions enable row level security;
alter table public.savings_history enable row level security;
alter table public.sensor_readings enable row level security;
alter table public.solar_tracker_readings enable row level security;

do $$
declare
  r record;
  p record;
begin
  for r in select * from (values
    ('sensor_readings',        'sensor readings select own'),
    ('solar_tracker_readings', 'solar tracker readings select own'),
    ('energy_records',         'energy records select own'),
    ('prediction_history',     'prediction history select own'),
    ('credit_transactions',    'credit transactions select own'),
    ('savings_history',        'savings history select own')
  ) as v(tbl, pol) loop
    -- remove every existing policy (including the permissive "own rows" FOR ALL policy from 0001)
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = r.tbl loop
      execute format('drop policy %I on public.%I', p.policyname, r.tbl);
    end loop;
    execute format('create policy %I on public.%I for select to authenticated using (auth.uid() = user_id)',
                   r.pol, r.tbl);
    execute format('revoke all on public.%I from anon', r.tbl);
    execute format('revoke insert, update, delete, truncate on public.%I from authenticated', r.tbl);
    execute format('grant select on public.%I to authenticated', r.tbl);
    execute format('grant all on public.%I to service_role', r.tbl);
  end loop;
end $$;

-- 4. user_settings: user-editable, own row only, no anon -----------------------------------------------------------
alter table public.user_settings enable row level security;
drop policy if exists "own rows" on public.user_settings;
create policy "own rows" on public.user_settings for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
revoke all on public.user_settings from anon;
grant select, insert, update, delete on public.user_settings to authenticated;
grant all on public.user_settings to service_role;

-- 5. profiles (created by 0002): own row only, no anon, backfill rows for users created before the trigger ---------
do $$
begin
  if to_regclass('public.profiles') is not null then
    alter table public.profiles enable row level security;
    revoke all on public.profiles from anon;
    revoke insert, delete, truncate on public.profiles from authenticated;
    grant select, update on public.profiles to authenticated;
    grant all on public.profiles to service_role;

    insert into public.profiles (id, full_name, email)
    select u.id, u.raw_user_meta_data ->> 'full_name', u.email
    from auth.users u
    on conflict (id) do nothing;
  end if;
end $$;
