-- BUG-09: password attempts are booked atomically against every key.
begin;
select test.as_service();

do $$
declare ids uuid[];
begin
  -- Five attempts on the account key, each from a different typed spelling.
  for i in 1..5 loop
    ids := public.register_password_attempt(array['typed-' || i, 'account-x'], '10.0.0.1', 5, 30, 15);
    assert ids is not null and cardinality(ids) = 2, format('attempt %s refused or mis-booked', i);
  end loop;
  -- A sixth spelling of the same account is locked: the account key is full.
  assert public.register_password_attempt(array['typed-6', 'account-x'], '10.0.0.1', 5, 30, 15) is null,
    'sixth attempt on one account was allowed';
  -- Nothing was booked for the refused attempt.
  assert (select count(*) from public.sign_in_password_attempts where identity_hash = 'typed-6') = 0,
    'refused attempt was booked';

  -- A success clears only its own rows: the earlier failures still count.
  ids := public.register_password_attempt(array['account-y'], '10.0.0.2', 5, 30, 15);
  perform public.clear_password_attempts(ids);
  assert (select count(*) from public.sign_in_password_attempts where identity_hash = 'account-y' and cleared_at is null) = 0,
    'success not cleared';

  -- Per-IP cap: 30 failures from one address across different accounts.
  for i in 1..30 loop
    assert public.register_password_attempt(array['ip-acct-' || i], '10.0.0.9', 5, 30, 15) is not null,
      format('ip attempt %s refused early', i);
  end loop;
  assert public.register_password_attempt(array['ip-acct-31'], '10.0.0.9', 5, 30, 15) is null,
    'thirty-first attempt from one IP was allowed';

  -- Old failures fall out of the window.
  update public.sign_in_password_attempts set created_at = now() - interval '16 minutes' where identity_hash = 'account-x';
  assert public.register_password_attempt(array['typed-7', 'account-x'], '10.0.0.3', 5, 30, 15) is not null,
    'lockout did not expire';
end $$;

-- Only the service role may call them.
select test.as_user('01');
do $$
begin
  assert test.sqlstate_of($q$ select public.register_password_attempt(array['k'], null, 5, 30, 15) $q$) = '42501',
    'a signed-in user could book attempts';
  assert test.sqlstate_of($q$ select public.clear_password_attempts(array[gen_random_uuid()]) $q$) = '42501',
    'a signed-in user could clear attempts';
end $$;

rollback;
