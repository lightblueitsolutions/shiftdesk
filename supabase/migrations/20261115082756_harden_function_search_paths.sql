-- ShiftDesk — Pin search_path on the remaining trigger functions
--
-- The three functions below reference no tables, so they were written without
-- an explicit search_path. Supabase's security linter flags them anyway, and
-- it is right to: a function with a mutable search_path is a latent hazard the
-- moment someone adds a table reference to it, and the rule is only useful if
-- it holds everywhere rather than case by case.
--
-- Also tightens public.rls_auto_enable(), a Supabase-managed event trigger
-- that auto-enables RLS on new tables in `public`. It is SECURITY DEFINER and
-- was granted to PUBLIC, which includes the `anon` key. Revoking that was
-- verified not to stop the event trigger firing: event triggers are invoked by
-- the server, not through EXECUTE privilege.

create or replace function app.default_feedback_visibility()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.is_visible_to_doctor is null then
    new.is_visible_to_doctor := (new.kind = 'review');
  end if;
  return new;
end;
$$;

create or replace function app.guard_feedback_immutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id is distinct from old.id
     or new.entity_id is distinct from old.entity_id
     or new.doctor_id is distinct from old.doctor_id
     or new.branch_id is distinct from old.branch_id
     or new.kind is distinct from old.kind
     or new.rating is distinct from old.rating
     or new.category is distinct from old.category
     or new.category_other is distinct from old.category_other
     or new.comment is distinct from old.comment
     or new.shift_id is distinct from old.shift_id
     or new.submitted_by_user_id is distinct from old.submitted_by_user_id
     or new.created_at is distinct from old.created_at
  then
    raise exception
      'Complaints and reviews are immutable once submitted (spec section 12). Only visibility may be changed.'
      using errcode = 'raise_exception';
  end if;

  return new;
end;
$$;

create or replace function app.guard_audit_append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception
    'audit_logs is append-only (spec section 4): entries cannot be modified or deleted.'
    using errcode = 'raise_exception';
end;
$$;


-- Keep the Supabase auto-RLS event trigger off the public key.
revoke execute on function public.rls_auto_enable() from public;
revoke execute on function public.rls_auto_enable() from anon;
revoke execute on function public.rls_auto_enable() from authenticated;
