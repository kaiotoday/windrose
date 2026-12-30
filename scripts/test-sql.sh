#!/bin/bash
# Prüft die SQL-Dateien auf einer Wegwerf-Datenbank (nur lokal, nur erfundene Einträge).
# Braucht PostgreSQL auf dem Rechner. Aufruf: bash scripts/test-sql.sh
set -uo pipefail
export LC_ALL=en_US.UTF-8 # ohne gültige Sprache startet Postgres auf dem Mac nicht
cd "$(dirname "$0")/.."
command -v initdb >/dev/null && command -v pg_ctl >/dev/null || { echo "SQL: NICHT GEPRÜFT, PostgreSQL fehlt"; exit 0; }
D=$(mktemp -d "${TMPDIR:-/tmp}/wr.XXXXXX"); N="$PWD/db/2026-12-29"; bad=0
ende() { pg_ctl -D "$D/db" -m immediate stop >/dev/null 2>&1; [ -d "$D/db" ] && rm -rf "$D"; }
trap ende EXIT
initdb -D "$D/db" -U postgres -A trust --locale=C --encoding=UTF8 >"$D/init.log" 2>&1 || {
  grep -q "shmget" "$D/init.log" && { echo "SQL: NICHT GEPRÜFT, die Sandbox lässt keine Datenbank starten"; exit 0; }
  tail -3 "$D/init.log"; exit 1; }
# Nur dieser Computer, freier Anschluss, keine Socket-Datei: die Sandbox des Full test erlaubt keine.
P=$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1])')
pg_ctl -D "$D/db" -w -o "-c listen_addresses=127.0.0.1 -c port=$P -c unix_socket_directories='' -c shared_memory_type=mmap -c dynamic_shared_memory_type=mmap -c fsync=off" -l "$D/log" start >/dev/null || { tail -5 "$D/log"; echo "FEHLER SQL: die Datenbank startet nicht, nichts davon geprüft"; exit 1; }
q() { psql -h 127.0.0.1 -p "$P" -U postgres -d "$1" -v ON_ERROR_STOP=1 -qAt "${@:2}" 2>&1; }
run() { local o; o=$(q "$1" -f "$2") || { bad=1; echo "FEHLER in $2: $(echo "$o" | grep -m2 ERROR)"; }; }
is() { local v; v=$(q "$1" -c "$3"); if [ "$v" = "$4" ]; then echo "ok   $2"; else bad=1; echo "FEHLER $2: «$v» statt «$4»"; fi; }
no() { if q "$1" -c "$3" >/dev/null; then bad=1; echo "FEHLER $2: ging durch"; else echo "ok   $2"; fi; }
# Was Supabase mitbringt, so knapp wie nötig nachgebaut
q postgres -c "create role anon; create role authenticated;" >/dev/null
mk() {
  q postgres -c "create database $1" >/dev/null
  q "$1" -c "create schema auth; create function auth.jwt() returns jsonb language sql stable as \$\$ select coalesce(nullif(current_setting('request.jwt', true), ''), '{}')::jsonb \$\$; grant usage on schema auth to anon, authenticated;
    create schema storage; create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]); create table storage.objects (id uuid, bucket_id text);" >/dev/null
}
ALS="set role authenticated; set request.jwt = '{\"email\":\"wer@example.org\"}';"
W="insert into public.allowed_users values ('wer@example.org'); insert into public.entries (id, name, lat, lng, status, deadline, event_start, event_end, deadline_text, contact, cost) values
 ('e01ed160-0859-563b-8b6e-0a3aa1ac425d','Messe S',48,9,'offen','2026-10-20','2027-03-12','2027-03-14','','alt','180'),
 ('c7bfd65f-f270-5c93-a1e0-fc823e878627','Messe B',47,7,'beworben','2027-02-02','2027-03-19','2027-03-21','selbst','',''),
 ('582190ed-ba76-5344-9776-02115d567c2b','Messe H',53,9,'offen',null,'2027-10-01','2027-10-03','Bewerbungsstart noch nicht publiziert','',''),
 ('56a5d5e2-0f2d-5621-9b98-c37c71c534c7','Messe Z',47,8,'offen','2026-10-20','2026-11-20','2026-11-22','','',''),
 ('c41d684b-97bd-5af0-996d-ec402686d38b','Messe W',48,16,'offen',null,'2026-11-06','2026-11-08','letzte freie Flächen; Bewerbung weiterhin möglich','','')"
ALL="select md5(string_agg(t::text, '|' order by id)) from (select id, name, status, deadline, deadline_text, dates_text, event_start, event_end, contact, cost, note from public.entries) t"

echo "== bestehende Datenbank (setup.sql vor dem Umbau), dann die vier Dateien"
mk alt; git show d975552:db/setup.sql >"$D/alt.sql"; run alt "$D/alt.sql"; q alt -c "$W" >/dev/null; A=$(q alt -c "$ALL")
run alt "$N/1-felder.sql"; run alt "$N/1-felder.sql"
is alt "Felder: bestehende Werte unverändert" "$ALL" "$A"
is alt "Felder: angemeldet schreibbar" "$ALS update public.entries set contact_name='Mira', cost_items='[[\"Stand\",180]]', website='https://example.org', pay_by='2027-01-02' where name='Messe S' returning contact_name" "Mira"
no alt "Felder: Kosten müssen eine Liste sein" "update public.entries set cost_items='{}'"
no alt "ohne Anmeldung kein Lesen" "set role anon; select * from public.entries"
no alt "Warteliste vorher nicht erlaubt" "update public.entries set status='warteliste' where name='Messe S'"
run alt "$N/2-warteliste.sql"; run alt "$N/2-warteliste.sql"
is alt "Warteliste danach erlaubt" "$ALS update public.entries set status='warteliste' where name='Messe W' returning status" "warteliste"
no alt "anderer Status weiter verboten" "update public.entries set status='xy'"
run alt "$N/2-warteliste-zurueck.sql"
is alt "Warteliste zurück: Eintrag wartet" "select status from public.entries where name='Messe W'" "wartet"
no alt "Warteliste zurück: wieder verboten" "update public.entries set status='warteliste'"
q alt -c "update public.entries set status='offen' where name='Messe W'" >/dev/null
run alt "$N/3-wach.sql"; run alt "$N/3-wach.sql"
is alt "wach: ohne Anmeldung das Datum" "set role anon; select public.wach() = current_date" "t"
run alt "$N/4-blickfang.sql"
is alt "Blickfang: vier geändert, eigene Frist bleibt" "select string_agg(right(name,1) || ' ' || deadline || ' ' || event_start, ', ' order by name) from public.entries" "B 2027-02-02 2027-03-19, H 2027-04-30 2027-10-01, S 2027-01-25 2027-03-12, W 2027-04-30 2027-11-05, Z 2027-04-30 2027-11-19"
is alt "Blickfang: eigene Notiz bleibt" "select deadline_text from public.entries where name='Messe B'" "selbst"
run alt "$N/4-blickfang.sql"
q alt -c "update public.entries set deadline='2027-05-05' where name='Messe H'" >/dev/null
# Nur der letzte Tag, nur die Notiz zur Frist: auch das zählt als geändert
q alt -c "update public.entries set event_end='2027-11-22' where name='Messe Z'; update public.entries set deadline_text='Anruf im Mai' where name='Messe W'" >/dev/null
run alt "$N/4-blickfang-zurueck.sql"
is alt "Blickfang zurück: geänderter letzter Tag und eigene Notiz bleiben" "select string_agg(right(name,1) || ' ' || event_end || ' ' || deadline_text, ', ' order by name) from public.entries where name in ('Messe W','Messe Z')" "W 2027-11-07 Anruf im Mai, Z 2027-11-22 "
is alt "Blickfang zurück: die Sicherung der übersprungenen bleibt" "select string_agg(right(e.name,1) || ' ' || s.event_start, ', ' order by e.name) from sicherung.blickfang s join public.entries e using (id)" "H 2027-10-01, W 2026-11-06, Z 2026-11-20"
q alt -c "update public.entries set event_end='2027-11-21' where name='Messe Z'; update public.entries set deadline_text='' where name='Messe W'" >/dev/null
run alt "$N/4-blickfang-zurueck.sql"
is alt "Blickfang zurück: alt, seither Geändertes bleibt" "select string_agg(right(name,1) || ' ' || coalesce(deadline::text,'leer') || ' ' || event_start, ', ' order by name) from public.entries" "B 2027-02-02 2027-03-19, H 2027-05-05 2027-10-01, S 2026-10-20 2027-03-12, W leer 2026-11-06, Z 2026-10-20 2026-11-20"
run alt "$N/3-wach-zurueck.sql"; no alt "wach zurück: Funktion weg" "select public.wach()"
run alt "$N/1-felder-zurueck.sql"
is alt "Felder zurück: Inhalt gesichert" "select contact_name || ' ' || website from sicherung.entries_felder where contact_name is not null" "Mira https://example.org"
no alt "Sicherung nicht für Angemeldete" "$ALS select * from sicherung.entries_felder"
run alt "$N/1-felder.sql"; run alt "$N/1-felder-zurueck.sql"
is alt "Felder: vor, zurück, vor, zurück: die erste Kopie lebt" "select contact_name || ' ' || website || ' ' || (cost_items->0->>1) from sicherung.entries_felder where contact_name = 'Mira'" "Mira https://example.org 180"
run alt "$N/1-felder.sql"; q alt -c "update public.entries set contact_name='Neu' where name='Messe B'; insert into sicherung.entries_felder (id, contact_name, gesichert_am) select id, 'Alt', now() from public.entries where name='Messe B'" >/dev/null
run alt "$N/1-felder-inhalt.sql"; run alt "$N/1-felder-inhalt.sql"
is alt "Felder: Inhalt wieder da, Neueres bleibt" "select string_agg(contact_name || ' ' || coalesce(pay_by::text,'leer'), ', ' order by name) from public.entries where contact_name is not null" "Neu leer, Mira 2027-01-02"
for f in kuratieren kalender kuratieren; do run alt "db/patch-2026-07-23-$f.sql"; done
is alt "alte Patches danach: Kontakt und Besuch weiter schreibbar" "$ALS update public.entries set contact_name='Mira', visit_start='2027-03-12', visit_end='2027-03-13', currency='CHF' where name='Messe S' returning contact_name || visit_start" "Mira2027-03-12"
q alt -c "grant insert, update on public.entries to authenticated" >/dev/null; run alt "db/patch-2026-07-23-kuratieren.sql"
no alt "alte Patches: breites Recht weg, Quelle gesperrt" "$ALS update public.entries set source='x'"
is alt "alte Patches: App-Felder danach offen" "$ALS update public.entries set website='https://example.org/neu', visit_end='2027-03-14' where name='Messe S' returning website" "https://example.org/neu"
run alt "$N/1-felder-zurueck.sql"
is alt "Felder zurück: Alltag geht weiter" "$ALS update public.entries set status='beworben' where name='Messe S' returning status" "beworben"

echo "== neue Datenbank (setup.sql von heute), zweimal"
mk neu; run neu db/setup.sql; run neu db/setup.sql; q neu -c "$W" >/dev/null
is neu "neu: alle Felder schreibbar" "$ALS update public.entries set status='warteliste', contact_name='Mira', currency='CHF' where name='Messe S' returning status || contact_name" "wartelisteMira"
is neu "neu: Fremde sehen nichts" "set role authenticated; set request.jwt = '{\"email\":\"fremd@example.org\"}'; select count(*) from public.entries" "0"
q neu -c "create policy offen on storage.objects for select to public using (true)" >/dev/null
is neu "neu: fremde Regel am Speicher wird genannt" "select (count(*) = 1)::text from pg_policies where schemaname='storage' and policyname='offen'" "true"
w=$(q neu -f db/setup.sql); case "$w" in *"Fremde Regel"*offen*) echo "ok   neu: Hinweis auf die fremde Regel" ;; *) bad=1; echo "FEHLER neu: kein Hinweis auf die fremde Regel" ;; esac
for f in 1-felder 2-warteliste 3-wach 4-blickfang; do run neu "$N/$f.sql"; done
[ $bad = 0 ] && echo "SQL: alles gut" || echo "SQL: FEHLER"
exit $bad
