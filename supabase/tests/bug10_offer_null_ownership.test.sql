-- BUG-10: a staff login without request permissions can't withdraw a
-- staff-posted offer, or claim with a NULL doctor.
begin;

insert into public.shifts (id, entity_id, doctor_id, branch_id, shift_date, start_time, end_time, day_type, publish_status, published_at)
values ('5f000000-0000-0000-0000-000000001001', 'e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000002',
        'b0000000-0000-0000-0000-00000000000a', current_date + 7, '09:00', '17:00', 'working', 'published', now());

insert into public.doctor_branches (entity_id, doctor_id, branch_id)
values ('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-00000000000a');

-- A staff-posted offer: no posting doctor.
insert into public.shift_offers (id, entity_id, shift_id, branch_id, posted_by_user_id, posted_by_doctor_id, expires_at)
values ('0f000000-0000-0000-0000-000000001001', 'e0000000-0000-0000-0000-000000000001', '5f000000-0000-0000-0000-000000001001',
        'b0000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', null, now() + interval '6 days');

select test.as_user('07'); -- no permissions, no doctor
do $$
begin
  assert test.sqlstate_of($q$ select public.withdraw_offer('0f000000-0000-0000-0000-000000001001') $q$) = '42501',
    'staff without permissions withdrew a staff-posted offer';
  assert test.sqlstate_of($q$ select public.claim_offer('0f000000-0000-0000-0000-000000001001', null) $q$) = '42501',
    'staff without permissions claimed with a NULL doctor';
end $$;

-- A doctor who didn't post it can't withdraw it either.
select test.as_user('02');
do $$
begin
  assert test.sqlstate_of($q$ select public.withdraw_offer('0f000000-0000-0000-0000-000000001001') $q$) = '42501',
    'an unrelated doctor withdrew a staff-posted offer';
end $$;

-- The branch manager (requests permission) still can.
select test.as_user('04');
select public.withdraw_offer('0f000000-0000-0000-0000-000000001001');
select test.as_service();
do $$
begin
  assert (select status from public.shift_offers where id = '0f000000-0000-0000-0000-000000001001') = 'withdrawn',
    'manager could not withdraw the offer';
end $$;

rollback;
