-- BUG-12: a two-way swap of overlapping shifts succeeds.
begin;

insert into public.doctor_branches (entity_id, doctor_id, branch_id) values
  ('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-00000000000a'),
  ('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-00000000000a');

insert into public.shifts (id, entity_id, doctor_id, branch_id, shift_date, start_time, end_time, day_type, publish_status, published_at) values
  ('5f000000-0000-0000-0000-00000000120a', 'e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001',
   'b0000000-0000-0000-0000-00000000000a', current_date + 10, '09:00', '17:00', 'working', 'published', now()),
  ('5f000000-0000-0000-0000-00000000120b', 'e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000002',
   'b0000000-0000-0000-0000-00000000000a', current_date + 10, '10:00', '18:00', 'working', 'published', now());

insert into public.shift_swap_requests (id, entity_id, requester_doctor_id, requester_shift_id, counterparty_doctor_id,
  counterparty_shift_id, status, expires_at)
values ('5a000000-0000-0000-0000-000000001201', 'e0000000-0000-0000-0000-000000000001',
        'd0000000-0000-0000-0000-000000000001', '5f000000-0000-0000-0000-00000000120a',
        'd0000000-0000-0000-0000-000000000002', '5f000000-0000-0000-0000-00000000120b',
        'pending_approver', now() + interval '9 days');

select test.as_user('01');
select public.decide_swap('5a000000-0000-0000-0000-000000001201', true, null);

select test.as_service();
do $$
begin
  assert (select doctor_id::text || ' ' || day_type || ' ' || start_time || '-' || end_time
          from public.shifts where id = '5f000000-0000-0000-0000-00000000120a')
       = 'd0000000-0000-0000-0000-000000000002 working 09:00:00-17:00:00', 'shift A not moved intact';
  assert (select doctor_id::text || ' ' || day_type || ' ' || start_time || '-' || end_time
          from public.shifts where id = '5f000000-0000-0000-0000-00000000120b')
       = 'd0000000-0000-0000-0000-000000000001 working 10:00:00-18:00:00', 'shift B not moved intact';
  assert (select status from public.shift_swap_requests where id = '5a000000-0000-0000-0000-000000001201') = 'approved',
    'swap not marked approved';
end $$;

rollback;
