-- BUG-25: stored demo requests are service-role only. A signed-in user or an
-- anonymous visitor can neither read the leads nor write fake ones.
begin;

select test.as_service();
insert into public.contact_submissions (name, organisation, phone, email, ip)
values ('Test Lead', 'Test Clinic', '+91 98765 43210', 'lead@example.com', '203.0.113.7');

select test.as_user('01');
do $$
begin
  assert test.sqlstate_of($q$ select count(*) from public.contact_submissions $q$) = '42501',
    'an entity admin could read demo requests';
  assert test.sqlstate_of($q$ insert into public.contact_submissions (name, organisation, phone, email)
    values ('x', 'y', '1', 'z@example.com') $q$) = '42501', 'a signed-in user could write a demo request';
end $$;

reset role;
set local role anon;
do $$
begin
  assert test.sqlstate_of($q$ select count(*) from public.contact_submissions $q$) = '42501',
    'an anonymous visitor could read demo requests';
end $$;

reset role;
rollback;
