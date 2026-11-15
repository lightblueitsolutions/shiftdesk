-- Rows with no name of their own (a complaint, a leave request, an
-- attendance record) now name the doctor they belong to in the activity
-- trail, so the log reads "Leave request · Dr Anil" instead of a blank.

create or replace function app.audit_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  v_row jsonb := coalesce(v_new, v_old);
  v_entity uuid := case when tg_table_name = 'entities' then (v_row->>'id')::uuid else (v_row->>'entity_id')::uuid end;
  v_actor uuid := app.current_user_id();
  v_record uuid := case when v_row ? 'id' then (v_row->>'id')::uuid end;
  v_context text := coalesce(
    v_row->>'full_name', v_row->>'short_name', v_row->>'name', v_row->>'legal_name', v_row->>'label',
    v_row->>'username', v_row->>'permission_code'
  );
  v_doctor text;
  k text;
begin
  if v_entity is null or not exists (select 1 from public.entities e where e.id = v_entity) then
    return null;
  end if;
  if v_actor is not null and not exists (select 1 from public.users u where u.id = v_actor and u.entity_id = v_entity) then
    v_actor := null;
  end if;

  if tg_table_name <> 'doctors' and v_row ? 'doctor_id' then
    select d.full_name into v_doctor from public.doctors d where d.id = (v_row->>'doctor_id')::uuid;
  end if;
  v_context := concat_ws(' · ', coalesce(v_context, v_doctor),
    coalesce(v_row->>'shift_date', v_row->>'work_date', v_row->>'period_month'));
  v_context := nullif(v_context, '');

  if tg_op = 'UPDATE' then
    for k in select jsonb_object_keys(v_new) loop
      continue when k in ('updated_at', 'created_at', 'starts_at', 'ends_at');
      if v_new->k is distinct from v_old->k then
        insert into public.audit_logs (entity_id, actor_user_id, table_name, record_id, action, field_name, old_value, new_value, context)
        values (v_entity, v_actor, tg_table_name, v_record, 'update', k, v_old->>k, v_new->>k, v_context);
      end if;
    end loop;
  else
    insert into public.audit_logs (entity_id, actor_user_id, table_name, record_id, action, context)
    values (v_entity, v_actor, tg_table_name, v_record, lower(tg_op)::public.audit_action, v_context);
  end if;
  return null;
end;
$$;

revoke all on function app.audit_row() from public, anon, authenticated;
