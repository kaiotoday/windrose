-- Windrose, 3 von 4: kleine Funktion, die nur das heutige Datum liefert.
-- Zweck: ein Zeitgeber ruft sie auf, damit die Datenbank Aktivität hat und nicht pausiert wird.
-- Sie liest keine Tabelle und verrät nichts, darum darf sie auch ohne Anmeldung aufgerufen werden.
-- Aufruf: POST <Projekt-URL>/rest/v1/rpc/wach mit dem öffentlichen anon-Schlüssel.
-- Mehrfach ausführbar. Zurück: 3-wach-zurueck.sql
begin;
create or replace function public.wach()
returns date
language sql
stable
security invoker
set search_path = ''
as $$ select current_date $$;
revoke all on function public.wach() from public;
grant execute on function public.wach() to anon, authenticated;
commit;
notify pgrst, 'reload schema';

-- Kontrolle: heutiges Datum
select public.wach() as heute;
