# CI-applied migrations (§19.2)

LBIT v6.1 §19.2 requires that migrations reach the shared (production)
database only through the CI deploy workflow on merge to `main` — never by
hand in a dashboard SQL editor, and never by an interactive session running
DDL directly against the live project.

## What `.github/workflows/migrate.yml` does

- Triggers on `push` to `main` — i.e. after a migration PR has been merged.
- Only runs when a file under `supabase/migrations/**` changed in that push,
  so ordinary app-code merges never touch the database.
- Installs the Supabase CLI, links to the project (`jugzzxerlyqumpelmpco`),
  and runs `supabase db push` to apply any migration files that aren't
  already recorded as applied on the remote database.
- If the required secrets aren't set, the workflow fails immediately with a
  clear error message instead of attempting anything against the database.
  A failure here always means "secrets not configured yet," never a
  mysterious error or a partially-applied migration.

## Secrets this workflow needs

Two repository secrets, used only by this workflow:

- `SUPABASE_ACCESS_TOKEN` — a Supabase personal access token (or a token
  scoped to this project), used by `supabase link` to authenticate the CLI.
- `SUPABASE_DB_PASSWORD` — the database password for the linked Supabase
  project, used by `supabase db push` to connect to Postgres directly.

Neither secret has been added yet. Until a repository admin adds both, this
workflow will fail safely on every push to `main` that touches
`supabase/migrations/**` — it will not apply anything, and it will not touch
the live database.

## What the owner needs to do (plain English)

Someone with admin access to the GitHub repository needs to add two
secrets once: go to the repository on GitHub, click **Settings**, then
**Secrets and variables → Actions**, then **New repository secret**, and add
`SUPABASE_ACCESS_TOKEN` (a Supabase access token) and `SUPABASE_DB_PASSWORD`
(the database password) as two separate secrets. After that's done, merging
a pull request that adds a migration file will apply it to the live
database automatically — no one needs to run SQL by hand again, and no
Claude session should be asked to run SQL directly against the database.
