-- BUG-14: turning down every claimant reopens the offer instead of looping.
begin;

insert into public.doctors (id, entity_id, category_code, full_name, mobile, home_branch_id) values
  ('d0000000-0000-0000-0000-000000001401', 'e0000000-0000-0000-0000-000000000001', 'permanent', 'Dr X', '+919000001401', 'b0000000-0000-0000-0000-00000000000a'),
  ('d0000000-0000-0000-0000-000000001402', 'e0000000-0000-0000-0000-000000000001', 'permanent', 'Dr Y', '+919000001402', 'b0000000-0000-0000-0000-00000000000a');
insert into public.doctor_branches (entity_id, doctor_id, branch_id) values
  ('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-00000000000a'),
  ('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000001401', 'b0000000-0000-0000-0000-00000000000a'),
  ('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000001402', 'b0000000-0000-0000-0000-00000000000a');

insert into public.shifts (id, entity_id, doctor_id, branch_id, shift_date, start_time, end_time, day_type, publish_status, published_at)
values ('5f000000-0000-0000-0000-000000001401', 'e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000002',
        'b0000000-0000-0000-0000-00000000000a', current_date + 7, '09:00', '17:00', 'working', 'published', now());
insert into public.shift_offers (id, entity_id, shift_id, branch_id, posted_by_user_id, expires_at)
values ('0f000000-0000-0000-0000-000000001401', 'e0000000-0000-0000-0000-000000000001', '5f000000-0000-0000-0000-000000001401',
        'b0000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', now() + interval '6 days');

select test.as_user('01');
select public.claim_offer('0f000000-0000-0000-0000-000000001401', 'd0000000-0000-0000-0000-000000001401'); -- X first
select public.claim_offer('0f000000-0000-0000-0000-000000001401', 'd0000000-0000-0000-0000-000000001402'); -- Y behind

select public.confirm_offer('0f000000-0000-0000-0000-000000001401', false); -- turn X down
do $$
begin
  assert (select doctor_id from public.shift_offer_claims where offer_id = '0f000000-0000-0000-0000-000000001401' and status = 'won')
       = 'd0000000-0000-0000-0000-000000001402', 'Y did not take over after X was turned down';
end $$;

select public.confirm_offer('0f000000-0000-0000-0000-000000001401', false); -- turn Y down
do $$
begin
  assert not exists (select 1 from public.shift_offer_claims where offer_id = '0f000000-0000-0000-0000-000000001401' and status = 'won'),
    'a turned-down doctor won again';
  assert (select count(*) from public.shift_offer_claims where offer_id = '0f000000-0000-0000-0000-000000001401' and status = 'rejected') = 2,
    'both claims should be rejected';
  assert (select status from public.shift_offers where id = '0f000000-0000-0000-0000-000000001401') = 'open',
    'offer did not reopen';
end $$;

rollback;
