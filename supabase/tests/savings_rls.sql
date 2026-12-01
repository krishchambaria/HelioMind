-- Run in the Supabase SQL editor AFTER 0004. Everything is rolled back; raises on any failure.
begin;

do $$
declare
  u1 uuid := '00000000-0000-0000-0000-0000000000b1';
  u2 uuid := '00000000-0000-0000-0000-0000000000b2';
  p date := date '2026-01-01';
  r jsonb; n int;
begin
  insert into auth.users (id, email) values (u1, 'sv-b1@example.test'), (u2, 'sv-b2@example.test');

  -- surplus month needs a matching ledger row
  begin
    perform public.record_savings(u1, p, 500, 400, 400, 0, 100, 0, 8, 3200, 0, 3200, 400);
    assert false, 'savings written without matching credit ledger';
  exception when object_not_in_prerequisite_state then null; end;

  perform public.record_credit_transaction(u1, 'earned', 100, 100, p, null, 't', 0);
  r := public.record_savings(u1, p, 500, 400, 400, 0, 100, 0, 8, 3200, 0, 3200, 400);
  assert (r->>'duplicate')::boolean = false, 'record failed';
  r := public.record_savings(u1, p, 1, 1, 1, 0, 0, 0, 1, 1, 0, 1, 1);
  assert (r->>'duplicate')::boolean = true, 'duplicate not detected';
  assert (select count(*) from public.savings_history where user_id = u1) = 1, 'duplicate row written';

  begin
    perform public.record_savings(u1, date '2026-02-01', 1, 1, 1, 0, 0, 0, 8, 5, 0, 8, 1);
    assert false, 'inconsistent total accepted';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.record_savings(u1, date '2026-02-01', -1, 1, 1, 0, 0, 0, 8, 8, 0, 8, 1);
    assert false, 'negative accepted';
  exception when invalid_parameter_value then null; end;

  perform public.record_savings(u2, p, 0, 0, 0, 0, 0, 0, 8, 0, 0, 0, 0);

  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  select count(*) into n from public.savings_history;
  assert n = 1, 'user sees other users rows';
  begin
    insert into public.savings_history (user_id, amount_saved) values (u1, 99999);
    assert false, 'user insert allowed';
  exception when insufficient_privilege then null; end;
  begin
    update public.savings_history set amount_saved = 99999;
    assert false, 'user update allowed';
  exception when insufficient_privilege then null; end;
  begin
    perform public.record_savings(u1, date '2026-03-01', 0, 0, 0, 0, 0, 0, 8, 0, 0, 0, 0);
    assert false, 'user rpc allowed';
  exception when insufficient_privilege then null; end;
  reset role;

  set local role anon;
  begin
    perform count(*) from public.savings_history;
    assert false, 'anon read allowed';
  exception when insufficient_privilege then null; end;
  reset role;

  raise notice 'savings RLS/ledger tests passed';
end $$;

rollback;
