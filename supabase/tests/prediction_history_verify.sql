-- READ-ONLY verification of public.prediction_history (no inserts, updates, deletes or DDL; no transaction needed).
-- Raises an exception on the first failed check. Run it after 0007 (or 0006) has been applied.
do $$
declare
  c record;
  n int;
begin
  assert to_regclass('public.prediction_history') is not null, 'prediction_history does not exist';

  for c in select * from (values
      ('id', 'bigint'), ('user_id', 'uuid'), ('created_at', 'timestamp with time zone'),
      ('inputs', 'jsonb'), ('predicted_output', 'numeric')) as v(col, typ) loop
    assert exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'prediction_history'
        and column_name = c.col and data_type = c.typ
    ), format('column %s (%s) is missing or has a different type', c.col, c.typ);
  end loop;

  assert exists (
    select 1 from pg_constraint
    where conrelid = 'public.prediction_history'::regclass and contype = 'f'
      and confrelid = 'auth.users'::regclass and confdeltype = 'c'
  ), 'user_id foreign key to auth.users (on delete cascade) is missing';

  assert exists (
    select 1 from pg_indexes
    where schemaname = 'public' and tablename = 'prediction_history' and indexdef ilike '%(user_id, created_at DESC)%'
  ), 'index on (user_id, created_at desc) is missing';

  assert (select relrowsecurity from pg_class where oid = 'public.prediction_history'::regclass),
    'row level security is not enabled';

  select count(*) into n from pg_policies where schemaname = 'public' and tablename = 'prediction_history';
  assert n = 1, format('expected exactly 1 policy, found %s', n);
  assert exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'prediction_history'
      and policyname = 'prediction history select own' and cmd = 'SELECT' and roles = '{authenticated}'
  ), 'select-own policy for role authenticated is missing';

  assert has_table_privilege('service_role', 'public.prediction_history', 'insert'), 'service_role cannot insert';
  assert has_table_privilege('service_role', 'public.prediction_history', 'select'), 'service_role cannot select';
  assert has_table_privilege('authenticated', 'public.prediction_history', 'select'), 'authenticated cannot select';
  assert not has_table_privilege('authenticated', 'public.prediction_history', 'insert'), 'authenticated can insert';
  assert not has_table_privilege('authenticated', 'public.prediction_history', 'update'), 'authenticated can update';
  assert not has_table_privilege('authenticated', 'public.prediction_history', 'delete'), 'authenticated can delete';
  assert not has_table_privilege('anon', 'public.prediction_history', 'select'), 'anon can read';

  raise notice 'prediction_history verification passed';
end $$;
