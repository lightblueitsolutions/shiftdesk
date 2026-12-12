-- MCP access is on by default: a new organisation starts enabled and every
-- built-in template role, doctors included, carries the "MCP" permission.
begin;

do $$
declare
  v_entity uuid := 'e0000000-0000-0000-0000-000000000001';
  v_missing int;
begin
  assert (select mcp_enabled from public.entities where id = v_entity), 'a new organisation should start with MCP on';

  perform app.seed_template_roles(v_entity);

  select count(*) into v_missing
  from public.roles r
  where r.entity_id = v_entity and r.is_system
    and not exists (
      select 1 from public.role_permissions rp where rp.role_id = r.id and rp.permission_code = 'mcp.use'
    );
  assert v_missing = 0, format('%s template roles lack mcp.use', v_missing);
end;
$$;

rollback;
