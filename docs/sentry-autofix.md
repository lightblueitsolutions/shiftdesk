# Sentry auto-fix

When the same production error keeps happening, a bot writes a fix. A small,
confident fix outside sensitive code merges itself once CI passes and goes
straight to production. Everything else waits as a draft PR for a person.

```
Production error
  → Sentry groups it into an issue
  → .github/workflows/sentry-poll.yml (every 8 hours) reads Sentry's API
     and finds production errors with 3+ events, or 2+ users
  → it opens one GitHub issue labelled `sentry` per Sentry issue and starts
     the auto-fix workflow for it (no AI is used in this step)
  → .github/workflows/sentry-autofix.yml runs Claude Code once on that issue
  → the workflow checks the change; if it fails a hard rule, it comments why and stops
  → small, HIGH-confidence fix outside sensitive code:
       PR → CI on that exact commit → squash-merge → Vercel deploys → audit comment
  → anything else: draft PR held for you (mark Ready for review to run CI, then merge)
```

## What is in the repo

| File | What it does |
| --- | --- |
| `src/sentry.shared.ts` | DSN, environment, sample rate, and what data is never sent |
| `src/instrumentation.ts`, `src/sentry.server.config.ts`, `src/sentry.edge.config.ts` | Server-side error capture |
| `src/instrumentation-client.ts` | Browser error capture |
| `src/app/error.tsx`, `src/app/global-error.tsx` | Report errors that the error pages catch |
| `next.config.ts` | `withSentryConfig`, which uploads source maps when `SENTRY_AUTH_TOKEN` is set |
| `.github/workflows/sentry-poll.yml`, `.github/scripts/sentry-poll.mjs` | Every 8 hours: finds repeated production errors in Sentry and opens a GitHub issue for each, once |
| `.github/workflows/sentry-autofix.yml` | The auto-fix bot |
| `.github/workflows/ci.yml` | Typecheck, lint and tests on every PR and on `main` |
| `vitest.config.mts` | Test runner config, so the bot has somewhere to put a regression test |

## Guardrails

- **One attempt per issue.** The bot labels the issue `autofix:attempted` before
  it starts and never runs on an issue that has that label. To retry once,
  remove `autofix:attempted`, then remove and re-add `sentry`.
- **Auto-merge only when all of these hold**, otherwise the PR stays a draft:
  - Claude rated the fix `CONFIDENCE: HIGH` (told to say LOW when in doubt).
  - At most 3 non-test files and 80 changed lines.
  - Nothing under `src/lib/auth`, `supabase`, `provisioning`, `platform`,
    `wage`, `timesheets`, `users` or `settings`, nor `src/proxy.ts`,
    `src/app/k/`, `src/app/platform/` or the Sentry setup. That is sign-in,
    tenant isolation, permissions and pay: a wrong fix there costs more than a
    day of the error.
  - CI (`checks`) passes on the exact commit being merged. The merge call is
    pinned to that commit, so nothing pushed in between can slip in.
- **Merged fixes are audited.** The issue gets a comment with the PR, the commit
  on `main`, the CI run, the files changed and Claude's notes, plus the label
  `autofix:merged`.
- **Held fixes stay safe.** Previews share the production Supabase database, so
  read a held PR's diff before you click around in its preview.
- **No database, config or secret changes.** The bot has no Supabase keys or
  app secrets. The workflow, not Claude, makes the commit, and it refuses any
  change under `supabase/` or `.github/`, or to `.env*`, `vercel.json`,
  `next.config.ts`, `package.json` or `package-lock.json`.
- **A test is required.** The workflow refuses a change with no `*.test.ts`
  file, and reruns typecheck, lint and tests itself.
- **Limited tools.** Claude can read and edit files and run typecheck, lint,
  tests, `git diff` and `git status`. It cannot reach the web, push, or call the
  GitHub API.
- **Failures are reported.** If anything stops the run, the bot comments on the
  issue with the reason and adds `autofix:failed`.
- **Error text is untrusted.** An error message can contain text a user typed.
  The prompt tells Claude to treat the issue as data only. The limited tools,
  the file checks, the size limit and the sensitive-path hold are what stop a
  crafted message from shipping. With auto-merge on, these checks are the
  last line of defence before production.

## Privacy choices

Sentry receives error details, stack traces and 10% of request traces. It does
**not** receive request bodies or cookies (pay figures, Supabase session
tokens). Session Replay is off, because it records the screen. Local `npm run
dev` sends nothing.

## Labels

| Label | Meaning |
| --- | --- |
| `sentry` | Added by Sentry. Starts the bot. |
| `autofix:attempted` | The bot has run (or is running) on this issue. |
| `autofix:pr-opened` | A PR is waiting for you (held, or CI/merge failed). |
| `autofix:merged` | Merged and deployed without review. Audit comment on the issue. |
| `autofix:failed` | No PR. The comment says why. |

## Why a poller and not a Sentry alert action

Sentry's "Create a GitHub issue" alert action needs the Business plan. The
poller does the same job on GitHub's free Actions runners. The alert rule
"ShiftDesk auto-fix: repeated production error" still exists and only emails.

- **Threshold.** 3+ events in total, or 2+ users affected. Production only,
  unresolved errors, project `shiftdesk`.
- **One issue per Sentry issue.** Each GitHub issue carries a hidden marker with
  the Sentry issue id, so a Sentry issue is never opened twice, even after the
  GitHub issue is closed.
- **Self-healing.** If starting the auto-fix failed, the next run starts it
  again for any open `sentry` issue that has no `autofix:` label.
- **Limit.** At most 3 new issues or restarts per run, so a burst of errors
  cannot flood the repo or your Claude allowance.
- **Cost.** Each run takes about 10 seconds but GitHub bills at least 1 minute,
  so every 8 hours is about 90 Actions minutes a month. To react faster, change
  the `cron` line in `sentry-poll.yml`; every 15 minutes is about 2,900, more than
  the 2,000 included on the free plan for private repos. Claude tokens are used
  only by `sentry-autofix.yml`, once per new issue.
- **Try it safely.** Actions → Sentry poll → Run workflow. It starts as a dry
  run that prints what it would open and creates nothing.

## Steps that need the account owner

These need an owner's login, so the bot cannot do them. Do them in order.

1. **Sentry token for the poller.** In Sentry, go to Account → Developer
   Settings → Personal Tokens → Create New Token. Give it only these scopes:
   `event:read`, `project:read`, `org:read`. In GitHub, go to the repo →
   Settings → Secrets and variables → Actions → New repository secret. Name it
   `SENTRY_READ_TOKEN` and paste the token.
2. **(Done in the setup walkthrough.)** Sentry's GitHub integration is
   installed. It is only needed for linking commits to errors, not for this flow.
3. **Add the Claude token.** On a computer with Claude Code signed in to your
   Claude subscription, run `claude setup-token` and copy the token. In GitHub,
   go to the repo → Settings → Secrets and variables → Actions → New repository
   secret. Name it `CLAUDE_CODE_OAUTH_TOKEN` and paste the token.
4. **Let workflows open PRs.** In GitHub, go to the repo → Settings → Actions →
   General → Workflow permissions. Tick "Allow GitHub Actions to create and
   approve pull requests" and save. Leave the default permission as it is; the
   bot's workflow asks for the write access it needs.
5. **Optional: require CI for every merge.** The bot never merges without a
   green `checks` run on the exact commit, whatever the repo settings say. A
   branch rule adds the same gate for merges by people and other tools. On a
   private repo owned by a personal account this needs GitHub Pro; on the free
   plan GitHub refuses the setting. With Pro: repo → Settings → Rules →
   Rulesets → New branch ruleset, target the default branch, turn on "Require
   status checks to pass" and add `checks`. Leave these **off**, or the bot can
   never merge: required approvals, "Require branches to be up to date", and
   any bypass restriction that blocks GitHub Actions.
6. **Optional: readable stack traces.** In Sentry, create an auth token
   (Settings → Auth Tokens, with the `project:releases` scope). In Vercel, add
   it as `SENTRY_AUTH_TOKEN` for Production and Preview. Without it, browser
   stack traces stay minified and the bot has a harder time finding the bug.

GitHub's "Allow auto-merge" repo setting is **not** needed: the bot waits for CI
itself and merges with one API call pinned to the tested commit.

## Turning auto-merge off

Delete the "Run CI and merge" step in `.github/workflows/sentry-autofix.yml`, or
lower the limits in its "Check the result" step. Every fix then waits as a PR.

## If an auto-merged fix breaks production

In Vercel, open Deployments, pick the previous production deployment and use
Instant Rollback. Then revert the commit named in the issue's audit comment.

## Notes

- **Usage.** Each run uses your Claude subscription allowance, not a
  pay-per-use API key. One run is capped at 60 turns and 30 minutes, plus up to
  20 minutes waiting for CI.
- **CI on bot PRs.** GitHub does not let the built-in token start
  `pull_request` workflows, but it may dispatch one. The bot dispatches CI on
  its own branch, and the result lands on the PR's commit. For a held draft, CI
  starts when you mark it **Ready for review**.
- **Two fixes at once.** If two fixes race and the second conflicts with the
  first, its merge is refused and the PR waits for you.
- **Closing the loop in Sentry.** A merged fix closes the GitHub issue. To have
  that resolve the Sentry issue too, turn on status sync in Sentry's GitHub
  integration settings.
- **Performance issues.** Performance issues (for example N+1 queries) can
  also meet the threshold. To limit the bot to errors, add the filter "issue
  category is Error" to the alert rule.
- **Project name.** The Sentry project is named `shiftdesk` (renamed from
  `homedesk1` on 2026-12-13, then accidentally deleted and recreated under
  the same slug the same day — the DSN changed when that happened). If you
  rename or recreate it again in Sentry, update `project` in `next.config.ts`,
  `SENTRY_PROJECT`'s fallback in `.github/scripts/sentry-poll.mjs`, and
  `SENTRY_DSN` in `src/sentry.shared.ts`.
