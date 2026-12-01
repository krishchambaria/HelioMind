-- Prediction records are written only by the backend (service role) after the trained model has produced them.
-- Users may read their own rows but can no longer insert/update/delete rows directly with the anon key,
-- so stored predictions (which feed the Dashboard) cannot be forged from the browser.
drop policy if exists "own rows" on public.prediction_history;
drop policy if exists "prediction history select own" on public.prediction_history;
create policy "prediction history select own" on public.prediction_history
  for select to authenticated using (auth.uid() = user_id);

revoke all on public.prediction_history from anon;
revoke insert, update, delete, truncate on public.prediction_history from authenticated;
grant select on public.prediction_history to authenticated;
