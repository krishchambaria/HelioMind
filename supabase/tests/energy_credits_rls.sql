-- Run in the Supabase SQL editor AFTER 0003. Everything is rolled back; raises on any failure.
begin;

do $$
declare
  u1 uuid := '00000000-0000-0000-0000-0000000000a1';
  u2 uuid := '00000000-0000-0000-0000-0000000000a2';
  r jsonb; n int; p date := date '2026-01-01';
begin
  insert into auth.users (id, email) values (u1, 'rls-a1@example.test'), (u2, 'rls-a2@example.test');

  -- ledger function: earn, duplicate, overspend, stale balance, invalid input
  r := public.record_credit_transaction(u1, 'earned', 50, 50, p, null, 't', 0);
  assert (r->>'duplicate')::boolean = false and (r->>'balance')::numeric = 50, 'earn failed';
  r := public.record_credit_transaction(u1, 'earned', 50, 50, p, null, 't', 0);
  assert (r->>'duplicate')::boolean = true, 'duplicate not detected';
  assert (select count(*) from public.credit_transactions where user_id = u1) = 1, 'duplicate row written';

  begin
    perform public.record_credit_transaction(u1, 'used', 60, 60, date '2026-02-01', null, 't', 50);
    assert false, 'overspend allowed';
  exception when check_violation then null; end;
  begin
    perform public.record_credit_transaction(u1, 'used', 10, 10, date '2026-02-01', null, 't', 0);
    assert false, 'stale balance accepted';
  exception when serialization_failure then null; end;
  begin
    perform public.record_credit_transaction(u1, 'used', -5, 5, date '2026-02-01', null, 't', 50);
    assert false, 'negative points accepted';
  exception when invalid_parameter_value then null; end;

  perform public.record_credit_transaction(u2, 'earned', 7, 7, p, null, 't', 0);

  -- authenticated user: sees only own rows, cannot write or call the ledger function
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  select count(*) into n from public.credit_transactions;
  assert n = 1, 'user sees other users rows';
  assert (select count(*) from public.credit_transactions where user_id = u2) = 0, 'cross-user read';
  begin
    insert into public.credit_transactions (user_id, type, points) values (u1, 'earned', 1000);
    assert false, 'user insert allowed';
  exception when insufficient_privilege then null; end;
  begin
    update public.credit_transactions set points = 1000;
    assert false, 'user update allowed';
  exception when insufficient_privilege then null; end;
  begin
    perform public.record_credit_transaction(u1, 'earned', 5, 5, date '2026-03-01', null, 't', null);
    assert false, 'user rpc allowed';
  exception when insufficient_privilege then null; end;
  reset role;

  -- anon: no access
  set local role anon;
  begin
    perform count(*) from public.credit_transactions;
    assert false, 'anon read allowed';
  exception when insufficient_privilege then null; end;
  reset role;

  raise notice 'energy credits RLS/ledger tests passed';
end $$;

rollback;
