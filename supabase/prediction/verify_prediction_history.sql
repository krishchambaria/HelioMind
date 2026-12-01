-- HelioMind: READ-ONLY checks. Run in the Supabase SQL Editor (works before and after the fix).

-- 1. Which of the tables the backend needs exist? (null = missing)
select t as table_name, to_regclass('public.' || t) as exists_as
from unnest(array['prediction_history','credit_transactions','savings_history','energy_records',
                  'sensor_readings','solar_tracker_readings','user_settings','profiles']) as t;

-- 2. Do the columns added by migrations 0003 / 0004 exist? (0 rows for a table = that migration is NOT applied)
select table_name, column_name
from information_schema.columns
where table_schema = 'public'
  and ((table_name = 'credit_transactions' and column_name in ('billing_period','prediction_id','energy_kwh','description'))
    or (table_name = 'savings_history'     and column_name in ('billing_period','generation_kwh','consumption_kwh','tariff_per_kwh')))
order by table_name, column_name;

-- 3. prediction_history: columns, RLS and policies (after the fix)
select column_name, data_type from information_schema.columns
where table_schema = 'public' and table_name = 'prediction_history' order by ordinal_position;
select relrowsecurity as rls_enabled from pg_class where oid = to_regclass('public.prediction_history');
select policyname, cmd, roles from pg_policies where schemaname = 'public' and tablename = 'prediction_history';

-- 4. Row counts per user (never shows prediction contents)
select user_id, count(*) as predictions, max(created_at) as latest
from public.prediction_history group by user_id order by latest desc;
