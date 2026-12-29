-- Windrose, Weg zurück zu 2-warteliste.sql.
-- Einträge auf der Warteliste bekommen den Status «wartet»; welche das waren, steht danach in sicherung.warteliste.
begin;
create schema if not exists sicherung;
revoke all on schema sicherung from public, anon, authenticated;
create table if not exists sicherung.warteliste (id uuid, gesichert_am timestamptz not null default now());
insert into sicherung.warteliste (id) select id from public.entries where status = 'warteliste';
update public.entries set status = 'wartet' where status = 'warteliste';
alter table public.entries drop constraint if exists entries_status_check;
alter table public.entries add constraint entries_status_check
  check (status in ('offen','beworben','wartet','zugesagt','abgesagt'));
commit;

select count(*) as umgestellt from sicherung.warteliste;
