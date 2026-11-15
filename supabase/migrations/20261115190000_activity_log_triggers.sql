-- The activity trail (spec section 4): who changed what, with old and new
-- values, one row per changed field.
--
-- The audit_logs table and its append-only guard existed, but nothing wrote
-- to it. This trigger does, on every table that holds tenant data. It runs as
-- definer so it can always write, and authenticated users lose their own
-- INSERT on the table, so an entry can no longer be forged from the API.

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
    v_row->>'username', v_row->>'shift_date', v_row->>'work_date', v_row->>'period_month', v_row->>'permission_code'
  );
  k text;
begin
  -- An entity being deleted takes its trail with it; nothing to record.
  if v_entity is null or not exists (select 1 from public.entities e where e.id = v_entity) then
    return null;
  end if;
  -- The actor must belong to this entity (a platform admin has no user row).
  if v_actor is not null and not exists (select 1 from public.users u where u.id = v_actor and u.entity_id = v_entity) then
    v_actor := null;
  end if;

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

do $$
declare
  t text;
begin
  foreach t in array array[
    'entities', 'branches', 'branch_checkin_locations', 'round_off_bands',
    'users', 'roles', 'role_permissions', 'user_branches',
    'doctors', 'doctor_branches', 'doctor_branch_rates',
    'shift_templates', 'shift_template_days', 'shifts',
    'attendance_records', 'regularisation_requests',
    'leave_requests', 'shift_swap_requests', 'shift_offers', 'shift_offer_claims',
    'wage_periods', 'fee_calculations', 'fee_line_items', 'doctor_feedback'
  ] loop
    execute format(
      'create trigger audit_row after insert or update or delete on public.%I for each row execute function app.audit_row()',
      t
    );
  end loop;
end;
$$;

-- Entries come from the trigger only.
revoke insert, update, delete on public.audit_logs from authenticated, anon;
