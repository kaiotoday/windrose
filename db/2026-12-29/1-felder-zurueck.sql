-- Windrose, Weg zurück zu 1-felder.sql.
-- ACHTUNG: entfernt die 14 neuen Felder samt Inhalt aus der Tabelle. Der Inhalt wird vorher in
-- sicherung.entries_felder kopiert (nicht über die Schnittstelle erreichbar).
begin;

create schema if not exists sicherung;
revoke all on schema sicherung from public, anon, authenticated;
drop table if exists sicherung.entries_felder;
create table sicherung.entries_felder as
  select id, organiser, contact_name, contact_role, contact_email, contact_phone, contact_lang, contact_note,
    last_contact, website, answer_by, pay_by, setup_at, cost_items, currency, now() as gesichert_am
  from public.entries;

alter table public.entries drop constraint if exists entries_cost_items_list;
alter table public.entries
  drop column organiser, drop column contact_name, drop column contact_role, drop column contact_email,
  drop column contact_phone, drop column contact_lang, drop column contact_note, drop column last_contact,
  drop column website, drop column answer_by, drop column pay_by, drop column setup_at,
  drop column cost_items, drop column currency;

commit;
notify pgrst, 'reload schema';

-- Kontrolle: so viele Zeilen sind gesichert
select count(*) as gesichert from sicherung.entries_felder;
