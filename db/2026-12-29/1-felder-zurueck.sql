-- Windrose, Weg zurück zu 1-felder.sql.
-- ACHTUNG: entfernt die 14 neuen Felder samt Inhalt aus der Tabelle. Der Inhalt wird vorher in
-- sicherung.entries_felder kopiert (nicht über die Schnittstelle erreichbar).
-- Jeder Lauf legt eine weitere Kopie mit Zeitpunkt dazu. Eine frühere Kopie wird nie gelöscht oder überschrieben.
-- Wieder vorwärts: 1-felder.sql, danach holt 1-felder-inhalt.sql den Inhalt zurück.
begin;
-- Niemand schreibt zwischen Kopie und Umbau: sonst ginge verloren, was in diesem Augenblick gespeichert wird.
lock table public.entries in access exclusive mode;

create schema if not exists sicherung;
revoke all on schema sicherung from public, anon, authenticated;
create table if not exists sicherung.entries_felder (
  id uuid, organiser text, contact_name text, contact_role text, contact_email text, contact_phone text, contact_lang text,
  contact_note text, last_contact date, website text, answer_by date, pay_by date, setup_at date, cost_items jsonb, currency text,
  gesichert_am timestamptz);
insert into sicherung.entries_felder (id, organiser, contact_name, contact_role, contact_email, contact_phone, contact_lang, contact_note,
    last_contact, website, answer_by, pay_by, setup_at, cost_items, currency, gesichert_am)
  select id, organiser, contact_name, contact_role, contact_email, contact_phone, contact_lang, contact_note,
    last_contact, website, answer_by, pay_by, setup_at, cost_items, currency, now()
  from public.entries
  where concat(organiser, contact_name, contact_role, contact_email, contact_phone, contact_lang, contact_note,
    last_contact, website, answer_by, pay_by, setup_at, cost_items, currency) <> '';

alter table public.entries drop constraint if exists entries_cost_items_list;
alter table public.entries
  drop column organiser, drop column contact_name, drop column contact_role, drop column contact_email,
  drop column contact_phone, drop column contact_lang, drop column contact_note, drop column last_contact,
  drop column website, drop column answer_by, drop column pay_by, drop column setup_at,
  drop column cost_items, drop column currency;

commit;
notify pgrst, 'reload schema';

-- Kontrolle: je Lauf so viele Einträge mit Inhalt gesichert
select gesichert_am, count(*) as gesichert from sicherung.entries_felder group by gesichert_am order by gesichert_am;
