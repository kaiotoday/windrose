# Datenbank-Änderungen vom 29.12.2026

Noch **nicht ausgeführt**. Jede Datei einzeln im SQL-Editor von Supabase ausführen, in dieser Reihenfolge. Jede hat einen Weg zurück.

| Datei | Was sie tut | Bestehendes |
|---|---|---|
| `1-felder.sql` | 14 neue, leere Felder: Kontaktperson, Webseite, Antwort bis, Zahlen bis, Aufbau, Kosten in Teilen | bleibt unverändert |
| `2-warteliste.sql` | erlaubt den Status «Warteliste» | die Regel für den Status wird ersetzt, kein Eintrag ändert sich |
| `3-wach.sql` | Funktion, die nur das Datum liefert, gegen das Einschlafen der Datenbank | bleibt unverändert |
| `4-blickfang.sql` | neue Fristen und Daten von fünf Messen | nur Einträge, die noch den alten Wert haben |

- Die App erkennt selbst, ob die Felder da sind. Ohne Datei 1 zeigt sie Kontakt und Kosten wie bisher als Text.
- Fehlt nur Datei 2, sagt die App beim Speichern von «Warteliste», dass die Datenbank das noch nicht kennt.
- Vor dem Ausführen in Supabase eine Sicherung machen. Die Wege zurück legen Kopien im Bereich `sicherung` ab, der über die Schnittstelle nicht erreichbar ist.
- Prüfung: `bash scripts/test-sql.sh` führt alle Dateien samt Rückwegen auf einer leeren Wegwerf-Datenbank mit erfundenen Einträgen aus, nie auf der laufenden. Erst ausführen, wenn diese Prüfung grün war.
