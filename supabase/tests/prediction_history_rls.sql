-- Run in the Supabase SQL editor (or any psql session) AFTER 0007. Everything is rolled back; raises on any failure.
-- Exercises the same operations the backend performs: save (service role) and "latest" retrieval, plus user isolation.
begin;

do $$
declare
  u1 uuid := '00000000-0000-0000-0000-0000000000c1';
  u2 uuid := '00000000-0000-0000-0000-0000000000c2';
  u3 uuid := '00000000-0000-0000-0000-0000000000c3';  -- never makes a prediction (new user)
  n int; gen numeric; mth text;
begin
  insert into auth.users (id, email) values (u1, 'ph-c1@example.test'), (u2, 'ph-c2@example.test'), (u3, 'ph-c3@example.test');

  -- backend save (service role bypasses RLS and holds insert privilege)
  set local role service_role;
  insert into public.prediction_history (user_id, inputs, predicted_output) values
    (u1, '{"kind":"monthly_prediction","inputs":{"year":2026,"month":5},"results":{"generation_kwh":600}}', 600),
    (u1, '{"kind":"monthly_prediction","inputs":{"year":2026,"month":6},"results":{"generation_kwh":640.9}}', 640.9),
    (u2, '{"kind":"monthly_prediction","inputs":{"year":2026,"month":8},"results":{"generation_kwh":800}}', 800);

  -- backend latest retrieval (same filters/order as prediction_history.get_latest_prediction)
  select inputs->'results'->>'generation_kwh', inputs->'inputs'->>'month' into gen, mth
    from public.prediction_history
    where user_id = u1 and inputs->>'kind' = 'monthly_prediction' order by created_at desc, id desc limit 1;
  assert gen = 640.9 and mth = '6', 'latest prediction for user 1 is wrong';
  select count(*) into n from public.prediction_history where user_id = u3 and inputs->>'kind' = 'monthly_prediction';
  assert n = 0, 'new user must have no prediction (empty state)';
  reset role;

  -- authenticated user: reads only own rows; cannot write
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  select count(*) into n from public.prediction_history;
  assert n = 2, 'user sees wrong number of own rows';
  assert (select count(*) from public.prediction_history where user_id = u2) = 0, 'cross-user read';
  begin
    insert into public.prediction_history (user_id, inputs) values (u1, '{}');
    assert false, 'user insert allowed';
  exception when insufficient_privilege then null; end;
  begin
    update public.prediction_history set predicted_output = 1;
    assert false, 'user update allowed';
  exception when insufficient_privilege then null; end;
  begin
    delete from public.prediction_history;
    assert false, 'user delete allowed';
  exception when insufficient_privilege then null; end;
  reset role;

  set local role anon;
  begin
    perform count(*) from public.prediction_history;
    assert false, 'anon read allowed';
  exception when insufficient_privilege then null; end;
  reset role;

  raise notice 'prediction_history RLS/save/latest tests passed';
end $$;

rollback;
