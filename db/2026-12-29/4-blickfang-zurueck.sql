-- Windrose, Weg zurück zu 4-blickfang.sql: stellt den gesicherten Stand her, aber nur dort, wo seither niemand
-- Frist, Termin oder die Texte dazu geändert hat. Verglichen wird jedes Feld, das zurückgestellt würde.
-- Aus der Sicherung verschwinden nur die Zeilen, die wirklich zurückgestellt wurden.
begin;
create temporary table neu (id uuid, dates_text text, event_end date) on commit drop;
insert into neu values
  -- Was 4-blickfang.sql zusätzlich gesetzt hat; bei den übrigen drei blieben Text und letzter Tag
  ('56a5d5e2-0f2d-5621-9b98-c37c71c534c7', '19. bis 21. November 2027', '2027-11-21'),
  ('c41d684b-97bd-5af0-996d-ec402686d38b', '5. bis 7. November 2027',   '2027-11-07');

with zurueck as (
  update public.entries e set
    dates_text = s.dates_text, event_start = s.event_start, event_end = s.event_end,
    deadline = s.deadline, deadline_text = s.deadline_text
  from sicherung.blickfang s left join neu n on n.id = s.id
  where s.id = e.id
    and e.deadline is not distinct from s.neu_deadline
    and e.event_start is not distinct from s.neu_start
    and e.event_end is not distinct from coalesce(n.event_end, s.event_end)
    and e.dates_text is not distinct from coalesce(n.dates_text, s.dates_text)
    and (coalesce(e.deadline_text, '') = '' or e.deadline_text is not distinct from s.deadline_text)
  returning e.id
)
delete from sicherung.blickfang s using zurueck z where s.id = z.id;
commit;

select name, city, deadline, event_start from public.entries
where name ilike 'blickfang%' order by city;

-- Kontrolle: nicht zurückgestellt, weil seither geändert. Der alte Stand liegt weiter in der Sicherung.
select e.name, e.city, s.deadline as alte_frist, s.event_start as alter_beginn, s.event_end as altes_ende, s.deadline_text as alte_notiz
from sicherung.blickfang s join public.entries e on e.id = s.id order by e.city;
