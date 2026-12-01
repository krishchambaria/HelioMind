-- Phase 9: Savings records.
-- Extends the existing public.savings_history table (energy_saved_kwh, amount_saved) instead of adding a parallel one.
-- One row = the CALCULATED savings of one billing month. Values are estimates derived from ML generation, the
-- user's entered usage/tariff and the credit ledger - never verified electricity-bill savings.
--   amount_saved      = direct_savings_inr + credit_savings_inr   (energy not bought from the grid x tariff)
--   energy_saved_kwh  = direct_solar_kwh + credits_used           (grid energy avoided)
-- Credits earned in a surplus month are NOT valued there; they are valued once, in the month they are used.

alter table public.savings_history
  add column if not exists billing_period date,
  add column if not exists generation_kwh numeric(14, 2),
  add column if not exists consumption_kwh numeric(14, 2),
  add column if not exists direct_solar_kwh numeric(14, 2),
  add column if not exists credits_used numeric(14, 2),
  add column if not exists credits_earned numeric(14, 2),
  add column if not exists grid_energy_kwh numeric(14, 2),
  add column if not exists tariff_per_kwh numeric(10, 4),
  add column if not exists direct_savings_inr numeric(14, 2),
  add column if not exists credit_savings_inr numeric(14, 2),
  add column if not exists basis text not null default 'calculated';

alter table public.savings_history
  add constraint savings_history_basis check (basis = 'calculated'),
  add constraint savings_history_period_month_start
    check (billing_period is null or extract(day from billing_period) = 1),
  add constraint savings_history_nonneg check (
    billing_period is null or (
      generation_kwh >= 0 and consumption_kwh >= 0 and direct_solar_kwh >= 0 and credits_used >= 0
      and credits_earned >= 0 and grid_energy_kwh >= 0 and tariff_per_kwh > 0
      and direct_savings_inr >= 0 and credit_savings_inr >= 0 and amount_saved >= 0 and energy_saved_kwh >= 0
    )
  ) not valid,
  add constraint savings_history_total_consistent check (
    billing_period is null or abs(amount_saved - (direct_savings_inr + credit_savings_inr)) <= 0.01
  ) not valid;

-- One savings record per user per billing month: repeated calculations can never double-count.
create unique index if not exists savings_history_user_period_uidx
  on public.savings_history (user_id, billing_period)
  where billing_period is not null;

-- RLS: users may only READ their own rows. Writes go through record_savings() (service role, backend only).
drop policy if exists "own rows" on public.savings_history;
drop policy if exists "savings history select own" on public.savings_history;
create policy "savings history select own" on public.savings_history
  for select to authenticated using (auth.uid() = user_id);

revoke all on public.savings_history from anon;
revoke insert, update, delete, truncate on public.savings_history from authenticated;
grant select on public.savings_history to authenticated;

-- Atomic, idempotent write. Takes the SAME per-user advisory lock as record_credit_transaction(), so the credit
-- ledger cannot change between the consistency check and the insert.
create or replace function public.record_savings(
  p_user_id uuid,
  p_billing_period date,
  p_generation_kwh numeric,
  p_consumption_kwh numeric,
  p_direct_solar_kwh numeric,
  p_credits_used numeric,
  p_credits_earned numeric,
  p_grid_energy_kwh numeric,
  p_tariff_per_kwh numeric,
  p_direct_savings_inr numeric,
  p_credit_savings_inr numeric,
  p_amount_saved numeric,
  p_energy_saved_kwh numeric
) returns jsonb
language plpgsql
set search_path = public
as $$
declare
  v_existing public.savings_history;
  v_row public.savings_history;
  v_tx public.credit_transactions;
  v_ok boolean;
begin
  if p_user_id is null or p_billing_period is null or extract(day from p_billing_period) <> 1
     or num_nonnulls(p_generation_kwh, p_consumption_kwh, p_direct_solar_kwh, p_credits_used, p_credits_earned,
                     p_grid_energy_kwh, p_direct_savings_inr, p_credit_savings_inr, p_amount_saved, p_energy_saved_kwh) < 10
     or least(p_generation_kwh, p_consumption_kwh, p_direct_solar_kwh, p_credits_used, p_credits_earned,
              p_grid_energy_kwh, p_direct_savings_inr, p_credit_savings_inr, p_amount_saved, p_energy_saved_kwh) < 0
     or p_tariff_per_kwh is null or p_tariff_per_kwh <= 0
     or abs(p_amount_saved - (p_direct_savings_inr + p_credit_savings_inr)) > 0.01 then
    raise exception 'invalid_savings' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));

  select * into v_existing from public.savings_history
    where user_id = p_user_id and billing_period = p_billing_period;
  if v_existing.id is not null then
    return jsonb_build_object('duplicate', true, 'record', to_jsonb(v_existing));
  end if;

  -- The credits used/earned in this savings record must match the credit ledger for the same month.
  select * into v_tx from public.credit_transactions
    where user_id = p_user_id and billing_period = p_billing_period;
  if p_credits_used > 0 then
    v_ok := v_tx.id is not null and v_tx.type = 'used' and abs(v_tx.points - p_credits_used) <= 0.01;
  elsif p_credits_earned > 0 then
    v_ok := v_tx.id is not null and v_tx.type = 'earned' and abs(v_tx.points - p_credits_earned) <= 0.01;
  else
    v_ok := v_tx.id is null;
  end if;
  if not v_ok then
    raise exception 'ledger_mismatch' using errcode = '55000';
  end if;

  insert into public.savings_history (
    user_id, billing_period, generation_kwh, consumption_kwh, direct_solar_kwh, credits_used, credits_earned,
    grid_energy_kwh, tariff_per_kwh, direct_savings_inr, credit_savings_inr, amount_saved, energy_saved_kwh, basis
  ) values (
    p_user_id, p_billing_period, p_generation_kwh, p_consumption_kwh, p_direct_solar_kwh, p_credits_used,
    p_credits_earned, p_grid_energy_kwh, p_tariff_per_kwh, p_direct_savings_inr, p_credit_savings_inr,
    p_amount_saved, p_energy_saved_kwh, 'calculated'
  ) returning * into v_row;

  return jsonb_build_object('duplicate', false, 'record', to_jsonb(v_row));
end;
$$;

revoke all on function public.record_savings(uuid, date, numeric, numeric, numeric, numeric, numeric, numeric, numeric, numeric, numeric, numeric, numeric)
  from public, anon, authenticated;
grant execute on function public.record_savings(uuid, date, numeric, numeric, numeric, numeric, numeric, numeric, numeric, numeric, numeric, numeric, numeric)
  to service_role;
