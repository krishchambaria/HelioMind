# HelioMind – Supabase migrations

Migrations live in `supabase/migrations/` (applied in filename order). Nothing here has been pushed to any remote
project automatically; a file existing locally does **not** mean the remote database has it.

## Prediction history
`public.prediction_history` is created by `0001`, re-asserted (idempotently) by `0006`, and ensured by
`0007_ensure_prediction_history.sql` (same table, policy and index names – never a second table or policy).
Users can only read their own rows; the backend writes with the service role.

## Deploy (Supabase CLI) – do each step deliberately
```
supabase --version
supabase link --project-ref <your-project-ref>     # once; prompts for the database password
supabase migration list                            # compare Local vs Remote versions (read-only)
supabase db push --dry-run                         # shows which migrations WOULD run (read-only)
supabase db push                                   # applies pending migrations to the linked remote database
```
If `migration list` shows a migration whose objects already exist remotely (it was applied by hand in the SQL
editor), record it instead of re-running it: `supabase migration repair --status applied <version>` (e.g. `0001`).
Pending migrations run in order, so `0003` (which references `prediction_history` and `credit_transactions`) runs
before `0007`; if those tables are missing remotely, do not push – see the report for the safe order.

## Verify (read-only unless stated)
| What | How |
| --- | --- |
| Backend can reach each table, required columns exist, latest-prediction query runs | `cd backend && python -m scripts.check_supabase` |
| Table, columns, FK, index, RLS, policy and grants | `psql "<db connection string>" -f supabase/tests/prediction_history_verify.sql` (read-only, raises on failure) |
| Save / latest / user isolation / anon denial | `supabase/tests/prediction_history_rls.sql` (writes inside a transaction that is rolled back; run only when you accept that) |


## Per-account ThingSpeak Live Monitoring (0008)

Apply `migrations/0008_per_user_thingspeak_channels.sql` to the linked Supabase project before deploying the updated backend. It creates a private `solar_channels` table. Only the backend service-role client can read or write this table; browser clients cannot retrieve ThingSpeak Read API keys.

Each HelioMind account can link one unique ThingSpeak channel. The backend syncs readings into `sensor_readings` using the authenticated user's ID, and all monitoring queries remain scoped to that ID.
