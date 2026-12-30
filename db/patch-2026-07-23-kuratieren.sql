-- ============================================================================
-- Windrose, Patch 2026-07-23: Ansicht „Zu kuratieren"
-- ----------------------------------------------------------------------------
-- Im Supabase SQL-Editor ausführen. Idempotent: mehrfaches Ausführen ist
-- gefahrlos. Ändert KEINE bestehenden Daten.
--
-- Was der Patch macht:
--   1. Neue Spalte `is_suggestion`: markiert recherchierte Vorschläge, die noch
--      niemand geprüft hat. Bestehende Einträge bleiben false (= Aktiv).
--   2. Neue Spalte `source`: woher der Vorschlag stammt (Quell-URL / Recherche).
--   3. Index auf die drei Ansichts-Spalten.
--
-- Ansichten in der App danach:
--   Aktiv          → is_suggestion = false und archived = false
--   Zu kuratieren  → is_suggestion = true  und archived = false
--   Archiv         → archived = true
--
-- Danach db/suggestions.sql laufen lassen (die eigentlichen Vorschläge).
-- ============================================================================

alter table public.entries
  add column if not exists is_suggestion boolean not null default false;

alter table public.entries
  add column if not exists source text;

comment on column public.entries.is_suggestion is
  'true = recherchierter Vorschlag, wartet auf Kuratierung. Übernehmen = auf false setzen.';
comment on column public.entries.source is
  'Herkunft des Eintrags (Quell-URL bzw. Recherche-Segment). Nur bei Vorschlägen gefüllt.';

-- Die Liste filtert immer über diese drei Spalten: ein gemeinsamer Index hilft,
-- sobald ein paar hundert Vorschläge drin liegen.
create index if not exists entries_view_idx
  on public.entries (is_suggestion, archived, deadline);

-- RLS: keine neue Policy nötig. `entries_all` aus db/setup.sql deckt alle
-- Spalten der Tabelle ab (for all to authenticated using public.is_allowed()).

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
