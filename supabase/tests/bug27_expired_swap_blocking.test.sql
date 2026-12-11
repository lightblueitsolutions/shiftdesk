-- BUG-27: a swap past its expiry (not yet swept) doesn't block a new one.
begin;

update public.entities set shift_swap_enabled = true where id = 'e0000000-0000-0000-0000-000000000001';
insert into public.doctor_branches (entity_id, doctor_id, branch_id) values
  ('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-00000000000a'),
  ('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-00000000000a');
insert into public.shifts (id, entity_id, doctor_id, branch_id, shift_date, start_time, end_time, day_type, publish_status, published_at)
values ('5f000000-0000-0000-0000-000000002701', 'e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001',
        'b0000000-0000-0000-0000-00000000000a', current_date + 10, '09:00', '17:00', 'working', 'published', now());

-- An earlier one-way swap on the same shift, past its expiry but still 'pending'.
insert into public.shift_swap_requests (entity_id, requester_doctor_id, requester_shift_id, counterparty_doctor_id, status, expires_at)
values ('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', '5f000000-0000-0000-0000-000000002701',
        'd0000000-0000-0000-0000-000000000002', 'pending_counterparty', now() - interval '1 hour');

select test.as_user('01');
do $$
begin
  assert test.sqlstate_of($q$ select public.request_swap('5f000000-0000-0000-0000-000000002701',
    'd0000000-0000-0000-0000-000000000002', null, 'again') $q$) is null, 'an expired swap blocked a new one';
  -- A live pending swap still blocks.
  assert test.sqlstate_of($q$ select public.request_swap('5f000000-0000-0000-0000-000000002701',
    'd0000000-0000-0000-0000-000000000002', null, 'third') $q$) = '23505', 'a live pending swap did not block';
end $$;

rollback;
