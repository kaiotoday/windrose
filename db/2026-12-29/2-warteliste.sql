-- Windrose, 2 von 4: Status «Warteliste» erlauben.
-- Ersetzt die Regel, welche Werte im Feld status stehen dürfen, durch dieselbe Regel mit einem Wert mehr.
-- Kein Eintrag ändert sich. Mehrfach ausführbar. Zurück: 2-warteliste-zurueck.sql
begin;
alter table public.entries drop constraint if exists entries_status_check;
alter table public.entries add constraint entries_status_check
  check (status in ('offen','beworben','wartet','warteliste','zugesagt','abgesagt'));
commit;

-- Kontrolle: genau eine Regel für status, mit warteliste
select conname, pg_get_constraintdef(oid) as regel from pg_constraint
where conrelid = 'public.entries'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%status%';
