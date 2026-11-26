-- B-09 (Demo audit, 22 Nov 2026): the Branch Manager (Aluva only) saw every
-- branch in the org, including Chathannoor's phone and email, and every
-- user. `branches.view` and `users.view` were read as "the whole entity",
-- while doctors and wage runs were already narrowed to the caller's branches.
--
-- Now a branch-scoped login sees:
--   * branches: the ones it is assigned to (user_branches), plus the
--     branches its own doctor profile is rostered at. Entity-wide only with
--     `branches.manage`, which is the right that edits them.
--   * users: itself, plus users who share at least one branch with it.
--     Entity-wide only with `users.manage`.
-- Entity admins and platform admins are unchanged.

create or replace function app.user_shares_branch(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_branches ub
    where ub.user_id = p_user_id
      and ub.branch_id = any (app.user_branch_ids())
  );
$$;

comment on function app.user_shares_branch(uuid) is
  'B-09: whether a user is assigned to at least one of the caller''s branches. SECURITY DEFINER so the users policy can read user_branches without recursing through its RLS.';

revoke all on function app.user_shares_branch(uuid) from public, anon;
grant execute on function app.user_shares_branch(uuid) to authenticated;

alter policy branches_select on public.branches
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        (select app.is_entity_admin())
        or id = any ((select app.user_branch_ids())::uuid[])
        or id = any ((select app.current_doctor_branch_ids())::uuid[])
        or (select app.has_permission('branches.manage'))
      )
    )
  );

alter policy users_select on public.users
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        id = (select app.current_user_id())
        or (select app.is_entity_admin())
        or (select app.has_permission('users.manage'))
        or ((select app.has_permission('users.view')) and app.user_shares_branch(id))
      )
    )
  );
