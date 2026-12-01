# HelioMIND – manual Supabase auth & isolation test (two accounts)

Run against a Supabase TEST project (never production). Prerequisites: migrations 0001–0006 applied, then
`supabase/tests/*.sql` run in the SQL editor (each prints "... passed" and rolls back); Auth → URL Configuration
contains `http://localhost:5173`; backend and frontend running with that project's keys; two real mailboxes (A, B).
Record PASS/FAIL per row. Do not mark a row PASS without observing it.

| # | Step | Expected |
|---|------|----------|
| 1 | Register A with a weak password (`abc`) | Inline validation, no request sent |
| 2 | Register A with valid data | "Verify your email" panel with instructions; resend button disabled for 60 s |
| 3 | Register A again (same email) | "An account with this email already exists." |
| 4 | Sign in as A before confirming | Unconfirmed message + "Resend Confirmation Email" |
| 5 | Click Resend twice quickly | One email; button shows countdown; no duplicate sends |
| 6 | Open the confirmation link, sign in as A | Lands on Dashboard |
| 7 | Sign in with a wrong password | "Incorrect email or password." |
| 8 | Forgot password with an invalid address | Red inline error, no request |
| 9 | Forgot password with A's email | Green "Password reset link sent successfully! …"; button disabled during request and 60 s after |
| 10 | Forgot password with an unregistered address | Same green message (Supabase hides account existence) unless the project exposes `user_not_found` |
| 11 | Open the reset link, set mismatched passwords, then a weak one | Validation errors |
| 12 | Set a valid new password | Success message, redirect to Login; old password rejected, new one works |
| 13 | Open the reset link a second time | "Link invalid or expired" |
| 14 | Logout; press Back; open `/dashboard` | Redirected to `/login` |
| 15 | Sign in with "Remember me" on, close and reopen the browser | Still signed in; with it off, signed out |
| 16 | Signed out, visit `/ml-prediction`, `/profile` | Redirected to `/login` |
| 17 | Call any `/api/v1/...` endpoint without a token, then with a garbage token | 401 both times |

## Isolation (two accounts)
1. As A: run an ML prediction, process Energy Credits for one month, calculate Savings for the same month.
2. As B (separate browser profile): Dashboard, Energy Credits, Savings, Analytics and ML history must show
   "No Data Available" — none of A's rows.
3. In B's browser console, with B's session, query with the anon client:
   `await supabase.from('credit_transactions').select('*')`, same for `savings_history`, `prediction_history`,
   `sensor_readings`, `profiles`. Expected: only B's rows (empty for tables B has not used).
4. Same console: `supabase.from('sensor_readings').insert({data:{v:1}})`, `supabase.from('credit_transactions')
   .insert({type:'earned',points:1000})`, `supabase.from('prediction_history').insert({inputs:{}})`.
   Expected: permission-denied errors for all.
5. `supabase.from('profiles').update({full_name:'x'}).eq('id','<A user id>')` as B → 0 rows changed.
6. Confirm A's data is unchanged afterwards.
