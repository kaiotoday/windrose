# Windrose

**Studio Arno · Märkte, Festivals & Messen**

Eine kleine, gemeinsam nutzbare Web-App, mit der Leandra und Arno mögliche
Verkaufs-Standorte in Europa sammeln: Festivals, Märkte und Messen — auf einer
**Karte** und in einer **Liste**, mit **Bewerbungsfristen** und **Bewerbungs-Status**.

Die App ist eine reine statische Seite (kein Build, kein Node-Projekt) und läuft
auf **GitHub Pages**. Als Datenspeicher dient **Supabase** (geteilt zwischen euch
beiden). Solange kein Supabase eingetragen ist, läuft alles im **Demo-Modus**
lokal im Browser mit Beispieldaten.

---

## Was kann die App?

- **Fristen** als erste Ansicht: die nächste Frist gross, danach alle weiteren nach
  Monat, daneben Antworten, Zusagen, Warteliste und was zu prüfen ist.
- **Karte, Liste und Monatskalender.** Auf der Karte wird, was sich berühren würde,
  ein Feld mit der Anzahl, das eine Liste öffnet. Im Kalender stehen die Fristen in
  einer eigenen Zeile, lange Märkte als Balken, eure Besuche darunter.
- **Eintrag** mit Weg der Bewerbung (Offen, Beworben, Wartet) und Ergebnis (Zugesagt,
  Warteliste, Abgesagt), Kontaktperson, Anmeldeformular und Webseite als Knöpfen,
  Terminen, Kosten mit Summe, Notiz, Besuch, Anhängen und Kalenderdatei.
- **Neuer Eintrag** in drei Schritten: Name, Ort, Frist. Ort suchen, auf der Karte
  wählen oder einen Karten-Link einfügen. Alles Weitere ist aufklappbar.
- **Suche und Filter** nach Land, Art und Status, gleich für Karte, Liste und Kalender.
- **Aktiv, Vorschläge, Archiv.** Vorschläge stören die Fristen nicht.
- **Geteilt in Echtzeit** mit Supabase. Haben beide gleichzeitig geändert, fragt die App.
- **Ohne Netz** zeigt sie den letzten Stand dieses Geräts, nur zum Lesen.
- Hell und dunkel nach dem System, zum Homescreen hinzufügbar.

Kontaktperson, Webseite, Warteliste, Kosten in Teilen und die Termine «Antwort bis»,
«Zahlen bis» und «Aufbau» erscheinen, sobald die Datenbank die neuen Felder kennt
(`db/2026-12-29/LIESMICH.md`). Vorher läuft die App mit den bisherigen Feldern.

---

## Lokal ausprobieren

Die App braucht keinen Build. Am einfachsten mit Python (auf Mac vorinstalliert):

```bash
cd "Leandra - Map thingy"
python3 -m http.server 8123
```

Dann im Browser **http://localhost:8123** öffnen.

> Direkt per Doppelklick auf `index.html` (also `file://…`) funktioniert **nicht**
> zuverlässig — bitte immer über einen kleinen Server öffnen wie oben.

Ohne eingetragenes Supabase startet die App im **Demo-Modus**: erfundene Märkte aus
`demo/seed-demo.js`, alles lokal im Browser, kein Login. Oben rechts steht dann
«Demo, nicht geteilt», dort lässt sie sich auch zurücksetzen.

**Prüfen:** `bash scripts/full-test.sh` (Syntax, Datenschicht, Start ohne Netz, SQL auf
einer Wegwerf-Datenbank, Texte, Klicks im Browser). Die Klicks brauchen die Workbench
von Kaio; ohne sie: `WINDROSE_OHNE_BROWSER=1 bash scripts/full-test.sh`.

---

## Änderungen mit GitHub Desktop (für Leandra & Arno)

So spielt ihr Änderungen ein, ohne die Kommandozeile:

1. **GitHub Desktop** öffnen und das Repository auswählen.
2. Vor dem Arbeiten oben auf **„Fetch origin" / „Pull"** klicken, damit ihr die
   neuesten Änderungen der anderen Person habt.
3. Dateien ändern (z.B. mit einem Editor) — oder einfach Inhalte in der laufenden
   App bearbeiten, wenn Supabase eingerichtet ist (dann braucht es dafür **kein** Git).
4. In GitHub Desktop erscheinen die Änderungen links. Unten eine kurze
   **Beschreibung** eintragen und **„Commit to main"** klicken.
5. Oben **„Push origin"** klicken. Nach ein bis zwei Minuten ist die Seite
   auf GitHub Pages aktualisiert.

> **Wichtig:** Vor dem Push kurz lokal testen (siehe oben), damit nichts
> Kaputtes online geht.

---

## GitHub Pages aktivieren (einmalig)

1. Im Repository auf **Settings → Pages**.
2. Bei **„Build and deployment"** als Source **„Deploy from a branch"** wählen.
3. Branch **`main`** und Ordner **`/ (root)`** auswählen, **Save**.
4. Nach kurzer Zeit erscheint oben die öffentliche Adresse
   (z.B. `https://euername.github.io/windrose/`).

---

## Supabase einrichten (damit ihr die Daten teilt)

Ohne diesen Schritt läuft die App im Demo-Modus. Für den geteilten Betrieb:

1. **Projekt anlegen** auf [supabase.com](https://supabase.com) (kostenloser Plan reicht).
2. Im Supabase-Dashboard **SQL Editor** öffnen und den Inhalt von
   **`db/setup.sql`** einfügen und ausführen. Das legt Tabellen, Sicherheits-Regeln
   (RLS), den Storage-Bucket und Realtime an. (Kann gefahrlos mehrfach laufen.)
3. Danach **`db/seed.sql`** ausführen — das füllt die 83 kuratierten Standorte ein.
   (Auch mehrfach ausführbar; bestehende Einträge werden nicht überschrieben.)
4. Für die Recherche-Warteschlange danach **`db/suggestions.sql`** ausführen —
   sie enthält 223 bereinigte Vorschläge aus 24 Ländern. Bei einem Upgrade einer
   bereits bestehenden Datenbank vorher einmal
   **`db/patch-2026-07-23-kuratieren.sql`** ausführen. Details und Reihenfolge:
   **`db/README-kuratieren.md`**.
   (Beide Patches vom 23.07.2026 sind auf eurer Datenbank längst ausgeführt.
   Ein weiterer Lauf schadet nicht: sie nehmen keine Rechte mehr weg.)
5. Bei einem bestehenden Projekt für die Kalender-Besuchsplanung einmal
   **`db/patch-2026-07-23-kalender.sql`** ausführen. Bei einer frischen
   Einrichtung ist die Änderung bereits in `db/setup.sql` enthalten.
6. **E-Mails freischalten:** Ganz unten in `db/setup.sql` stehen drei
   auskommentierte Zeilen. Tragt dort eure echten E-Mail-Adressen ein
   (klein geschrieben), Kommentarzeichen `--` entfernen und diese Zeilen im
   SQL Editor ausführen. Nur freigeschaltete Adressen haben Zugriff.
7. **Zugangsdaten holen:** In Supabase unter **Project Settings → API**:
   - **Project URL** (z.B. `https://abcxyz.supabase.co`)
   - **anon public** Key
8. Diese beiden Werte in **`config.js`** eintragen:

   ```js
   window.STANDORT_CONFIG = {
     supabaseUrl: "https://abcxyz.supabase.co",
     supabaseAnonKey: "eyJhbGciOi…"   // der 'anon public' Key
   };
   ```

9. `config.js` committen und pushen (GitHub Desktop). Fertig — beim nächsten
   Öffnen erscheint ein **Login** (E-Mail eingeben → **Anmelde-Link** in der Mail
   auf demselben Gerät anklicken). Danach seht ihr beide dieselben, live geteilten Daten.

> **Sicherheit:** Der `anon`-Key **darf** öffentlich im Repo stehen. Er allein
> gibt keinen Datenzugriff — die RLS-Regeln lassen nur eure freigeschalteten
> E-Mails an die Daten. **Niemals** den `service_role`-Key oder Passwörter ins
> Repo legen.

### E-Mail-Login (Anmelde-Link)

Der Login läuft über einen **Anmelde-Link (Magic Link)**: E-Mail eingeben →
Supabase schickt eine Mail mit einem Link → diesen Link **auf demselben Gerät**
öffnen, und die App meldet einen automatisch an (supabase-js liest die Session
aus der zurückkehrenden URL und räumt die Adresszeile danach auf).

Der Versand läuft über einen **eigenen SMTP-Absender (Resend)** — eingerichtet
unter **Authentication → Emails → Enable custom SMTP** (Host `smtp.resend.com`,
Port `465`, Username `resend`, Passwort = Resend-API-Key). Damit sind eigene
Mail-Vorlagen möglich: In **Authentication → Email Templates** steckt in
**„Confirm signup"** UND **„Magic Link"** dieselbe Vorlage aus
[`db/email-template.html`](db/email-template.html) (Windrose-Look, nur
Anmelde-Button, kein Code), Betreff `Anmelden bei Windrose`.

**Einzige nötige Einstellung:** Unter **Authentication → URL Configuration** die
**Site URL** auf eure GitHub-Pages-Adresse setzen
(z.B. `https://euername.github.io/windrose/`). Sonst zeigen die Anmelde-Links ins
Leere. Die App gibt beim Anmelden zusätzlich die aktuelle Seiten-URL als
`emailRedirectTo` mit.

> Der **Code-Weg ist bewusst aus**, es gibt nur den Magic-Link. Falls er je gebraucht
> wird: in `config.js` `emailCode: true` setzen und `{{ .Token }}` in die
> Mail-Vorlage aufnehmen.

**Neue Konten sind gesperrt:** In `config.js` steht `shouldCreateUser: false`, so entsteht
beim Anmelden nie ein Konto für eine fremde Adresse. Die App allein hält aber einen direkten
Aufruf an Supabase nicht auf, darum gehört ein Schalter im Dashboard dazu: unter
**Authentication, Sign In / Providers** den Punkt **«Allow new users to sign up»** ausschalten.

- **Vorher prüfen:** Unter **Authentication, Users** muss jede Person stehen, die sich anmelden
  soll. Wer dort fehlt, bekommt keinen Link mehr.
- **Neue Person:** dort mit **Add user** ein Konto anlegen und die Adresse in `allowed_users`
  eintragen (Schritt 6 oben).

---

## Keepalive (Free-Tier nicht einschlafen lassen)

Supabase pausiert Projekte im kostenlosen Plan nach längerer Inaktivität.
Die Datei **`.github/workflows/keepalive.yml`** fragt darum einmal täglich die
Datenbank nach dem heutigen Datum (Funktion `wach()` aus
`db/2026-12-29/3-wach.sql`). Kommt nach drei Versuchen kein Datum, wird der Job
rot und GitHub schickt eine Mail.

Damit das funktioniert, im GitHub-Repo unter
**Settings, Secrets and variables, Actions** hinterlegen:

- **Variable**: `SUPABASE_URL` = eure Project URL
- **Secret**: `SUPABASE_ANON_KEY` = euer anon-Key

Fehlt eines davon, wird der Job ebenfalls rot. Der Ablauf lässt sich unter
**Actions, Supabase Keepalive, Run workflow** auch manuell testen.

---

## Projektstruktur

```
index.html                     Gerüst und Ladebild
app.js                         Ansichten, Eintrag, Formular, Anmeldung
map.js + europa.js             Karte: eigene Umrisse, nah dran Strassen von OpenFreeMap
data.js                        Datenschicht (Demo oder Supabase), letzter Stand ohne Netz
sw.js                          Start ohne Netz (nur die App, keine Einträge)
styles.css + fonts/            Design und Schrift
config.js                      Supabase-Zugang, leer = Demo
demo/seed-demo.js              erfundene Märkte für die Demo
seed.js                        kuratierte Standorte, nur Quelle für db/seed.sql (ohne Kontakte, die stehen nur in der Datenbank)
vendor/                        Supabase und MapLibre in fester Fassung
manifest.json + icon*          Name und Zeichen für den Homescreen
db/setup.sql                   Schema, Rechte, Speicher, Echtzeit (für neue Projekte)
db/2026-12-29/                 Änderungen für die bestehende Datenbank, je mit Rückweg
db/seed.sql, db/suggestions.sql  Standorte und Vorschläge
scripts/full-test.sh           die ganze Prüfung
scripts/generate-seed-sql.js   erzeugt db/seed.sql aus seed.js
.github/workflows/keepalive.yml  täglicher Ruf an Supabase
studio_arno_vertrieb-7.html    ursprünglicher Prototyp (nur Referenz)
```

Der Prototyp `studio_arno_vertrieb-7.html` bleibt als Referenz liegen und wird
von der App nicht verwendet.

Wer `seed.js` redaktionell ergänzt, erzeugt die passende SQL-Datei danach mit
`node scripts/generate-seed-sql.js`. Das Skript prüft dabei UUIDs, Slugs,
Kategorien, Koordinaten, Datumsfelder, Links und doppelte Einträge.
