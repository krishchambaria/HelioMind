-- HelioMind: create public.prediction_history if it is missing (same definition as migration 0001, security as 0005/0006).
create table if not exists public.prediction_history (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  inputs jsonb not null,
  predicted_output numeric
);

create index if not exists prediction_history_user_id_created_at_idx
  on public.prediction_history (user_id, created_at desc);

alter table public.prediction_history enable row level security;

drop policy if exists "own rows" on public.prediction_history;
drop policy if exists "prediction history select own" on public.prediction_history;
create policy "prediction history select own" on public.prediction_history
  for select to authenticated using (auth.uid() = user_id);

revoke all on public.prediction_history from anon;
revoke insert, update, delete, truncate on public.prediction_history from authenticated;
grant select on public.prediction_history to authenticated;
grant all on public.prediction_history to service_role;

-- Make PostgREST (the Supabase API) pick up the new table immediately, clearing PGRST205.
notify pgrst, 'reload schema';
