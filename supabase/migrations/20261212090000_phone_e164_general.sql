-- LBIT v6.1 audit §12.4: phone number fields must accept full E.164, not
-- just +91. Generalises the five India-only CHECK constraints to the
-- standard E.164 shape (+ country code 1-9, 7-15 digits total after the
-- plus). +91 stays the default in the UI; this migration only widens what
-- the database will accept.
--
-- A fresh read-only audit of the live data (2026-12-12) confirmed every
-- existing non-null value in these five columns already matches the general
-- E.164 pattern, so this is a zero-data-loss change:
--   users.phone                 8 non-null / 14 rows, 0 violate E.164
--   branches.phone              2 non-null / 4 rows,  0 violate E.164
--   entities.super_admin_phone  1 non-null / 2 rows,  0 violate E.164
--   entities.support_phone      1 non-null / 2 rows,  0 violate E.164
--   doctors.mobile               11 non-null / 11 rows, 0 violate E.164

alter table public.users
  drop constraint users_phone_e164_in,
  add constraint users_phone_e164_in check (phone ~ '^\+[1-9][0-9]{6,14}$');

alter table public.branches
  drop constraint branches_phone_e164_in,
  add constraint branches_phone_e164_in check (phone ~ '^\+[1-9][0-9]{6,14}$');

alter table public.entities
  drop constraint entities_super_admin_phone_e164_in,
  add constraint entities_super_admin_phone_e164_in check (super_admin_phone ~ '^\+[1-9][0-9]{6,14}$');

alter table public.entities
  drop constraint entities_support_phone_e164_in,
  add constraint entities_support_phone_e164_in check (support_phone ~ '^\+[1-9][0-9]{6,14}$');

-- doctors.mobile previously required an Indian mobile number specifically
-- (+91 followed by a 6-9 leading digit); general E.164 drops the India-only
-- mobile-prefix rule along with the country lock.
alter table public.doctors
  drop constraint doctors_mobile_e164_in,
  add constraint doctors_mobile_e164_in check (mobile ~ '^\+[1-9][0-9]{6,14}$');
