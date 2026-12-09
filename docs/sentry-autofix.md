# Sentry auto-fix

When the same production error keeps happening, a bot drafts a fix and opens a
pull request. A person still reviews and merges every fix.

```
Production error
  → Sentry groups it into an issue
  → alert rule fires (3+ events, or 2+ users in a week; production only)
  → Sentry's GitHub integration opens a GitHub issue labelled `sentry`
  → .github/workflows/sentry-autofix.yml runs Claude Code once on that issue
  → the workflow checks the change and opens a draft PR, or comments why not
  → you review, mark Ready for review (CI runs), and merge
```

## What is in the repo

| File | What it does |
| --- | --- |
| `src/sentry.shared.ts` | DSN, environment, sample rate, and what data is never sent |
| `src/instrumentation.ts`, `src/sentry.server.config.ts`, `src/sentry.edge.config.ts` | Server-side error capture |
| `src/instrumentation-client.ts` | Browser error capture |
| `src/app/error.tsx`, `src/app/global-error.tsx` | Report errors that the error pages catch |
| `next.config.ts` | `withSentryConfig`, which uploads source maps when `SENTRY_AUTH_TOKEN` is set |
| `.github/workflows/sentry-autofix.yml` | The auto-fix bot |
| `.github/workflows/ci.yml` | Typecheck, lint and tests on every PR and on `main` |
| `vitest.config.mts` | Test runner config, so the bot has somewhere to put a regression test |

## Guardrails

- **One attempt per issue.** The bot labels the issue `autofix:attempted` before
  it starts and never runs on an issue that has that label. To retry once,
  remove `autofix:attempted`, then remove and re-add `sentry`.
- **No merges and no deploys.** PRs open as drafts. Nothing auto-merges.
  Previews share the production Supabase database, so read the diff before you
  click around in a preview.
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
  the file checks and the human merge keep a crafted message from doing harm.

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
| `autofix:pr-opened` | A draft PR is waiting for review. |
| `autofix:failed` | No PR. The comment says why. |

## Sentry alert rule

"ShiftDesk auto-fix: repeated production error" in project `homedesk1`:

- Fires on any production event of an issue that has 3+ events in total, or
  2+ users in the last week.
- Acts at most once a week per issue.
- Today it only emails. Add the GitHub action to it after the GitHub
  integration is installed (see the next section).

## Steps that need the account owner

These steps need an owner's login, so the bot cannot do them.

1. **Connect Sentry to GitHub.** In Sentry, go to Settings → Integrations →
   GitHub → Install, and allow access to `lightblueitsolutions/shiftdesk`.
2. **Point the alert at GitHub.** Open the alert rule "ShiftDesk auto-fix:
   repeated production error". Add the action "Create a GitHub issue": repo
   `lightblueitsolutions/shiftdesk`, label `sentry`. Keep the email action if
   you want the emails too. Save.
3. **Add the Claude token.** On a computer with Claude Code signed in to your
   Claude subscription, run `claude setup-token` and copy the token. In GitHub,
   go to the repo → Settings → Secrets and variables → Actions → New repository
   secret. Name it `CLAUDE_CODE_OAUTH_TOKEN` and paste the token.
4. **Require CI before merging.** In GitHub, go to the repo → Settings → Branches
   (or Rules → Rulesets) → add a rule for `main`. Turn on "Require status checks
   to pass" and pick `checks`. CI must have run once on a PR before it appears
   in the list.
5. **Optional: readable stack traces.** In Sentry, create an auth token
   (Settings → Auth Tokens, with the `project:releases` scope). In Vercel, add
   it as `SENTRY_AUTH_TOKEN` for Production and Preview. Without it, browser
   stack traces stay minified and the bot has a harder time finding the bug.

## Notes

- **Usage.** Each run uses your Claude subscription allowance, not a
  pay-per-use API key. One run is capped at 60 turns and 30 minutes.
- **CI on bot PRs.** GitHub does not let the built-in token start other
  workflows. CI therefore starts when you mark the bot's draft **Ready for
  review**, which is also the point where you have read it. Vercel previews
  build on push as usual.
- **Performance issues.** Performance issues (for example N+1 queries) can
  also meet the threshold. To limit the bot to errors, add the filter "issue
  category is Error" to the alert rule.
- **Project name.** The Sentry project is named `homedesk1`. You can rename it
  in Sentry. If you do, update `project` in `next.config.ts`.
