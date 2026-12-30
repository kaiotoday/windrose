-- Windrose, 4 von 4: Fristen und Daten der fünf Blickfang-Messen, Stand 29.12.2026 nach der Seite des Veranstalters.
-- Geändert wird ein Eintrag nur, wenn Frist UND Termin noch genau den alten Wert haben. Was ihr selbst
-- angepasst habt, bleibt, auch eine eigene Notiz zur Frist. Der alte Stand liegt danach in sicherung.blickfang. Zurück: 4-blickfang-zurueck.sql
begin;
create schema if not exists sicherung;
revoke all on schema sicherung from public, anon, authenticated;
create table if not exists sicherung.blickfang (
  id uuid primary key, dates_text text, event_start date, event_end date, deadline date, deadline_text text,
  neu_deadline date, neu_start date, gesichert_am timestamptz not null default now());

create temporary table neu (id uuid, alt_deadline date, alt_start date, dates_text text, event_start date, event_end date, deadline date) on commit drop;
insert into neu values
  -- Stuttgart, Basel, Hamburg: Termin bleibt
  ('e01ed160-0859-563b-8b6e-0a3aa1ac425d', '2026-10-20', '2027-03-12', null, null, null, '2027-01-25'),
  ('c7bfd65f-f270-5c93-a1e0-fc823e878627', '2026-10-20', '2027-03-19', null, null, null, '2027-01-25'),
  ('582190ed-ba76-5344-9776-02115d567c2b', null,         '2027-10-01', null, null, null, '2027-04-30'),
  -- Zürich, Wien: neue Ausgabe
  ('56a5d5e2-0f2d-5621-9b98-c37c71c534c7', '2026-10-20', '2026-11-20', '19. bis 21. November 2027', '2027-11-19', '2027-11-21', '2027-04-30'),
  ('c41d684b-97bd-5af0-996d-ec402686d38b', null,         '2026-11-06', '5. bis 7. November 2027',   '2027-11-05', '2027-11-07', '2027-04-30');

insert into sicherung.blickfang (id, dates_text, event_start, event_end, deadline, deadline_text, neu_deadline, neu_start)
  select e.id, e.dates_text, e.event_start, e.event_end, e.deadline, e.deadline_text, n.deadline, coalesce(n.event_start, e.event_start)
  from public.entries e join neu n on n.id = e.id
  where e.deadline is not distinct from n.alt_deadline and e.event_start is not distinct from n.alt_start
on conflict (id) do nothing;

update public.entries e set
  deadline = n.deadline,
  -- nur die früheren Hinweise aus der Recherche fallen weg
  deadline_text = case when e.deadline_text in ('Bewerbungsstart noch nicht publiziert', 'letzte freie Flächen; Bewerbung weiterhin möglich') then '' else e.deadline_text end,
  dates_text = coalesce(n.dates_text, e.dates_text),
  event_start = coalesce(n.event_start, e.event_start),
  event_end = coalesce(n.event_end, e.event_end)
from neu n
where n.id = e.id and e.deadline is not distinct from n.alt_deadline and e.event_start is not distinct from n.alt_start;
commit;

-- Kontrolle: die fünf Einträge, wie sie jetzt stehen
select name, city, deadline, event_start, event_end, status from public.entries
where id in ('e01ed160-0859-563b-8b6e-0a3aa1ac425d','c7bfd65f-f270-5c93-a1e0-fc823e878627','582190ed-ba76-5344-9776-02115d567c2b',
  '56a5d5e2-0f2d-5621-9b98-c37c71c534c7','c41d684b-97bd-5af0-996d-ec402686d38b') order by deadline, city;
