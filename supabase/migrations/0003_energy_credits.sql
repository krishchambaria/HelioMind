-- Phase 8: Energy Credits ledger.
-- Extends the existing public.credit_transactions table (type, points) instead of adding a parallel table.
-- `points` is the credit amount. Balance = sum(earned) - sum(used), derived from this ledger only.

alter table public.credit_transactions
  add column if not exists energy_kwh numeric(14, 2) not null default 0,
  add column if not exists billing_period date,
  add column if not exists prediction_id bigint references public.prediction_history (id) on delete set null,
  add column if not exists description text;

alter table public.credit_transactions
  add constraint credit_transactions_points_positive check (points > 0) not valid,
  add constraint credit_transactions_energy_nonneg check (energy_kwh >= 0),
  add constraint credit_transactions_period_month_start
    check (billing_period is null or extract(day from billing_period) = 1),
  add constraint credit_transactions_description_len check (description is null or char_length(description) <= 500);

-- One settlement per user per billing month: repeated submissions can never double-count.
create unique index if not exists credit_transactions_user_period_uidx
  on public.credit_transactions (user_id, billing_period)
  where billing_period is not null;
create index if not exists credit_transactions_user_type_idx
  on public.credit_transactions (user_id, type, created_at desc);
create index if not exists credit_transactions_prediction_idx
  on public.credit_transactions (prediction_id) where prediction_id is not null;

-- RLS: users may only READ their own rows. All writes go through record_credit_transaction()
-- (service role, called by the backend), so a user cannot forge credits with the anon key.
drop policy if exists "own rows" on public.credit_transactions;
drop policy if exists "credit transactions select own" on public.credit_transactions;
create policy "credit transactions select own" on public.credit_transactions
  for select to authenticated using (auth.uid() = user_id);

revoke all on public.credit_transactions from anon;
revoke insert, update, delete, truncate on public.credit_transactions from authenticated;
grant select on public.credit_transactions to authenticated;

-- Atomic, idempotent ledger write. A per-user advisory lock serialises concurrent requests.
create or replace function public.record_credit_transaction(
  p_user_id uuid,
  p_type text,
  p_points numeric,
  p_energy_kwh numeric,
  p_billing_period date,
  p_prediction_id bigint,
  p_description text,
  p_expected_balance numeric
) returns jsonb
language plpgsql
set search_path = public
as $$
declare
  v_balance numeric;
  v_existing public.credit_transactions;
  v_row public.credit_transactions;
begin
  if p_type not in ('earned', 'used') or p_points is null or p_points <= 0
     or p_energy_kwh is null or p_energy_kwh < 0 or p_billing_period is null
     or extract(day from p_billing_period) <> 1 then
    raise exception 'invalid_transaction' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));

  select coalesce(sum(case type when 'earned' then points else -points end), 0)
    into v_balance from public.credit_transactions where user_id = p_user_id;

  select * into v_existing from public.credit_transactions
    where user_id = p_user_id and billing_period = p_billing_period;
  if v_existing.id is not null then
    return jsonb_build_object('duplicate', true, 'transaction', to_jsonb(v_existing), 'balance', v_balance);
  end if;

  if p_expected_balance is not null and round(p_expected_balance, 2) <> round(v_balance, 2) then
    raise exception 'balance_changed' using errcode = '40001';
  end if;

  if p_type = 'used' and p_points > v_balance then
    raise exception 'insufficient_credits' using errcode = '23514';
  end if;

  if p_prediction_id is not null and not exists (
    select 1 from public.prediction_history where id = p_prediction_id and user_id = p_user_id
  ) then
    raise exception 'prediction_not_found' using errcode = '23503';
  end if;

  insert into public.credit_transactions (user_id, type, points, energy_kwh, billing_period, prediction_id, description)
  values (p_user_id, p_type, p_points, p_energy_kwh, p_billing_period, p_prediction_id, p_description)
  returning * into v_row;

  v_balance := v_balance + case p_type when 'earned' then p_points else -p_points end;
  return jsonb_build_object('duplicate', false, 'transaction', to_jsonb(v_row), 'balance', v_balance);
end;
$$;

revoke all on function public.record_credit_transaction(uuid, text, numeric, numeric, date, bigint, text, numeric)
  from public, anon, authenticated;
grant execute on function public.record_credit_transaction(uuid, text, numeric, numeric, date, bigint, text, numeric)
  to service_role;
