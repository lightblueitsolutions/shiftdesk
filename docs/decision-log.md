# Decision Log

Decisions made where the ShiftDesk product spec didn't settle the question, or where it conflicts with the Light Blue blueprint / LBIT SaaS General Operating Standard v6.1. Each row cites the standard section it relates to, where applicable.

| # | Date | Decision | Decided by | Why | Rejected alternative |
|---|------|----------|------------|-----|----------------------|
| 1 | 2026-11-15 | Use `entity_id`/`branch_id` instead of the Light Blue blueprint's `client_id`/`location_id` naming | Ibrahim | Renaming across 31 tables and every policy was large and functionally inert | Rejected: a full rename migration |
| 2 | 2026-11-15 | Next.js instead of the blueprint's React+Vite | Ibrahim | Username sign-in needs server-side execution a Vite SPA lacks | Rejected: React+Vite per the blueprint default |
| 3 | 2026-12-12 | Writes stay mostly RLS-gated server actions rather than rebuilding every path through one checked database function (LBIT v6.1 §1.7/§1.8) | Ibrahim | Full rebuild touches most of the app; only *new* writes and any write touching money or more than one table go through a checked function from now on | Rejected: rewriting every existing write path immediately |
| 4 | 2026-12-12 | Database migrations move from direct session-apply to a CI-applies-on-merge workflow (§19.2) | Ibrahim | Matches the standard; a temporary exception is logged below until the CI workflow's secrets are wired up | Rejected: keep applying migrations by hand indefinitely |
| 5 | 2026-12-12 | Phone number fields generalized from India-only (+91) CHECK constraints to full E.164 with a changeable country prefix, +91 pre-selected as default (§12.4) | Ibrahim | Confirmed zero data loss (100% of existing phone rows already match the general E.164 shape) | Rejected: keep the India-only hard lock |
| 6 | 2026-12-12 | Organisation ID stays a `bigint` 10-digit-range CHECK rather than being rewritten as `text` with a regex pattern (§2.1) | Ibrahim | Already 10 digits, random, immutable; no real-world org_id has ever looked "chosen" | Rejected: a breaking column-type migration |
| 7 | 2026-12-12 | Settings reorganized to the LBIT v6.1 §8 fixed information architecture (Master Settings / Rule Settings / Audit Trail), replacing the PR #49/#40 grouped-sidebar layout | Ibrahim | Matches how QuDesk (a sibling Light Blue product) already did it | Rejected: keep the current grouped sidebar |
| 8 | 2026-12-13 | Pull requests that change automation or check files (`.github/`, `scripts/`, test and lint config, `docs/approvals/`) need an approved card id (`TC-P#M#-##`) in their description, checked by the Tier C marker against `docs/approvals/` on main, the same rule as HomeDesk. App code is not gated by it. A Sentry auto-fix that touches these files stays a draft. | Ibrahim | "the same level of security" as HomeDesk (call, 13 Dec 2026) | Rejected: HomeDesk's wider list (database, sign-in, money code), since the owner asked for the automation files |
| 9 | 2026-12-13 | The Tier C marker now covers the same areas as HomeDesk, mapped to ShiftDesk's folders: database (`supabase/`), sign-in, permissions, tenancy and platform admin, wages, timesheets and subscriptions, storage policies, retention and exports, besides the automation files of #8. A Sentry auto-fix that touches any of them stays a draft. Approval TC-P1M2-01. | Ibrahim | "make all three of their safeties same" (call, 13 Dec 2026) | Rejected: automation files only (#8), which left ShiftDesk weaker than HomeDesk |

## Temporary security exceptions (§1.10)

Pre-2026-12-12 writes that bypass §1.7's checked-database-function pattern are an accepted, permanent exception, not a temporary one — see decision #3 above.

No other temporary exception is currently open.
