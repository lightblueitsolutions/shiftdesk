-- BUG-03: OTP and provisioning-code guesses are spent atomically and capped.
begin;

insert into public.sign_in_otp_challenges (id, target_user_id, identity_hash, code_hash, session_hash, expires_at)
values ('0c000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', 'id', 'hash-1', 'sess-1', now() + interval '10 minutes');

do $$
declare r record; n int := 0;
begin
  -- Three guesses allowed, the third burns the challenge.
  for i in 1..5 loop
    select * into r from public.consume_otp_attempt('0c000000-0000-0000-0000-000000000001', 3);
    if found then n := n + 1; assert r.code_hash = 'hash-1'; end if;
  end loop;
  assert n = 3, format('expected 3 guesses, got %s', n);
  assert (select burned_at is not null from public.sign_in_otp_challenges where id = '0c000000-0000-0000-0000-000000000001'),
    'challenge not burned after the last guess';
  -- A burned challenge can't be claimed.
  assert not public.claim_otp_challenge('0c000000-0000-0000-0000-000000000001'), 'burned challenge claimed';
end $$;

-- Claim succeeds exactly once.
insert into public.sign_in_otp_challenges (id, target_user_id, identity_hash, code_hash, session_hash, expires_at)
values ('0c000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000004', 'id', 'hash-2', 'sess-2', now() + interval '10 minutes');
do $$
begin
  assert public.claim_otp_challenge('0c000000-0000-0000-0000-000000000002'), 'first claim refused';
  assert not public.claim_otp_challenge('0c000000-0000-0000-0000-000000000002'), 'second claim allowed';
  -- No guesses on a consumed challenge.
  perform 1 from public.consume_otp_attempt('0c000000-0000-0000-0000-000000000002', 3);
  assert not found, 'guess allowed on a consumed challenge';
end $$;

-- Expired challenges allow nothing.
insert into public.sign_in_otp_challenges (id, target_user_id, identity_hash, code_hash, session_hash, expires_at)
values ('0c000000-0000-0000-0000-000000000003', null, 'id', 'hash-3', 'sess-3', now() - interval '1 second');
do $$
begin
  perform 1 from public.consume_otp_attempt('0c000000-0000-0000-0000-000000000003', 3);
  assert not found, 'guess allowed on an expired challenge';
end $$;

-- Provisioning: 5 code guesses, then one passphrase try only after the code.
insert into public.provisioning_challenges (id, email, otp_hash, session_hash, expires_at)
values ('0c000000-0000-0000-0000-000000000010', 'admin@test.invalid', 'p-hash', 'p-sess', now() + interval '10 minutes');
do $$
declare n int := 0;
begin
  assert not public.claim_provisioning_passphrase_try('0c000000-0000-0000-0000-000000000010'),
    'passphrase try allowed before the code was verified';
  for i in 1..4 loop
    perform 1 from public.consume_provisioning_attempt('0c000000-0000-0000-0000-000000000010', 5);
    if found then n := n + 1; end if;
  end loop;
  assert n = 4;
  assert public.claim_provisioning_otp('0c000000-0000-0000-0000-000000000010', 30), 'correct code not accepted';
  assert not public.claim_provisioning_otp('0c000000-0000-0000-0000-000000000010', 30), 'code accepted twice';
  perform 1 from public.consume_provisioning_attempt('0c000000-0000-0000-0000-000000000010', 5);
  assert not found, 'code guess allowed after verification';
  assert public.claim_provisioning_passphrase_try('0c000000-0000-0000-0000-000000000010'), 'passphrase try refused';
  assert not public.claim_provisioning_passphrase_try('0c000000-0000-0000-0000-000000000010'), 'second passphrase try allowed';
end $$;

-- Signed-in users and the public key cannot call any of them.
select test.as_user('01');
do $$
begin
  assert test.sqlstate_of($q$ select public.claim_otp_challenge('0c000000-0000-0000-0000-000000000001') $q$) = '42501';
  assert test.sqlstate_of($q$ select * from public.consume_otp_attempt('0c000000-0000-0000-0000-000000000001', 3) $q$) = '42501';
  assert test.sqlstate_of($q$ select public.claim_provisioning_passphrase_try('0c000000-0000-0000-0000-000000000010') $q$) = '42501';
end $$;

rollback;
