-- B-10 (Demo audit): Dr2's Thursday shift, which came to him by a swap,
-- still pointed at Dr1's weekly template day, so it carried Dr1's template
-- label. Swaps and open-shift confirmations move a shift by changing
-- doctor_id, and nothing cleared what belonged to the old assignee.
--
-- When a shift changes hands, its template link and note go with the old
-- doctor (unless the same statement sets a new note on purpose). Existing
-- mismatches are cleared once, below.

create or replace function app.reassigned_shift_drops_template()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.doctor_id is distinct from old.doctor_id then
    new.template_day_id := null;
    if new.note is not distinct from old.note then
      new.note := null;
    end if;
  end if;
  return new;
end;
$$;

comment on function app.reassigned_shift_drops_template() is
  'B-10: a shift moved to another doctor (swap, offer) drops the old doctor''s template link and note.';

create trigger reassigned_shift_drops_template
  before update of doctor_id on public.shifts
  for each row execute function app.reassigned_shift_drops_template();

-- One-off clean-up of shifts already pointing at someone else's template.
update public.shifts s
set template_day_id = null
from public.shift_template_days td
join public.shift_templates t on t.id = td.template_id
where s.template_day_id = td.id
  and t.doctor_id <> s.doctor_id;
