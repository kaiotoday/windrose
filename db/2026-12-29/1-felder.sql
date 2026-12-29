-- Windrose, 1 von 4: neue Felder (Kontaktperson, Webseite, weitere Termine, Kosten in Teilen).
-- Fügt nur hinzu: nichts Bestehendes wird geändert oder gelöscht. Mehrfach ausführbar.
-- Die App läuft vorher und nachher. Zurück: 1-felder-zurueck.sql
begin;

alter table public.entries add column if not exists organiser     text;
alter table public.entries add column if not exists contact_name  text;
alter table public.entries add column if not exists contact_role  text;
alter table public.entries add column if not exists contact_email text;
alter table public.entries add column if not exists contact_phone text;
alter table public.entries add column if not exists contact_lang  text;
alter table public.entries add column if not exists contact_note  text;
alter table public.entries add column if not exists last_contact  date;
alter table public.entries add column if not exists website       text;
alter table public.entries add column if not exists answer_by     date;
alter table public.entries add column if not exists pay_by        date;
alter table public.entries add column if not exists setup_at      date;
alter table public.entries add column if not exists cost_items    jsonb;
alter table public.entries add column if not exists currency      text;

-- Kosten sind eine Liste: [["Standgebühr", 180], ["Strom", 25]]
do $$
begin
  if not exists (select 1 from pg_constraint
                 where conname = 'entries_cost_items_list' and conrelid = 'public.entries'::regclass) then
    alter table public.entries add constraint entries_cost_items_list
      check (cost_items is null or jsonb_typeof(cost_items) = 'array');
  end if;
end $$;

-- Rechte je Feld wie bei den bisherigen Feldern. Wer Zugriff hat, regelt weiter RLS (is_allowed).
grant insert (organiser, contact_name, contact_role, contact_email, contact_phone, contact_lang, contact_note,
  last_contact, website, answer_by, pay_by, setup_at, cost_items, currency) on public.entries to authenticated;
grant update (organiser, contact_name, contact_role, contact_email, contact_phone, contact_lang, contact_note,
  last_contact, website, answer_by, pay_by, setup_at, cost_items, currency) on public.entries to authenticated;

commit;

-- Die Schnittstelle kennt die Felder danach sofort.
notify pgrst, 'reload schema';

-- Kontrolle: 14
select count(*) as neue_felder from information_schema.columns
where table_schema = 'public' and table_name = 'entries'
  and column_name in ('organiser','contact_name','contact_role','contact_email','contact_phone','contact_lang','contact_note',
    'last_contact','website','answer_by','pay_by','setup_at','cost_items','currency');
