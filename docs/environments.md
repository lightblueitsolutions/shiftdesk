# Environments

This repo uses three environments.

## `local`

Developer machine. Either the Supabase local stack (`supabase start`) or the shared Supabase project, per developer choice. Secrets are provided through each developer's own `.env.local`, not checked into the repo.

## `preview`

Vercel preview deployments, created automatically on every PR.

**Known risk — not fixed in this change:** preview deployments currently point at the **production** Supabase project (`jugzzxerlyqumpelmpco`). There is no separate staging database. This means anyone with a preview URL can read and write production data. This is flagged here as worth fixing (e.g. a dedicated staging Supabase project, or branch-scoped Supabase databases) but is out of scope for this documentation change.

## `production`

- Domain: `shiftdesk.in`
- Vercel project: `shiftdesk`
- Supabase project: `jugzzxerlyqumpelmpco`
- Region: `bom1` (Vercel) / `ap-south-1` (Supabase), both Mumbai

## Secrets

Secret *values* are never written in this file — only which secret names exist and where they're configured:

| Secret name | Configured in |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Vercel project environment variables (all environments) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Vercel project environment variables (Production and Preview) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Old name, read only as a fallback; remove once the publishable key is confirmed |
| `SUPABASE_SERVICE_ROLE_KEY` | Vercel project environment variables (production/preview, server-only) |
| `RESEND_API_KEY`, `EMAIL_FROM` | Vercel project environment variables (Production and Preview; key sensitive). The app's own Resend key and sender, used for every ShiftDesk email, Supabase Auth emails included |
| `SEND_EMAIL_HOOK_SECRET` | Vercel project environment variables (Production and Preview; sensitive) and Supabase, Authentication, Hooks, Send Email hook. Checked by `/api/auth/send-email` (decision #10) |
| Supabase database connection string (for CI-applied migrations, §19.2) | GitHub Actions secrets (repo level), once the migrations-on-merge workflow is wired up |

If a secret name above is missing or renamed in the actual Vercel/GitHub configuration, update this table to match — this file is meant to track reality, not prescribe it.
