-- Windrose, Weg zurück zu 4-blickfang.sql: stellt den gesicherten Stand her, aber nur dort,
-- wo seither niemand Frist oder Termin geändert hat.
begin;
update public.entries e set
  dates_text = s.dates_text, event_start = s.event_start, event_end = s.event_end,
  deadline = s.deadline, deadline_text = s.deadline_text
from sicherung.blickfang s
where s.id = e.id and e.deadline is not distinct from s.neu_deadline and e.event_start is not distinct from s.neu_start;
delete from sicherung.blickfang;
commit;

select name, city, deadline, event_start from public.entries
where name ilike 'blickfang%' order by city;
