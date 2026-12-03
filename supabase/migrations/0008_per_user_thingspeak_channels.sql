-- Store one private ThingSpeak channel per HelioMind account.
-- The API accesses this table using the Supabase service role; browser clients cannot read API keys.
create table if not exists public.solar_channels (
  user_id uuid primary key references auth.users(id) on delete cascade,
  channel_id text not null unique,
  read_api_key text not null,
  device_name text not null default 'My Solar Panel',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint solar_channels_numeric_channel check (channel_id ~ '^[0-9]{1,20}$')
);
alter table public.solar_channels enable row level security;
drop policy if exists "solar channel owner access" on public.solar_channels;
revoke all on public.solar_channels from anon, authenticated;
grant all on public.solar_channels to service_role;
create index if not exists solar_channels_channel_id_idx on public.solar_channels(channel_id);
