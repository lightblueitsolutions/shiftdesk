# Security Review — SECURITY DEFINER functions callable by `authenticated` (§1.8)

This is a **snapshot for CI drift-checking**, not a security audit of each function's logic. It lists every function in the `public` schema that is `SECURITY DEFINER` and currently has `EXECUTE` granted to the `authenticated` role, as of 2026-12-12, queried directly against the live production database (project `jugzzxerlyqumpelmpco`) with:

```sql
select p.proname, p.prosecdef
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.prosecdef
  and has_function_privilege('authenticated', p.oid, 'execute')
order by 1;
```

For each function: name, a one-sentence guess at what it guards based on its name, and whether its body was independently re-read for this review.

| Function | Guess at what it guards | Body reviewed? |
|---|---|---|
| `apply_leave` | Employee's own leave application | guard not independently re-verified |
| `approver_name` | Resolves a display name for whoever approved a request (leave/swap/regularisation) — appears overloaded (multiple signatures) | guard not independently re-verified |
| `can_decide_regularisation` | Checks whether the current user may approve/reject an attendance regularisation request | guard not independently re-verified |
| `can_grant_role` | Checks whether the current user may grant a given role to another user | guard not independently re-verified |
| `can_manage_user` | Checks whether the current user may manage (edit/suspend) another user | guard not independently re-verified |
| `claim_offer` | Employee claims an open shift offer | guard not independently re-verified |
| `complete_password_change` | Finalizes a pending password change | guard not independently re-verified |
| `confirm_offer` | Confirms a claimed shift offer | guard not independently re-verified |
| `counterparty_name` | Resolves a display name for the other party in a shift swap | guard not independently re-verified |
| `decide_leave` | Approver decides (approves/rejects) a leave request | guard not independently re-verified |
| `decide_regularisation` | Approver decides an attendance regularisation request | guard not independently re-verified |
| `decide_swap` | Approver decides a shift swap request | guard not independently re-verified |
| `first_approver_name` | Resolves the display name of the first-level approver — appears overloaded (multiple signatures) | guard not independently re-verified |
| `leave_step` | Computes the current approval step/stage of a leave request | guard not independently re-verified |
| `my_feedback` | Returns feedback entries scoped to the current user | guard not independently re-verified |
| `post_offer` | Posts a new shift offer | guard not independently re-verified |
| `regularisation_step` | Computes the current approval step/stage of a regularisation request | guard not independently re-verified |
| `request_swap` | Employee requests a shift swap | guard not independently re-verified |
| `requester_name` | Resolves a display name for whoever requested an action (leave/swap/regularisation) | guard not independently re-verified |
| `respond_swap` | Counterparty responds to a shift swap request | guard not independently re-verified |
| `withdraw_leave` | Employee withdraws their own leave request | guard not independently re-verified |
| `withdraw_offer` | Withdraws a posted/claimed shift offer | guard not independently re-verified |
| `withdraw_regularisation` | Withdraws a regularisation request | guard not independently re-verified |
| `withdraw_swap` | Withdraws a shift swap request | guard not independently re-verified |

Note: `approver_name` and `first_approver_name` each appear more than once in the query output, indicating overloaded signatures (different argument types) rather than duplicate functions.

## Allow-list intent (§1.7/§1.8)

Per the decision log (#3), new writes and any write touching money or more than one table at once must go through a checked database function. This table is the starting point for that allow-list. A CI check should assert that every `SECURITY DEFINER` function granted to `authenticated` is listed here, failing the build if a new one appears without a corresponding row and sign-off — catching drift, not verifying correctness.

This list does not claim any function here is correctly scoped or free of privilege-escalation bugs. Each "guard not independently re-verified" function should be read line-by-line before being relied on as a security boundary.
