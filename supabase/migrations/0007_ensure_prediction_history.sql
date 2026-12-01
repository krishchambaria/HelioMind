-- 0007: Ensure public.prediction_history exists with the backend's expected shape and security.
-- Forward-only and idempotent. Why this exists although 0001 and 0006 already define the table:
--   * The live database was found WITHOUT the table (PostgREST PGRST205). A migration the CLI has already
--     recorded as applied is never run again, so only a new version can restore it.
--   * If 0006 (which contains the same table/policy setup) is still pending, it runs first and this file is a no-op.
-- Same definition as 0001; same policy and index names as 0005/0006, so nothing is duplicated and no policy conflicts.
-- Existing rows are never touched. No other table is changed.

create table if not exists public.prediction_history (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  inputs jsonb not null,            -- { kind, inputs: {...entered values}, results: {...model/settlement outputs} }
  predicted_output numeric          -- predicted generation (kWh)
);

create index if not exists prediction_history_user_id_created_at_idx
  on public.prediction_history (user_id, created_at desc);

-- Users may read their own rows only; every write is made by the backend with the service role.
alter table public.prediction_history enable row level security;

drop policy if exists "own rows" on public.prediction_history;                 -- permissive FOR ALL policy from 0001
drop policy if exists "prediction history select own" on public.prediction_history;
create policy "prediction history select own" on public.prediction_history
  for select to authenticated using (auth.uid() = user_id);

revoke all on public.prediction_history from anon;
revoke insert, update, delete, truncate on public.prediction_history from authenticated;
grant select on public.prediction_history to authenticated;
grant all on public.prediction_history to service_role;

-- Ask PostgREST (the Supabase API) to reload its schema cache so the table is visible immediately.
notify pgrst, 'reload schema';
