-- BUG-25 (audit 11 Dec 2026): the public demo-request form had no rate limit,
-- sent a ShiftDesk-branded email to any address typed in (a spam relay), and
-- kept no copy of the lead, so a Resend outage lost it.
--
-- Every submission is now stored here first, and counted per IP for the
-- rate limit. Platform data, not tenant data: only the service role (the
-- server action) reads or writes it. RLS is on with no policies.

create table public.contact_submissions (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  organisation text not null,
  phone        text not null,
  email        text not null,
  doctors      text,
  branches     text,
  message      text,
  ip           text,
  emailed_at   timestamptz,
  created_at   timestamptz not null default now()
);

comment on table public.contact_submissions is
  'Demo requests from the public site (BUG-25). Stored before the sales email is sent, so none is lost to an email outage. Service role only.';
comment on column public.contact_submissions.emailed_at is
  'When the sales notification email went out; null if it failed and the lead needs picking up from here.';

-- Rate limit lookups (per IP, recent first) and the sales follow-up list.
create index contact_submissions_ip_created_idx on public.contact_submissions (ip, created_at desc);
create index contact_submissions_created_idx on public.contact_submissions (created_at desc);

alter table public.contact_submissions enable row level security;
revoke all on public.contact_submissions from anon, authenticated;
