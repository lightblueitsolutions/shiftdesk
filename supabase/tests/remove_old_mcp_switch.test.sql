-- The old MCP switch from PR #139 must be gone after migrations.
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'entities' and column_name = 'mcp_enabled') then
    raise exception 'entities.mcp_enabled still exists';
  end if;
  if exists (select 1 from public.permissions where code = 'mcp.use') then
    raise exception 'permission mcp.use still exists';
  end if;
end $$;
