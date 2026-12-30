-- Windrose: Besuchsplanung für die Kalenderansicht
-- Im Supabase SQL Editor einmal ausführen. Idempotent.

alter table public.entries add column if not exists visit_start date;
alter table public.entries add column if not exists visit_end   date;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'entries_visit_order'
  ) then
    alter table public.entries add constraint entries_visit_order
      check (visit_end is null or visit_start is null or visit_end >= visit_start);
  end if;
end $$;

create index if not exists entries_visit_idx
  on public.entries(visit_start)
  where visit_start is not null;

-- Rechte je Feld: `source` und die Auditfelder bleiben zu. Dieser Patch gibt nur dazu und nimmt nie etwas weg: bis zum
-- 30.12.2026 entzog er zuerst alles, und nach einer späteren Änderung liess sich dann nichts mehr speichern.
-- Einzige Ausnahme ist ein altes, breites Recht auf die ganze Tabelle: das wird durch die Rechte auf die App-Felder
-- ersetzt, samt allen späteren Feldern, die es schon gibt.
do $$
declare
  felder text;
begin
  if has_table_privilege('authenticated', 'public.entries', 'INSERT')
     or has_table_privilege('authenticated', 'public.entries', 'UPDATE') then
    revoke insert, update on public.entries from authenticated;
  end if;
  select string_agg(quote_ident(column_name), ', ') into felder
  from information_schema.columns
  where table_schema = 'public' and table_name = 'entries' and column_name in (
    'name','category','city','country','lat','lng','dates_text','event_start','event_end','deadline','deadline_text',
    'status','link','contact','note','cost','visit_start','visit_end','archived','is_suggestion',
    'organiser','contact_name','contact_role','contact_email','contact_phone','contact_lang','contact_note',
    'last_contact','website','answer_by','pay_by','setup_at','cost_items','currency');
  execute format('grant insert (%s), update (%s) on public.entries to authenticated', felder, felder);
end $$;
