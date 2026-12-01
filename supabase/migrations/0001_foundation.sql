create table public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  tariff_per_kwh numeric not null default 8,
  preferences jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table public.energy_records (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  recorded_at timestamptz not null default now(),
  voltage numeric,
  current numeric,
  power numeric,
  energy_kwh numeric
);

create table public.prediction_history (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  inputs jsonb not null,
  predicted_output numeric
);

create table public.credit_transactions (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  type text not null check (type in ('earned', 'used')),
  points numeric not null
);

create table public.savings_history (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  recorded_at timestamptz not null default now(),
  energy_saved_kwh numeric,
  amount_saved numeric
);

create table public.sensor_readings (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  recorded_at timestamptz not null default now(),
  data jsonb not null
);

create table public.solar_tracker_readings (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  recorded_at timestamptz not null default now(),
  azimuth numeric,
  elevation numeric,
  data jsonb
);

create index on public.energy_records (user_id, recorded_at desc);
create index on public.prediction_history (user_id, created_at desc);
create index on public.credit_transactions (user_id, created_at desc);
create index on public.savings_history (user_id, recorded_at desc);
create index on public.sensor_readings (user_id, recorded_at desc);
create index on public.solar_tracker_readings (user_id, recorded_at desc);

alter table public.user_settings enable row level security;
alter table public.energy_records enable row level security;
alter table public.prediction_history enable row level security;
alter table public.credit_transactions enable row level security;
alter table public.savings_history enable row level security;
alter table public.sensor_readings enable row level security;
alter table public.solar_tracker_readings enable row level security;

create policy "own rows" on public.user_settings for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own rows" on public.energy_records for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own rows" on public.prediction_history for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own rows" on public.credit_transactions for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own rows" on public.savings_history for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own rows" on public.sensor_readings for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own rows" on public.solar_tracker_readings for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
