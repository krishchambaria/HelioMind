-- Run in the Supabase SQL editor AFTER 0006. Everything is rolled back; raises on any failure.
begin;

do $$
declare
  u1 uuid := '00000000-0000-0000-0000-0000000000b1';
  u2 uuid := '00000000-0000-0000-0000-0000000000b2';
  t text; n int;
begin
  insert into auth.users (id, email, raw_user_meta_data)
  values (u1, 'rls-b1@example.test', '{"full_name":"B One"}'), (u2, 'rls-b2@example.test', '{"full_name":"B Two"}');

  assert (select count(*) from public.profiles where id in (u1, u2)) = 2, 'profile trigger did not run';

  insert into public.sensor_readings (user_id, data) values (u1, '{"v":1}'), (u2, '{"v":2}');
  insert into public.solar_tracker_readings (user_id, azimuth, elevation) values (u1, 1, 1), (u2, 2, 2);
  insert into public.energy_records (user_id, energy_kwh) values (u1, 1), (u2, 2);
  insert into public.prediction_history (user_id, inputs) values (u1, '{}'), (u2, '{}');
  insert into public.user_settings (user_id) values (u1), (u2);

  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);

  -- cross-user isolation on every user table
  foreach t in array array['sensor_readings','solar_tracker_readings','energy_records','prediction_history',
                           'credit_transactions','savings_history'] loop
    execute format('select count(*) from public.%I where user_id = %L', t, u2) into n;
    assert n = 0, 'cross-user read on ' || t;
  end loop;
  assert (select count(*) from public.profiles where id = u2) = 0, 'cross-user profile read';
  assert (select count(*) from public.user_settings where user_id = u2) = 0, 'cross-user settings read';
  assert (select count(*) from public.sensor_readings) = 1, 'own sensor row not visible';

  -- readings / records / prediction history are read-only for users (forged hardware data blocked)
  foreach t in array array['sensor_readings','solar_tracker_readings','energy_records','prediction_history'] loop
    begin
      execute format('insert into public.%I (user_id) values (%L)', t, u1);
      assert false, 'user insert allowed on ' || t;
    exception when insufficient_privilege or not_null_violation then
      if sqlstate = '23502' then assert false, 'insert reached constraint check on ' || t; end if;
    end;
    begin
      execute format('delete from public.%I', t);
      assert false, 'user delete allowed on ' || t;
    exception when insufficient_privilege then null; end;
  end loop;

  -- profiles: own row editable, other rows untouched
  update public.profiles set full_name = 'Renamed' where id = u1;
  assert (select full_name from public.profiles where id = u1) = 'Renamed', 'own profile update failed';
  update public.profiles set full_name = 'Hacked' where id = u2;
  reset role;
  assert (select full_name from public.profiles where id = u2) = 'B Two', 'cross-user profile update succeeded';

  -- anon: no access
  set local role anon;
  foreach t in array array['sensor_readings','solar_tracker_readings','energy_records','prediction_history'] loop
    begin
      execute format('select count(*) from public.%I', t);
      assert false, 'anon read allowed on ' || t;
    exception when insufficient_privilege then null; end;
  end loop;
  reset role;

  raise notice 'readings/profiles RLS tests passed';
end $$;

rollback;
