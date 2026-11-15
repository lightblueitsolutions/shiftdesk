-- What a doctor sees of the complaints and reviews about them (Ibrahim,
-- 2026-11-15): complaints only once a manager has explicitly chosen "Show to
-- doctor", and nothing that says who logged it or who chose to show it.
--
-- Row-level security cannot hide columns, and the doctor_feedback row carries
-- submitted_by_user_id and visibility_set_by_user_id. So the doctor no longer
-- reads the table; they read this function, which returns only the content.

create or replace function public.my_feedback()
returns table (
  id uuid,
  kind public.feedback_kind,
  rating smallint,
  category text,
  category_other text,
  comment text,
  branch_name text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select f.id, f.kind, f.rating, f.category, f.category_other, f.comment, b.short_name, f.created_at
  from public.doctor_feedback f
  join public.branches b on b.id = f.branch_id
  where f.entity_id = app.current_entity_id()
    and f.doctor_id = app.current_doctor_id()
    and f.is_visible_to_doctor
  order by f.created_at desc
  limit 200;
$$;

revoke all on function public.my_feedback() from public, anon;
grant execute on function public.my_feedback() to authenticated;

alter policy doctor_feedback_select on public.doctor_feedback
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        (select app.is_entity_admin())
        or (select app.is_reporting_manager_for(doctor_id))
        or ((select app.has_permission('feedback.view'))
            and branch_id = any ((select app.user_branch_ids())::uuid[]))
      )
    )
  );
