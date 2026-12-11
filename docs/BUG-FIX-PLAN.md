# ShiftDesk — Bug Fix Plan

Audit date: 11 Dec 2026 · Audited commit: `509743f`
Scope: security, payroll/attendance correctness, workflow bugs, half-built features, ops config.

This file is the single source of truth for the fix work. Each issue has:
**Severity · Where · What goes wrong · Root cause · Fix (step by step) · Tests · Done when**.

Work through it **in the order given in §0.3**. Do not batch unrelated fixes into one PR.

---

## 0. Ground rules (read before touching anything)

### 0.1 Rules for every change

1. **Never edit a migration that has already been applied** to any Supabase project (staging or prod).
   Every database fix is a **new** migration file in `supabase/migrations/`, named
   `YYYYMMDDHHMMSS_short_name.sql`, with a timestamp **later than every existing file** and **unique**
   (see BUG-07 — duplicate timestamps already exist).
   Suggested range for this plan: `20261211090000` onwards, incrementing by `1000` per file.
2. Redefining a SQL function: copy the **latest** definition (search all migrations, take the newest
   file that defines it), then `create or replace` it in the new migration. Never start from an older copy.
   - `calculate_wage_period` → latest is `20261210200000_tds_oncall_toggle.sql`
   - `shifts_write` policy → latest is `20261210150000_edit_published_shift_permission.sql`
   - `attendance_records_insert/_update` → latest is `20261210080000_backdated_attendance_entry.sql`
   - Always run `grep -rn "function <schema>.<name>" supabase/migrations` to confirm before you copy.
3. Every SECURITY DEFINER function keeps `set search_path = ''` and fully-qualified names (`public.x`, `app.x`).
4. Next.js here is **v16** with breaking changes. Per `AGENTS.md`, read the relevant guide in
   `node_modules/next/dist/docs/` before changing routes, server actions, or `proxy.ts`.
5. After `types` change in the DB, regenerate `src/types/database.ts` (Supabase CLI `gen types`) in the same PR.
6. Each PR must pass, locally:
   ```bash
   npx next typegen && npm run typecheck && npm run lint && npm test && npm run build
   ```
   (`npx next typegen` is required first — see BUG-24.)
7. Each fix ships with a test. Pure TS logic → vitest `*.test.ts` next to the file.
   SQL behaviour → a SQL test script under `supabase/tests/` (create the folder; use pgTAP if the
   Supabase CLI is set up, otherwise a plain `.sql` script with `do $$ ... assert ... $$`) run against a
   local `supabase start` stack.

### 0.2 Severity key

| Tag | Meaning |
| --- | --- |
| **P0** | Fraud / account takeover / money paid wrongly. Fix this week. |
| **P1** | Wrong data or privilege escalation inside a tenant. Fix within 2 weeks. |
| **P2** | Workflow breaks or edge-case data errors. Fix within the month. |
| **P3** | Hygiene, hardening, low-impact. Backlog. |

### 0.3 Order of work (one PR per line)

| # | PR | Issues |
| --- | --- | --- |
| 1 | Lock down doctor writes to attendance | BUG-01 |
| 2 | Payroll recalculation drops stale doctors | BUG-02 |
| 3 | Atomic OTP / provisioning attempt counting | BUG-03 |
| 4 | Fix duplicate migration versions | BUG-07 |
| 5 | User-management privilege ceiling | BUG-04 |
| 6 | Shift edit keeps attendance consistent | BUG-05 |
| 7 | Overnight typed-time anchoring + trusted date | BUG-06, BUG-13 |
| 8 | Branch-scoped & publish-gated RLS | BUG-08 |
| 9 | Password lockout hardening | BUG-09 |
| 10 | `withdraw_offer` NULL bypass | BUG-10 |
| 11 | Leave withdrawal with rotating templates | BUG-11 |
| 12 | Overlapping two-way swap | BUG-12 |
| 13 | Offer re-rejection loop | BUG-14 |
| 14 | Auto-checkout starvation | BUG-15 |
| 15 | Leave request concurrency + quota | BUG-16, BUG-17 |
| 16 | Late alert duplicate, regularisation atomicity | BUG-18, BUG-19 |
| 17 | Product gaps: suspension, plan limits, SMS/WA | BUG-20, BUG-21, BUG-22 |
| 18 | Hardening & hygiene | BUG-23 … BUG-28 |

Before PR 1, do the **ops checklist in §6** — it costs nothing and some of it may already be broken in production.

---

## 1. P0 — fix this week

### BUG-01 · Doctors can rewrite their own attendance and pay through the REST API

- **Severity:** P0 (payroll fraud)
- **Where:** `supabase/migrations/20261210080000_backdated_attendance_entry.sql:133-160`
- **What goes wrong:** Any logged-in doctor can call Supabase directly with the public key and their own JWT:
  ```
  PATCH /rest/v1/attendance_records?doctor_id=eq.<own id>
  { "regular_minutes": 600, "ot_minutes": 240, "late_treatment": "waived" }
  ```
  The update succeeds, and `calculate_wage_period` pays it. They can also change `shift_id` to attach
  the row to another shift, or insert a fresh row with `checkin_mode_used='self'` and any times.
- **Root cause:** The insert policy allows `doctor_id = app.current_doctor_id() and checkin_mode_used = 'self'`.
  The update policy's USING allows `doctor_id = app.current_doctor_id()`, and its WITH CHECK only checks
  `entity_id`. This re-opened what `20261115220000_request_writes_through_functions.sql:46-75` had closed.
  There is no column guard trigger on `attendance_records`.
- **Why the fix is safe:** The doctor's own check-in path already writes through the **service-role**
  client: `src/lib/timesheets/record.ts:44` →
  `const supabase = times.mode === "self" ? createAdminClient() : await createClient();`
  So doctors do not need any RLS write access.

**Fix — steps**

1. Audit every write to `attendance_records` that runs with the **user** client:
   ```bash
   grep -rn 'from("attendance_records")' src | grep -v select
   ```
   Known locations: `src/lib/timesheets/record.ts:144` (upsert), `src/lib/timesheets/actions.ts:103,131,263`,
   `src/lib/timesheets/clock-actions.ts:91`. Read each. Any write reachable by a **doctor** login that does
   not go through `record(..., { mode: "self" })` must be moved to `record()` in self mode
   (service role, after the server action has already checked `shift.doctor_id === user.doctorId`).
2. New migration `20261211090000_lock_doctor_attendance_writes.sql`:
   ```sql
   drop policy attendance_records_insert on attendance_records;
   create policy attendance_records_insert on attendance_records
     for insert to authenticated
     with check (
       entity_id = (select app.current_entity_id())
       and (
         (select app.has_permission('timesheets.manage'))
         or (select app.has_permission('timesheets.backdate'))
         or (select app.has_permission('timesheets.edit'))
       )
     );

   drop policy attendance_records_update on attendance_records;
   create policy attendance_records_update on attendance_records
     for update to authenticated
     using (
       entity_id = (select app.current_entity_id())
       and (
         (select app.has_permission('timesheets.manage'))
         or (select app.has_permission('timesheets.backdate'))
         or (select app.has_permission('timesheets.edit'))
       )
     )
     with check (
       entity_id = (select app.current_entity_id())
       and (
         (select app.has_permission('timesheets.manage'))
         or (select app.has_permission('timesheets.backdate'))
         or (select app.has_permission('timesheets.edit'))
       )
     );
   ```
3. Same migration — add an immutability guard so nobody (except service role) can re-point a row:
   ```sql
   create or replace function app.guard_attendance_identity()
   returns trigger language plpgsql set search_path = '' as $$
   begin
     if auth.uid() is null then return new; end if; -- service role / cron
     if new.shift_id   is distinct from old.shift_id
     or new.doctor_id  is distinct from old.doctor_id
     or new.entity_id  is distinct from old.entity_id then
       raise exception 'Attendance cannot be moved to another shift or doctor' using errcode = '42501';
     end if;
     return new;
   end $$;

   create trigger attendance_identity_guard
     before update on attendance_records
     for each row execute function app.guard_attendance_identity();
   ```
   Check trigger ordering against `stamp_attendance_from_shift` (fires on `update of shift_id`) —
   triggers fire alphabetically; the guard raises first, which is what we want.
4. Also check whether a doctor holding *no* timesheet permission needs `delete` — grep the delete policy
   (`attendance_records_delete`) and make sure it does not include `current_doctor_id()`.

**Tests**
- SQL test: as a doctor JWT (`set local role authenticated; set local request.jwt.claims = '{...}'`),
  `update attendance_records set regular_minutes = 999 where doctor_id = <self>` → 0 rows affected.
- SQL test: insert with `checkin_mode_used='self'` as doctor → RLS error.
- SQL test: as `timesheets.edit` holder, update `shift_id` → 42501.
- Manual: doctor self check-in and check-out in the app still work end to end.

**Done when** a doctor JWT cannot insert/update any attendance row via REST, and self check-in/out still work.

**After deploy:** run a one-off audit query in prod to look for past abuse:
```sql
select a.id, a.doctor_id, a.shift_id, a.regular_minutes, a.ot_minutes, a.updated_at
from attendance_records a
join shifts s on s.id = a.shift_id
where a.regular_minutes > extract(epoch from (s.ends_at - s.starts_at))/60 + 60
   or a.late_treatment = 'waived' and a.updated_at > a.created_at + interval '1 day';
```
Cross-check suspicious rows against `audit_logs`.

---

### BUG-02 · Payroll recalculation keeps doctors who no longer qualify

- **Severity:** P0 (overpayment)
- **Where:** `public.calculate_wage_period` — latest copy in
  `supabase/migrations/20261210200000_tds_oncall_toggle.sql:47-130`
- **What goes wrong:** Calculate March with Dr A on the roster → A gets a `fee_calculations` row. Then
  reassign/swap all of A's March shifts, or set `doctors.wage_calc_enabled = false`, and recalculate.
  A's row is untouched (old minutes, old fee). `refresh_fee_totals` re-totals it, Lock freezes it,
  it is paid and it shows in YTD.
- **Root cause:** The function only does `insert ... on conflict (wage_period_id, doctor_id) do update`.
  It never handles doctors who have dropped out of `per_doctor`.
- **Constraint:** `fee_line_items` references `fee_calculations` with `on delete cascade`
  (`20261115082101_wage_and_fee.sql:189-190`). Deleting a row would silently delete manual
  adjustments and incentives. **So do not delete; zero it out.**

**Fix — steps**

1. New migration `20261211091000_wage_recalc_zero_stale.sql`. Copy the full latest `calculate_wage_period`.
2. Immediately **after** the `insert ... on conflict ...` statement and **before** `get diagnostics`
   (move `get diagnostics` up so the count still reflects the upsert), add:
   ```sql
   update public.fee_calculations fc
   set regular_minutes = 0,
       ot_minutes = 0,
       effective_minutes = 0,
       gross_professional_fee = 0,
       days_worked = 0,
       total_workable_days = 0,
       ot_days = 0,
       lates_waived = 0,
       lates_deducted = 0,
       probable_income = 0
   where fc.wage_period_id = v_period.id
     and fc.branch_id = p_branch_id
     and not exists (
       select 1
       from public.shifts s
       join public.doctors d on d.id = s.doctor_id and d.wage_calc_enabled
       where s.entity_id = v_entity
         and s.branch_id = p_branch_id
         and s.day_type = 'working'
         and s.shift_date >= v_month and s.shift_date < v_next
         and s.doctor_id = fc.doctor_id
     );
   ```
   (This repeats the `shifts_in` filter because the CTE goes out of scope after the insert. Keep the two
   filters identical — add a comment saying so.)
3. Optional but recommended: if a zeroed row has **no** `fee_line_items`, delete it so it disappears from
   the payroll UI:
   ```sql
   delete from public.fee_calculations fc
   where fc.wage_period_id = v_period.id and fc.branch_id = p_branch_id
     and fc.effective_minutes = 0 and fc.gross_professional_fee = 0
     and not exists (select 1 from public.fee_line_items li where li.fee_calculation_id = fc.id)
     and not exists (<same shifts filter as above>);
   ```
4. `perform public.refresh_fee_totals(v_period.id);` must run **after** both statements (it already
   comes after; keep it there).
5. UI: in `src/app/app/wage/page.tsx` / `src/app/app/wage/[feeId]/page.tsx`, a row with
   `effective_minutes = 0` and line items should render a muted "No shifts this month — adjustments only" note.

**Tests**
- SQL: create period, 2 doctors with shifts, calculate → 2 rows. Reassign doctor B's shifts to A,
  recalculate → B's row has `gross_professional_fee = 0` (or is gone if no line items). Total = A only.
- SQL: B has a manual adjustment line item → B's row kept with zero fee, adjustment still present.
- SQL: set `wage_calc_enabled = false` for A → recalculation zeroes A.

**Done when** the payroll total after recalculation equals the sum over doctors who actually have
qualifying shifts (plus manual adjustments).

**Immediate manual workaround (until shipped):** before locking any month, compare the payroll doctor
list against the roster for that branch/month.

---

### BUG-03 · Sign-in OTP (and provisioning code) can be brute-forced with parallel requests

- **Severity:** P0 (account takeover across all tenants)
- **Where:** `src/lib/auth/otp.ts:262-285` (`verifyOtpAction`), `src/lib/auth/otp.ts:233-236` (resend
  resets `attempts: 0`), `src/lib/provisioning/actions.ts:96-104` (same pattern)
- **What goes wrong:** `verifyOtpAction` reads the challenge, compares the code, then writes
  `attempts + 1` in a separate statement. 1,000 parallel requests on the same `sd_otp` cookie all read
  `attempts = 0`, each gets a guess. With 6 digits (1,000,000 space) and several challenges per window,
  an attacker who knows a username can take the account. A resend resets attempts to 0.
- **Root cause:** Non-atomic read-modify-write on `sign_in_otp_challenges.attempts`.

**Fix — steps**

1. New migration `20261211092000_atomic_otp_attempts.sql` — add a function that atomically consumes one
   attempt and returns whether a guess is still allowed:
   ```sql
   create or replace function public.consume_otp_attempt(p_challenge_id uuid, p_max int)
   returns table (allowed boolean, attempts int, code_hash text)
   language plpgsql security definer set search_path = '' as $$
   begin
     return query
     update public.sign_in_otp_challenges c
     set attempts = c.attempts + 1,
         burned_at = case when c.attempts + 1 >= p_max then now() else c.burned_at end
     where c.id = p_challenge_id
       and c.burned_at is null
       and c.expires_at > now()      -- use the real expiry column name
       and c.attempts < p_max
     returning true, c.attempts, c.code_hash;
   end $$;
   revoke all on function public.consume_otp_attempt(uuid, int) from public, anon, authenticated;
   grant execute on function public.consume_otp_attempt(uuid, int) to service_role;
   ```
   (Check the real column names in `20261210190000_sign_in_otp_and_lockout.sql:40-77` before writing this.)
2. In `verifyOtpAction`: call `admin.rpc("consume_otp_attempt", { p_challenge_id, p_max: MAX_OTP_ATTEMPTS })`
   **before** comparing the code. If no row is returned → treat as burned (clear cookie, return to
   `identify`). Compare `sha256(code)` against the **returned** `code_hash`. On success, mark the
   challenge used (`burned_at = now()`), in a single `update ... where burned_at is null returning id`,
   and only sign in if that update returned a row (prevents two winning parallel requests).
3. Resend: **do not** reset `attempts` to 0. Instead, either keep the counter across resends
   (preferred: cap total guesses per challenge at e.g. 5 across all sends), or create a new challenge
   row and burn the old one. Remove `attempts: 0` from the update at `otp.ts:235`.
4. Add a per-account cap across challenges: refuse verification if the account has ≥ 10 failed OTP
   events in the last hour (use `auditSignInEvent` rows or a new count on challenges).
5. Apply the exact same pattern to `src/lib/provisioning/actions.ts:96-104` with a
   `consume_provisioning_attempt` function on `provisioning_challenges`.

**Tests**
- vitest/integration: fire 50 concurrent `verifyOtpAction` calls with wrong codes on one challenge →
  exactly `MAX_OTP_ATTEMPTS` are evaluated, the rest return "expired or tried too many times".
- Resend after 4 wrong guesses → the 5th guess burns it (attempts not reset).
- Correct code twice in parallel → only one session is created.

**Done when** the total number of code comparisons per challenge can never exceed `MAX_OTP_ATTEMPTS`,
regardless of concurrency or resends.

---

## 2. P1 — fix within 2 weeks

### BUG-04 · Anyone with `users.manage` can escalate privileges inside the tenant

- **Severity:** P1
- **Where:** `supabase/migrations/20261115120000_guard_privilege_escalation.sql:22-70`
  (`app.guard_user_write`), `src/lib/users/actions.ts:60-79` (`checkReferences`),
  `src/lib/users/actions.ts:288-333` (`resetPasswordAction`), `user_branches` policies in
  `20261115081054_rls_tenancy.sql:254-292`
- **What goes wrong:**
  - A branch manager creates a new user with a role that has every permission, sets its password, signs in as it.
  - They set `is_approver = true` on themselves (unguarded column).
  - They insert `user_branches` rows giving themselves every branch.
  - They reset the password of a more-privileged non-admin (e.g. an HR head) and log in as them.
- **Root cause:** The guard only stops changes to **your own** role/admin/active flag and to entity admins.
  There is no "you can only grant what you hold" rule.

**Fix — steps**

1. New migration `20261211093000_permission_ceiling.sql`. Add helper:
   ```sql
   create or replace function app.role_within_caller(p_role_id uuid)
   returns boolean language sql stable security definer set search_path = '' as $$
     select (select app.is_entity_admin())
         or not exists (
              select 1 from public.role_permissions rp
              where rp.role_id = p_role_id
                and not (select app.has_permission(rp.permission_code))
            );
   $$;
   ```
2. Extend `app.guard_user_write` (copy the latest version and `create or replace`):
   - On INSERT and on UPDATE where `new.role_id is distinct from old.role_id`:
     `if not app.role_within_caller(new.role_id) then raise ... 42501`.
   - On UPDATE of **another** user whose **current** role is not within the caller
     (`not app.role_within_caller(old.role_id)`): refuse any change. This blocks editing
     more-privileged users.
   - Add `is_approver` to the list of self-protected columns
     (`old.id = actor_id and new.is_approver is distinct from old.is_approver` → refuse) and require
     non-admins to hold `users.manage` **and** `requests.approve` (or whatever the approval permission
     code is — check `permissions` seed) to set it on others.
3. Guard role editing: a trigger on `role_permissions` insert that refuses a permission the caller does not
   hold (unless entity admin). Otherwise a manager just edits a role to add permissions.
4. `user_branches`: change the write policy so non-admins can only insert rows for branches they are
   themselves assigned to, and never for their own `user_id`.
5. `resetPasswordAction` (`src/lib/users/actions.ts:288`): after reading `target`, also read the
   target's `role_id` and call `rpc('role_within_caller', { p_role_id })`; refuse if false. Also refuse
   resetting your own password through this path (use change-password instead).
6. `checkReferences` (`users/actions.ts:60`): add the same ceiling check for `roleId` so the UI gives a
   friendly error before the DB refuses.
7. UI: in `src/app/app/users/user-form.tsx` and `roles/permission-grid.tsx`, hide/disable roles and
   permissions the caller cannot grant.

**Tests**
- SQL: manager without `wage.manage` assigns a role containing `wage.manage` → 42501.
- SQL: manager sets own `is_approver` → 42501.
- SQL: manager adds `role_permissions` row with permission they lack → 42501.
- SQL: manager inserts `user_branches` for self → refused.
- Action: manager resets password of a user whose role exceeds theirs → error, password unchanged.

**Done when** no non-admin can create, edit, or take over an account with more power than themselves.

---

### BUG-05 · Editing or deleting a shift that already has attendance corrupts pay

- **Severity:** P1
- **Where:** `src/lib/schedule/actions.ts` — `saveShiftAction` (around lines 353-385 for working-day edit and
  512-536 for switching to off/weekly-off), `removeShift` (~617-646);
  trigger `stamp_attendance_from_shift` in `20261115081720_attendance.sql:181-183`
  (`before insert or update of shift_id on attendance_records` — it does **not** fire when the shift changes).
- **What goes wrong:**
  - A. Shift 09:00–17:00, doctor clocks in/out, `regular_minutes = 480`. Manager edits shift to 09:00–13:00.
    Attendance keeps 480 and the old `scheduled_out_at` → 8 h paid.
  - B. Changing the branch leaves `attendance_records.branch_id` stale → wrong RLS scope and branch reports.
  - C. Changing a worked day to `off_day` → wage run filters `day_type = 'working'` → worked hours vanish from pay.
  - D. `removeShift` only checks attendance when the shift is **published**; self check-in does not require
    published. Deleting a checked-in **draft** shift cascade-deletes the attendance.

**Fix — steps**

1. In `saveShiftAction`, before applying any edit, load attendance with the **admin** client (as
   `removeShift` already does, see comment at line ~601-605):
   ```ts
   const { data: att } = await admin.from("attendance_records")
     .select("id, actual_in_at, actual_out_at").eq("shift_id", shiftId).maybeSingle();
   const hasAttendance = !!att?.actual_in_at;
   ```
2. If `hasAttendance`:
   - **Refuse** changing `day_type` away from `working`, changing `doctor_id`, and changing `branch_id`.
     Error: "This shift has a recorded check-in. Correct or remove the attendance first."
   - **Allow** time changes, but after the shift update succeeds, call `record(user, shiftId, { actualIn,
     actualOut, status, mode: <existing mode>, backdated: true, reason: "Shift times changed" })` with the
     **existing** actual times so `record()` recomputes `scheduled_in_at/out_at`, `regular_minutes`,
     `ot_minutes`, `late_minutes` against the new schedule.
3. In `removeShift` (~line 617): remove the `publish_status === 'published'` condition around the
   attendance check. Any shift with `actual_in_at` must be refused, draft or not.
4. DB backstop (new migration `20261211094000_shift_attendance_consistency.sql`): a trigger on `shifts`
   `before update` that raises if attendance with `actual_in_at` exists and `day_type`, `doctor_id` or
   `branch_id` changes; and `before delete` that raises if such attendance exists. This also protects the
   swap/offer/leave functions (leave approval should already skip worked days — verify `apply_leave_decision`).
   Keep `auth.uid() is null` (service role) able to bypass for admin repair scripts.

**Tests**
- Action test: edit times on a worked shift → attendance minutes recomputed.
- Action test: switch worked shift to off_day → refused.
- Action test: delete a draft shift with check-in → refused.
- SQL: update `shifts.branch_id` where attendance exists → exception.

**Done when** attendance always matches its shift, and no edit/delete silently removes worked hours.

---

### BUG-06 · Overnight shifts: a typed arrival after midnight pays ₹0

- **Severity:** P1
- **Where:** `src/lib/timesheets/actions.ts:61-68` (`readTime`) and its use at ~224-225;
  `src/lib/regularisation/actions.ts:57-60`
- **What goes wrong:** Shift 22:00–06:00 on date D. Doctor arrives 00:30 on D+1. Typed `in=00:30`,
  `out=06:00`. Both anchor to D (before the scheduled start) → late = 0, big early-out, `effectiveOut`
  clamped to `effectiveIn`, `regular_minutes = 0`. Mirror: a 00:00 start with arrival 23:50 the evening
  before → ~1430 minutes late.
- **Root cause:** `readTime` anchors the **check-in** to `shift_date` always; only check-out rolls over.

**Fix — steps**

1. Pull the logic into a pure, testable helper in `src/lib/timesheets/anchor.ts`:
   ```ts
   /** Pick the calendar day for a typed "HH:MM" that is closest to the scheduled instant. */
   export function anchorNear(value: string, scheduled: Date, shiftDate: string, tz: string): Date {
     const candidates = [-1, 0, 1].map((d) => zonedInstant(addDays(shiftDate, d), value, tz));
     return candidates.reduce((best, c) =>
       Math.abs(c.getTime() - scheduled.getTime()) < Math.abs(best.getTime() - scheduled.getTime()) ? c : best);
   }
   ```
2. In `correctAttendanceAction`, load the shift's `shift_date, start_time, end_time` (also needed for BUG-13),
   compute `scheduledIn = zonedInstant(shift_date, start_time, tz)` and `scheduledOut` (rolled +1 day if
   `end_time <= start_time`).
   - `actualIn = anchorNear(inValue, scheduledIn, shift_date, tz)`
   - `actualOut = anchorNear(outValue, scheduledOut, shift_date, tz)`, then if `actualOut <= actualIn`,
     add one day.
3. Apply the same helper in `src/lib/regularisation/actions.ts:57-60` (`start` and `end`).
4. Keep the 16-hour cap; add a "check-in more than 6 h from scheduled start" soft error asking the user to confirm.

**Tests** (`anchor.test.ts`, Asia/Kolkata)
- 22:00–06:00 shift on D, in `00:30` → D+1 00:30; out `06:00` → D+1 06:00; regular ≈ 330 min.
- 00:00–08:00 on D, in `23:50` → D-1 23:50 (10 min early, not 1430 late).
- Normal 09:00–17:00, in `09:10`, out `17:05` → same day.

**Done when** all three tests pass and regularisation uses the same helper.

---

### BUG-07 · Duplicate migration version numbers

- **Severity:** P1 (a fresh environment can silently miss security policies)
- **Where:**
  - `20261209180000_schedule_self_permission.sql` and `20261209180000_user_employee_id.sql`
  - `20261210150000_edit_published_shift_permission.sql` and `20261210150000_message_templates_module.sql`
- **What goes wrong:** Supabase records applied migrations by version number. Applying both files with the
  same version can fail on a duplicate key, or the second is treated as already applied and skipped.
  Result: the `shifts_write` published-shift gate or the `channel_templates` tables/policies might be
  missing on some environment.

**Fix — steps**

1. Check what each remote project actually has:
   ```bash
   supabase migration list --linked
   ```
   and in SQL: `select version, name from supabase_migrations.schema_migrations order by version;`
2. Verify the objects exist on prod/staging:
   ```sql
   select policyname, qual from pg_policies where tablename = 'shifts' and policyname = 'shifts_write';
   select to_regclass('public.channel_templates');
   select column_name from information_schema.columns where table_name='users' and column_name='employee_id';
   ```
   Note which of the 4 files really ran.
3. Rename the **second** file of each pair to a unique version just after the first:
   - `20261209180000_user_employee_id.sql` → `20261209180001_user_employee_id.sql`
   - `20261210150000_message_templates_module.sql` → `20261210150001_message_templates_module.sql`
4. On each remote where the renamed one **already ran**, mark it applied without re-running:
   ```bash
   supabase migration repair --status applied 20261209180001
   supabase migration repair --status applied 20261210150001
   ```
   Where it **did not** run, push normally so it applies.
5. Add a CI guard: a tiny script (e.g. `scripts/check-migrations.mjs`, run in `npm test` or CI) that
   fails if two files in `supabase/migrations` share the 14-digit prefix.

**Done when** every migration has a unique version, all remotes show the same list, and CI blocks duplicates.

---

### BUG-08 · `shifts_write`, `doctors_write` and attendance policies ignore branch scope and publish permission

- **Severity:** P1
- **Where:** `shifts_write` latest in `20261210150000_edit_published_shift_permission.sql:88-108`;
  `doctors_write` in `20261210130000_doctors_manage_oncall_permission.sql:33`;
  attendance policies (BUG-01 file)
- **What goes wrong:**
  - A scheduler limited to Branch A can insert shifts for Branch B, or move a shift's `branch_id` to B.
  - A scheduler **without** `schedule.publish` can set `publish_status = 'published'` directly, or insert an
    already-published row (also skipping the edit-published gate).
- **Root cause:** WITH CHECK only checks `entity_id` + `schedule.manage`.

**Fix — steps**

1. Find the existing branch-scope helper (introduced in
   `20261126120000_branch_scoped_people_and_branches.sql`; grep `can_access_branch` / `user_branch`).
   Use it — do not write a new one.
2. New migration `20261211095000_branch_scoped_writes.sql`:
   - `alter policy shifts_write` → add to **both** USING and WITH CHECK:
     `and (select app.<branch_helper>(branch_id))`.
   - Add to WITH CHECK:
     ```sql
     and (publish_status <> 'published' or (select app.has_permission('schedule.publish')))
     ```
   - Because WITH CHECK can't see OLD, also add a `before insert or update` trigger on `shifts` that
     refuses `new.publish_status = 'published' and (tg_op = 'INSERT' or old.publish_status <> 'published')`
     unless `app.has_permission('schedule.publish')` (service role bypass via `auth.uid() is null`).
   - Same branch scoping for `doctors_write` (doctor's branch assignment table) and for the attendance
     insert/update policies from BUG-01 (`branch_id`).
3. Check `publishWeekAction` / `publishShiftAction` in `src/lib/schedule/actions.ts:196,685` still work
   (they should; they run as a user with `schedule.publish`).

**Tests**: SQL tests for each of the bypasses above → refused; normal scheduler in own branch → OK.

---

### BUG-09 · Password lockout is easy to get around

- **Severity:** P1
- **Where:** `src/lib/auth/sign-in.ts:20-78`; `src/lib/platform/sign-in.ts:20-37`
- **What goes wrong:**
  - Lockout key is `sha256(typed text)`. Username, email, and each phone format (`+91…`, `91…`, `0…`, bare)
    each get their own 5 tries.
  - Lock check happens before the failure is recorded → parallel requests exceed the limit.
  - Platform admin sign-in has **no** lockout.
  - Supabase Auth's `/auth/v1/token?grant_type=password` can be called directly with the public key,
    skipping all of this. Login emails are predictable: `<username>@<orgId>.users.shiftdesk.invalid`
    (`src/lib/users/rules.ts:58`).

**Fix — steps**

1. Key lockout on the **resolved account**, not the typed text: after `resolveSignInAccount(trimmed)`,
   use `sha256(account.userId)` as the key. Keep a second, typed-text key only for unknown identities.
   Check lockout for **both** the typed key and the account key before calling Supabase.
2. Make the count atomic: insert the attempt row **first** (status `pending`), then count rows in the
   window including this one; if `> MAX`, refuse. Delete/mark the row as `success` on success.
   Or move it into a SECURITY DEFINER function `register_password_attempt(p_key text) returns int`
   that inserts and returns the count in one statement.
3. Add per-IP throttling (e.g. 30 failures / 15 min / IP) using the existing `ip` column.
4. Apply the same lockout to `src/lib/platform/sign-in.ts`.
5. Direct-to-Supabase bypass — pick one:
   - **Preferred:** in Supabase dashboard → Auth → Rate Limits, lower "sign-ins per 5 min per IP";
     and enable CAPTCHA (hCaptcha/Turnstile) on password grant; pass the token from the server action.
   - Make login emails non-guessable: add a random suffix when creating users (new users only; existing
     ones can be migrated through the admin API in a script).
6. Document the chosen settings in `README.md` under Authentication.

**Tests**: 5 wrong passwords via username, then via email → 6th attempt locked. Parallel 20 wrong
attempts → at most 5 reach Supabase.

---

## 3. P2 — fix within the month

### BUG-10 · `withdraw_offer` permission check skipped by NULL comparison

- **Where:** `supabase/migrations/20261115180000_shift_request_workflow.sql:463`
- **Problem:** For a staff-posted offer, `o.posted_by_doctor_id` is NULL, and a staff login's
  `app.current_doctor_id()` is NULL. `NULL is distinct from NULL` is **false**, so the `and not
  can_manage_requests_for(...)` branch never runs. Any staff login with zero permissions can withdraw any
  staff-posted offer via `rpc('withdraw_offer')`.
- **Fix:** new migration, `create or replace` the latest `withdraw_offer` with:
  ```sql
  if not (
       (o.posted_by_doctor_id is not null and o.posted_by_doctor_id = app.current_doctor_id())
       or app.can_manage_requests_for(s.doctor_id)
     ) then
    raise exception 'You cannot withdraw this offer.' using errcode = '42501';
  end if;
  ```
  Then grep **all** request functions for the same `is distinct from app.current_doctor_id()` pattern and fix each:
  ```bash
  grep -rn "is distinct from app.current_doctor_id()" supabase/migrations
  ```
- **Test:** staff JWT without permissions → 42501.

### BUG-11 · Withdrawing approved leave restores the wrong day for rotating templates

- **Where:** `supabase/migrations/20261115160000_leave_workflow.sql:240-251` (check for a later redefinition
  first: `grep -rn "function public.withdraw_leave" supabase/migrations`)
- **Problem:** The join on `shift_template_days` uses only `day_of_week`, ignoring `week_index` and the
  template's `cycle_anchor`. With a 2-week rotation, two rows match and Postgres picks either.
- **Fix:** reuse the exact week-selection expression from `generate_shifts` in
  `20261117183445_rotating_shift_templates.sql:58-63`. Ideally extract it into
  `app.template_day_for(p_template_id uuid, p_date date) returns uuid` and call it from both
  `generate_shifts` and the leave withdrawal:
  ```sql
  left join public.shift_template_days td
    on td.id = app.template_day_for(t.id, ld.leave_date)
  ```
- **Test:** 2-week template, Tue working in week 0, weekly-off in week 1. Approve then withdraw leave on a
  week-1 Tuesday → day returns as weekly-off. Repeat for week 0 → working.

### BUG-12 · A two-way swap of shifts at the same time always fails

- **Where:** `20261115180000_shift_request_workflow.sql:105-108` (latest `execute_swap`/approve function — grep to confirm)
- **Problem:** The single `update ... where id in (a.id, b.id)` is checked row by row against the
  non-deferrable exclusion constraint `shifts_no_doctor_overlap`. After the first row, one doctor briefly
  holds both shifts → error `23P01`.
- **Fix (pick one):**
  - **Preferred:** make the constraint deferrable in a new migration:
    ```sql
    alter table shifts drop constraint shifts_no_doctor_overlap;
    alter table shifts add constraint shifts_no_doctor_overlap
      exclude using gist (<same definition as before>) deferrable initially immediate;
    ```
    and in the swap function run `set constraints public.shifts_no_doctor_overlap deferred;` before the update.
    (Copy the exact original `exclude` definition from the scheduling migration.)
  - Or: three-step update — move shift A to a placeholder doctor_id NULL (if nullable) → move B → move A.
- **Test:** A 09–17 at X, B 09–17 at Y same day, swap → succeeds, both shifts reassigned.

### BUG-13 · "Correct time" trusts a date sent by the browser

- **Where:** `src/lib/timesheets/actions.ts:166-200` (`correctAttendanceAction(shiftId, date, ...)`), bound
  in `src/app/app/timesheets/[shiftId]/correction-form.tsx:31`
- **Problem:** `date` comes from a client `.bind` and is never compared to `shift.shift_date`. Posting an
  old shift ID with `date = today` bypasses `backdate_max_days`, and the typed times are anchored on the
  wrong day.
- **Fix:** remove the `date` parameter. Select `shift_date, start_time, end_time` in the shift query at
  ~line 176 and use `shift.shift_date` everywhere `date` was used. Update the `.bind` call in
  `correction-form.tsx`. (Done together with BUG-06.)
- **Test:** call the action with a shift older than the limit → refused regardless of any client input.

### BUG-14 · Rejecting an offer's claimant can bring back an earlier-rejected doctor

- **Where:** `20261115180000_shift_request_workflow.sql:430-437`
- **Problem:** The next winner is "earliest `lost` claim whose doctor ≠ current winner". Rejected winners
  are also `lost`. Claims X, Y: reject X → Y wins; reject Y → X wins again; loop, offer never reopens.
- **Fix:** add a distinct status. New migration:
  - Add `'rejected'` to the claim status check/enum.
  - On reject: `update ... set status = 'rejected' where status = 'won'`.
  - Next winner: `where offer_id = o.id and status = 'lost' order by claimed_at limit 1`.
  - Update any UI labels in `src/components/requests/labels.tsx` for the new status.
- **Test:** X, Y claim; reject X → Y; reject Y → offer `open`, no winner.

### BUG-15 · Auto-checkout can stall for every tenant

- **Where:** `supabase/migrations/20261126170000_rounding_rules_and_auto_checkout.sql:130-150`
  (`run_auto_checkout`)
- **Problem:** Selects the 2,000 oldest open check-ins **across all tenants**, then `continue`s past rows
  where auto-checkout is disabled (the default) or month locked. Once ≥ 2,000 such rows exist, enabled
  tenants' rows are never reached.
- **Fix:** move the filters into the `where` clause so `limit` applies only to actionable rows:
  ```sql
  where a.actual_in_at is not null
    and a.actual_out_at is null
    and a.scheduled_out_at < now()
    and coalesce((coalesce(b.auto_checkout, e.auto_checkout) ->> 'enabled')::boolean, false)
    and not exists (<locked wage period for that branch/month>)
  order by a.scheduled_out_at
  limit 2000
  ```
  Add a partial index:
  `create index on attendance_records (scheduled_out_at) where actual_in_at is not null and actual_out_at is null;`
- **Test:** seed 2,500 open rows on a disabled tenant + 1 on an enabled tenant → the enabled one is closed.

### BUG-16 · Leave requests: double-submit creates duplicates

- **Where:** request-leave function in `20261117174958_backlog_schedule_people.sql:90-125`
- **Problem:** Duplicate-date and quota checks are check-then-insert. Two concurrent submits both pass.
- **Fix:** at the top of the function, after `v_doc` is resolved:
  ```sql
  perform pg_advisory_xact_lock(hashtextextended('leave:' || v_doc.id::text, 0));
  ```
  This serialises leave requests per doctor. Also disable the submit button while pending in
  `src/app/app/leave/new/leave-form.tsx` (use `useFormStatus`).
- **Test:** two parallel calls for the same dates → one succeeds, one gets 23505.

### BUG-17 · Leave quota counts days that are already off

- **Where:** same function, lines ~101-121
- **Problem:** Sat–Mon casual leave where Sun is weekly-off counts 3 days; approval skips Sunday. Wrongly
  flags over-quota and blocks auto-approve.
- **Fix:** before the quota loop, filter `v_dates` to days that have a `working` shift (or, if no shift is
  generated yet, a working template day via `app.template_day_for` from BUG-11). Use that filtered set
  for `days_count` and the quota, but keep the full date list in `leave_request_dates` if the UI needs it.
- **Test:** quota 2, request Sat–Mon with Sun off → not over quota, `days_count = 2`.

### BUG-18 · Late-arrival alert email can be sent twice

- **Where:** `src/lib/timesheets/record.ts:146-155` + `src/lib/email/notify.ts:~440-480`
  (`notifyLateCheckinAlert`)
- **Problem:** `record()` calls the alert on every save with `lateMinutes > 0` — including check-out and
  corrections. The trigger condition `count === occurrences` is still true at check-out.
- **Fix:** only alert when this save **creates** the check-in:
  in `record()`, read the previous `actual_in_at` (it already loads `existing` at ~line 67) and call the
  alert only if `existing?.actual_in_at` was null and the new row has one. Additionally record that an
  alert was sent (e.g. a `late_alert_sent_at` column on attendance, or a row in the notification feed) and
  skip if already sent.
- **Test:** Nth late check-in → 1 email; check-out of same shift → 0 emails.

### BUG-19 · Final regularisation approval is not atomic

- **Where:** `src/lib/regularisation/actions.ts:100-118`
- **Problem:** Attendance is overwritten by `record()` **before** `decide_regularisation` runs. If the
  doctor withdraws in between, or the RPC fails, attendance stays changed while the request is withdrawn/pending.
- **Fix (order swap + compensation):**
  1. Call `decide_regularisation` first. Have it return the request's final state (approved at final step).
  2. Only if it succeeded and it was the final step, call `record(...)`.
  3. If `record()` fails, call a new `revert_regularisation_decision(p_request_id)` RPC (sets status
     back to pending, clears decider) and show the error.
  Better long-term: move the attendance write into `decide_regularisation` itself in SQL so it is one
  transaction — but that means porting the `record()` calculation to SQL, so do the order swap now.
- **Test:** simulate RPC failure → attendance unchanged.

---

## 4. Product gaps (half-built features)

### BUG-20 · "Suspended" subscription doesn't restrict anything; no billing

- **Where:** `src/app/app/settings/subscription.tsx:17` claims "Access is limited until the subscription is
  renewed." No code reads `subscription_status` to enforce it. No payment provider exists.
- **Decide first (business decision):** what "suspended" means. Suggested: read-only (can view, export,
  and clock in/out; cannot create shifts, approve, or run payroll).
- **Fix — steps**
  1. Add `app.entity_is_writable()` SQL function: `subscription_status in ('active','grace')`.
  2. Add `and (select app.entity_is_writable())` to WITH CHECK of write policies on `shifts`,
     `leave_requests` functions, `wage_periods`/`fee_calculations` functions, `users`, `branches`.
     Leave attendance writes (clock in/out) allowed so clinics don't lose attendance data.
  3. In `src/app/app/layout.tsx`, show a persistent banner for `grace` (with `grace_until`) and `suspended`.
  4. In server actions, return a friendly error when the DB returns the RLS violation for suspended tenants.
  5. Add a daily step to `/api/cron/scheduled-alerts` that moves `grace` tenants past `grace_until` to `suspended`.
  6. Billing (Razorpay subscriptions) is a separate project — out of scope here; note it in the roadmap.

### BUG-21 · Marketing site sells doctor limits the app doesn't enforce

- **Where:** `src/lib/site/content.ts:487` ("Up to 4 doctors", ₹199 per extra doctor). The app only caps
  branches (`20261126110000_enforce_plan_branch_cap.sql`).
- **Fix:** either (a) remove the doctor limit from the pricing copy, or (b) add `max_doctors` to the plan
  catalogue and a trigger on `doctors` insert mirroring the branch-cap trigger, plus a UI message on
  `/app/doctors/new`. Decide with the business owner; (a) is a 5-minute change.

### BUG-22 · SMS and automated WhatsApp send nothing

- **Where:** `src/lib/templates/providers.ts:31-48` — returns `not_configured` or `no_adapter`; no adapter exists.
  None of `SMS_*` / `WHATSAPP_*` are in `.env.example`.
- **Fix — steps**
  1. Decide provider (e.g. MSG91 for SMS + DLT; Gupshup / Interakt / Meta Cloud API for WhatsApp).
  2. Implement `sendSms` / `sendWhatsAppApi` adapters with `fetch`, 10 s timeout, and return
     `{ ok, error, providerMessageId }`.
  3. Add the env vars to `.env.example` with comments (server-only).
  4. Until done: in the Message Templates UI, mark SMS and WhatsApp API channels "Not available yet" and
     prevent enabling them, so admins don't rely on them.

---

## 5. P3 — hardening and hygiene

| ID | Where | Problem | Fix |
| --- | --- | --- | --- |
| **BUG-23** | `src/lib/provisioning/gate.ts:21,28-29` | Hardcoded fallback passphrase SHA-256 in repo (unsalted, fast → offline crackable); default admin email `admin@shiftdesk.in`. | Remove both fallbacks; throw at startup if `PROVISION_PASSPHRASE_SHA256` / `PROVISION_ADMIN_EMAIL` missing (route returns 404). Switch hash to scrypt (`node:crypto.scryptSync`) with a salt stored in env. Rotate the passphrase, since the old hash is public in git history. |
| **BUG-23b** | `src/lib/provisioning/actions.ts:49-58` | Platform-wide cap of 5 codes / 15 min lets anyone block the real admin from ever getting a code. | Cap per IP instead (and keep a higher global cap, e.g. 50/hour). |
| **BUG-24** | `package.json` `typecheck` script | On a clean checkout, `tsc` fails with ~40 `Cannot find name 'PageProps'` errors because Next's route types aren't generated yet. | Change to `"typecheck": "next typegen && tsc --noEmit"`. |
| **BUG-25** | `src/lib/site/contact-action.ts:25-60` | Unauthenticated, no rate limit; sends a ShiftDesk-branded confirmation email to any address → spam relay. Leads are not stored, so a Resend outage loses them. | Add honeypot field + per-IP limit (e.g. 3/hour, store in a `contact_submissions` table), drop the confirmation email or make it generic without echoing the submitter's name, and save every submission to the DB before emailing. |
| **BUG-26** | `src/app/app/wage/export/route.ts`, `src/app/app/reports/export/route.ts` | CSV formula escaping covers `= + - @` but not leading tab / CR. | Also prefix `'` when the cell starts with `\t` or `\r`. Add a unit test. |
| **BUG-27** | `open_swap` / `open_offer` SQL functions | They set status `expired` then `raise`, which rolls the update back. Expiry only persists via the nightly sweep, so `request_swap`'s "already in a pending swap" check can block new swaps for up to a day. | Treat expired-by-time as not pending in the duplicate check (`and expires_at > now()`), instead of relying on the status flip. |
| **BUG-28** | `calculate_wage_period` (`ot_days`) | `count(*) filter (where ot_minutes > 0)` counts shifts, not days. Two OT shifts on one day = 2. | `count(distinct si.shift_date) filter (where coalesce(a.ot_minutes,0) > 0)`. Fold into the BUG-02 migration. |
| **BUG-29** | `.env.example` | `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` is documented but never read. | Remove it (or mark "unused"). |
| **BUG-30** | `src/lib/navigation.ts:12` | Comment refers to "placeholder pages" that are now real. | Update the comment. |
| **BUG-31** | `<img>` in logos/mocks (9 lint warnings) | LCP / bandwidth. | Switch to `next/image` where the image is above the fold; otherwise leave. |

---

## 6. Ops checklist (do now, no code)

These make features fail **silently** if missing. Check each in **Vercel → Project → Settings → Environment
Variables (Production)**:

| Variable | If missing |
| --- | --- |
| `CRON_SECRET` | Nightly job returns 503: no overtime/7th-day alerts, overdue swaps/offers never expire, no-show shifts never marked missed. |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | No email at all: notifications, scheduled alerts, contact form, **sign-in OTP**, provisioning code. |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | No push prompt, no push notifications. |
| `SUPABASE_SERVICE_ROLE_KEY` | App throws (fails loudly — fine). |
| `PROVISION_ADMIN_EMAIL`, `PROVISION_PASSPHRASE_SHA256` | Falls back to hardcoded values (BUG-23). Set them. |

Also check:
1. **Vercel → Cron Jobs:** `/api/cron/scheduled-alerts` last run status is 200 (not 503/401).
2. **Supabase → Database → Extensions:** `pg_cron` enabled; `select * from cron.job;` shows the
   `run_auto_checkout` job; `select * from cron.job_run_details order by start_time desc limit 20;` shows successes.
3. **Supabase → Auth → Rate limits:** note current values (needed for BUG-09).
4. Add a **health alert**: Sentry cron monitor (or Vercel log drain alert) on the cron route so a 503 pages
   someone instead of failing quietly. The `mcp__Sentry__create_monitor` / Sentry "Crons" product can do this.

---

## 7. Regression checklist after all PRs

Run on staging with a seeded tenant (2 branches, 1 admin, 1 branch manager limited to Branch A,
1 scheduler without publish, 3 doctors incl. one on-call, one overnight shift pattern, one 2-week rotation):

- [ ] Doctor: self check-in/out works; direct REST update to attendance refused.
- [ ] Doctor: overnight shift with typed 00:30 arrival → correct minutes and pay.
- [ ] Manager (Branch A): cannot create shift in Branch B; cannot assign a role above own; cannot set own approver flag; cannot reset a senior's password.
- [ ] Scheduler without publish: cannot publish via UI or REST.
- [ ] Edit times of a worked shift → attendance recomputed; switching to off refused; deleting refused.
- [ ] Payroll: reassign a doctor's shifts after calculation → recalculation zeroes them; total correct; lock works.
- [ ] OTP: 50 parallel wrong guesses → max 5 evaluated.
- [ ] Password: username/email/phone variants share one lockout.
- [ ] Leave: double-submit blocked; weekend-off not counted; withdraw on rotating template restores correct day.
- [ ] Swap of overlapping shifts at two branches succeeds.
- [ ] Offer: reject X then Y → offer reopens.
- [ ] Late alert fires once per shift.
- [ ] Suspended tenant: read-only banner, writes refused, clock-in still works.
- [ ] `npx next typegen && npm run typecheck && npm run lint && npm test && npm run build` all green.
- [ ] Migration list identical across local, staging, prod; CI duplicate-version check passes.
