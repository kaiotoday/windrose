-- Windrose, Weg zurück zu 3-wach.sql. Vorher den Zeitgeber abschalten, der sie aufruft.
drop function if exists public.wach();
notify pgrst, 'reload schema';
