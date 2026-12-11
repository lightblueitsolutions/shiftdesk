# ShiftDesk

Multi-tenant duty rostering, attendance, leave and professional-fee calculation
for clinics and hospitals.

One ShiftDesk deployment serves many independent organisations. A clinic chain
signs up as an **entity**, and each of its locations is a **branch** under it.
Doctors, shifts, attendance and payouts all belong to exactly one entity, and
nothing in the system lets one entity see another's data.

## Stack

| Layer      | Choice                                             |
| ---------- | -------------------------------------------------- |
| Framework  | Next.js 16 (App Router), React 19, TypeScript      |
| Styling    | Tailwind CSS 4, shadcn/ui (new-york), Lucide icons |
| Database   | Supabase — Postgres 17, Auth, Row Level Security   |
| Deployment | Vercel                                             |
| Errors     | Sentry, with an auto-fix bot ([docs/sentry-autofix.md](docs/sentry-autofix.md)) |

Fonts: DM Sans for headings, Inter for body, JetBrains Mono for duty IDs,
shift codes and amounts, which only line up in columns in a monospace face.

## Getting started

```bash
npm install
cp .env.example .env.local   # then fill it in
npm run dev
```

`.env.example` documents every variable and says which ones are server-only.
`SUPABASE_SERVICE_ROLE_KEY` bypasses Row Level Security, and therefore bypasses
tenant isolation — it must never be given a `NEXT_PUBLIC_` name or imported
into a client component. `src/lib/supabase/admin.ts` carries `import
"server-only"` so that mistake fails the build rather than shipping.

```bash
npm run build      # production build
npm run typecheck  # tsc --noEmit
npm run lint       # eslint
npm test           # vitest; tests live next to the code as *.test.ts
```

## How the code is laid out

```
src/
  app/                  routes (App Router)
  lib/
    auth/sign-in.ts     username → email resolution, server-side only
    supabase/
      client.ts         browser client (publishable key)
      server.ts         server-component / route-handler client
      admin.ts          service-role client, server-only
      session.ts        session refresh
    utils.ts            cn()
  proxy.ts              runs the session refresh on every matched request
  types/database.ts     generated — see below
supabase/migrations/    the schema, in order
```

## Authentication

ShiftDesk signs in with a **username**, not an email address. Supabase Auth is
email-native, so the username has to be resolved to the account's email before
the password is checked.

That resolution happens only on the server, with the service-role key, through
`public.resolve_login_email`. `EXECUTE` on that function is granted to
`service_role` alone, so a request carrying the publishable key gets a 403 and
cannot be used to walk usernames and learn which email sits behind each one.

Both failure paths — unknown username and wrong password — return the same
message on purpose. Distinguishing them would tell an attacker which usernames
exist across every clinic on the platform.

### Password lockout

`src/lib/auth/lockout.ts`, backed by `public.register_password_attempt`
(service role only):

- **5 failures per account in 15 minutes.** The key is the resolved account,
  so a username, its email and every way of typing its mobile number share
  one budget. Identities that match no account are counted by the typed text.
- **30 failures per IP in 15 minutes**, across all accounts.
- Platform-admin sign-in (`/platform/sign-in`) uses the same lockout, keyed
  on the email.
- Each attempt is **booked before the password is checked**, under an
  advisory lock, so parallel requests can't slip past the limit. A
  successful sign-in clears only its own booking.

Synthetic login emails (`<username>.<random>@<orgId>.users.shiftdesk.invalid`)
carry a random part, so they can't be guessed and aimed straight at Supabase
Auth's `/token` endpoint with the publishable key. Accounts created before
11 Dec 2026 still have the old guessable form, and real email addresses are
guessable by nature, so Supabase's own limits are the backstop for a direct
call. Set in the dashboard, under Authentication:

- **Rate Limits →** "Sign-ups and sign-ins" per 5 minutes per IP: keep it at
  30 or lower.
- **Attack Protection →** CAPTCHA (hCaptcha or Cloudflare Turnstile) on sign-in
  stops scripted direct calls completely. It needs the site key added to the
  sign-in form and the token passed through the server action; not wired yet.

### Never create an auth user with raw SQL

Create accounts through the Supabase Auth admin API, never with an
`INSERT` into `auth.users`.

Several of GoTrue's columns have no database default and are scanned into a Go
`string`, which cannot hold NULL: `confirmation_token`, `recovery_token`,
`email_change` and `email_change_token_new`. An insert that omits them leaves
them NULL, the row looks completely healthy from SQL, the password hash
verifies — and every sign-in returns

```
500 {"error_code":"unexpected_failure","msg":"Database error querying schema"}
```

which names neither the column nor the table. The first ShiftDesk account was
created this way and could not sign in until the four were set to `''`. If you
ever have to repair a row by hand, `coalesce` all eight of the token and
email-change columns to the empty string.

## The schema

31 tables, all under `public`. A second schema, `app`, holds the authorisation
helper functions and is deliberately **not** exposed through the Supabase API,
so none of those helpers is reachable over HTTP.

### Tenant isolation

Every tenant table carries `entity_id`, and the Row Level Security policy on it
compares that column against the caller's entity. The five tables without
`entity_id` are the platform catalogue — `doctor_categories`, `leave_types`,
`permissions`, `platform_admins` — which are shared reference data, plus
`entities` itself, whose own primary key *is* the tenant key.

Foreign keys between tenant tables are **composite**, on `(entity_id, id)`
rather than on `id` alone. A single-column key would let a crafted write point
a row at another entity's record; a composite key makes that structurally
impossible, because the referenced row has to share the entity.

Branch-level visibility sits on top of entity isolation: a user sees the
branches listed in `user_branches`, unless they hold an entity-wide
administrative role.

Every table has RLS enabled and at least one policy. A table with RLS on and no
policy denies everything, so the failure mode is closed, not open.

### Rules enforced in the database

Business rules that must never be bypassed live in Postgres, not in
application code, so a bug in a form or a direct API call cannot break them:

- **No double-booking across branches.** `shifts` carries generated `starts_at`
  / `ends_at` columns, including the midnight-crossing case, and a GIST
  exclusion constraint rejects any overlapping working shift for the same
  doctor — even when the two shifts belong to different branches.
- **Non-overlapping rate periods.** `doctor_branch_rates` is dated, and an
  exclusion constraint keeps two rate rows from ever covering the same day, so
  "which rate applied on this date" always has exactly one answer.
- **First claim wins.** Partial unique indexes enforce one live offer per
  shift, one winning claim per offer, and one pending regularisation request
  per shift.
- **Locked months stay locked.** Once a wage period is locked, triggers reject
  edits to the attendance and fee rows inside it.
- **Audit logs are append-only**, and submitted feedback is immutable.

### A trap: citext comparisons inside these functions

Every function here pins `search_path = ''`. Operator resolution goes through
`search_path` too, and `citext` lives in the `extensions` schema — so inside
these functions `citext`'s own `=` is invisible and Postgres silently falls
back to text equality through `citext`'s implicit cast. No error, no warning,
just a case-sensitive comparison where a case-insensitive one was intended.

That shipped once, in the username lookup: the unique index on
`users.username` is case-insensitive, so the database refused a duplicate
`demo` alongside `Demo` — while the sign-in lookup refused to match `demo` at
all. Fixed in migration 19 by qualifying the operator:

```sql
where u.username operator(extensions.=) lookup_username   -- not `=`
```

Built-in types are unaffected, because `pg_catalog` is always searched. Any
comparison of `citext` values — usernames or email addresses — inside a
function with a pinned `search_path` needs the qualified operator.

### Authorisation helpers

The RLS policies call small `SECURITY DEFINER`, `STABLE` functions in `app`
(`app.current_entity_id()`, `app.has_permission()`, and so on), each pinned
with `set search_path = ''`.

Policies invoke them wrapped in a sub-select — `(select app.has_permission(…))`
— so Postgres hoists the call into an InitPlan and evaluates it **once per
statement** instead of once per row. On a roster query spanning a month of
shifts that is the difference between one function call and several thousand.

## Migrations

Migrations live in `supabase/migrations/`, named
`YYYYMMDDHHMMSS_short_description.sql`, and are applied in filename order. The
filenames match the versions recorded in the Supabase migration ledger exactly,
so the repository and the database tell the same story.

Each file covers one concern and carries a header comment explaining *why* it
looks the way it does — the reasoning behind a constraint is the part that is
expensive to reconstruct later.

| #  | Migration                     | What it adds                                            |
| -- | ----------------------------- | ------------------------------------------------------- |
| 1  | `foundation`                  | Extensions, the `app` schema, shared enums and triggers |
| 2  | `platform_catalogue`          | Permissions, doctor categories, leave types             |
| 3  | `entities_and_branches`       | The two-level tenancy root                              |
| 4  | `users_and_rbac`              | Users, roles, role permissions, branch assignment       |
| 5  | `doctors`                     | Doctors, their branches and their dated rates           |
| 6  | `auth_helpers`                | The `app.*` authorisation functions                     |
| 7  | `rls_tenancy`                 | RLS policies across the tenant tables                   |
| 8  | `scheduling`                  | Shift templates and shifts, with the overlap constraint |
| 9  | `shift_requests`              | Offers, claims and swaps                                |
| 10 | `attendance`                  | Attendance records, check-in locations, regularisation  |
| 11 | `leave`                       | Leave requests and their dates                          |
| 12 | `wage_and_fee`                | Wage periods, fee calculations, round-off bands          |
| 13 | `governance`                  | Audit logs, doctor feedback, push subscriptions         |
| 14 | `seed_platform_data`          | The catalogue rows every entity shares                  |
| 15 | `username_auth`               | Username storage and lookup                             |
| 16 | `harden_anon_access`          | Removes every grant to the anonymous role               |
| 17 | `harden_function_search_paths`| Pins `search_path` on all functions                     |
| 18 | `login_email_rpc`             | The service-role-only sign-in wrapper                   |
| 19 | `fix_username_lookup_case_insensitivity` | Makes username sign-in case-insensitive      |
| 20 | `entity_org_id`               | The public-facing 10-digit Organization ID              |
| 21 | `first_login_and_onboarding`  | Forced first-login password change, onboarding checklist |

### Regenerating the types

`src/types/database.ts` is generated from the live schema and is committed so
that the build does not depend on database connectivity. Regenerate it after
any migration:

```bash
npx supabase gen types typescript --project-id <project-ref> > src/types/database.ts
```

## Light Blue standards

ShiftDesk follows the Light Blue Product Blueprint, the pattern document
shared across the company's products. What it asks for at the database layer
is in place:

- **Organization ID** (§2) — `entities.org_id`, ten random digits, unique,
  assigned once and enforced immutable by a trigger. Random rather than
  sequential so the client count is not public. `entities.id` remains the
  internal key that foreign keys point at. Collisions are retried inside
  `app.new_org_id()` rather than in application code, so a collision cannot
  surface as a failed signup and no future caller has to remember to handle it.
- **Multi-tenant architecture** (§7) — client → branches → users → operational
  data, with the tenant key on every operational table and isolation enforced
  by RLS rather than by application code.
- **RBAC** (§9) — roles per client, granular permissions, a role-permission
  junction, and a Super Admin role holding all of them.
- **Forced first-login password change** (§6) — `users.must_change_password`,
  defaulting true because every account is admin-created.
- **Onboarding checklist** (§10) — `onboarding_steps` and
  `entity_onboarding_progress`, with the steps as data rather than code.
- **Session timeout, configurable per product** (§6) —
  `entities.session_timeout_minutes`.

Two deliberate deviations, both worth knowing about:

- **`entity_id`, not `client_id`.** §7 illustrates the tenant key as
  `client_id`. ShiftDesk uses `entity_id` throughout, matching the product
  spec's own language, which calls a client an entity. The substance of §7 —
  a tenant key on every operational table, enforced by RLS — is what is
  implemented. Renaming the column across 31 tables, every composite foreign
  key, every policy and every helper would be a large change with no
  functional effect.
- **Next.js, not React + Vite.** §8 names React + Vite as the house stack.
  ShiftDesk's username sign-in resolves the username to an email on the
  server, so that the publishable key cannot be used to enumerate usernames,
  and that depends on server-side rendering a Vite SPA does not have. The
  spec and the Phase 1 brief both specified Next.js.

Two items from §6 are Supabase Auth project settings rather than schema, and
are not set by any migration: the **leaked-password check** (a toggle in the
Supabase dashboard under Authentication) and Supabase's own sign-in rate
limit. ShiftDesk's own lockout is described under Authentication above.

## Status

Phase 1 — project scaffold, schema and Row Level Security. There are no
application screens yet; `src/app/page.tsx` is a placeholder that exists so the
app builds and deploys.
