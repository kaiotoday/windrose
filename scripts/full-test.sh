#!/bin/bash
# Die ganze Prüfung: Syntax, Datenschicht, Start ohne Netz, SQL, Texte und Klicks im Browser.
# Alles im Demo-Modus oder gegen Attrappen, nie gegen die echte Datenbank. Ende 0 heisst: nichts ist rot.
# Jede Klickprüfung läuft still (weniger Bewegung) und einmal mit Bewegung.
# Die Klicks laufen im Stück mit kw shot (WebKit). Wo das nicht geht, etwa im Full test, startet die Prüfung selbst
# einen unsichtbaren Chromium aus ~/Library/Caches/ms-playwright. WINDROSE_BROWSER=webkit oder chromium wählt fest,
# WINDROSE_OHNE_BROWSER=1 lässt die Klicks weg und sagt es. WINDROSE_NUR="ui-hell db-new" macht nur diese Klickläufe, nichts
# sonst: so lassen sich Teile nebeneinander prüfen. Das Ergebnis heisst dann nie «alles gut».
set -uo pipefail
cd "$(dirname "$0")/.."
bad=0; offen=; T=$(mktemp -d "${TMPDIR:-/tmp}/wr-test.XXXXXX"); server=
trap '[ -n "$server" ] && kill "$server" 2>/dev/null' EXIT
part() { echo "== $1"; }
fail() { bad=1; echo "FEHLER $1"; }

if [ -z "${WINDROSE_NUR:-}" ]; then
part "Syntax"
for f in config.js data.js europa.js map.js app.js sw.js seed.js demo/seed-demo.js scripts/*.js; do node --check "$f" || fail "$f"; done
for f in scripts/*.sh; do bash -n "$f" || fail "$f"; done
python3 -c 'import ast,sys; ast.parse(open(sys.argv[1], encoding="utf-8").read())' scripts/pictures-server.py || fail "pictures-server.py"
python3 -m json.tool manifest.json >/dev/null || fail "manifest.json"

part "Texte"
APP="index.html app.js data.js map.js europa.js sw.js styles.css manifest.json demo/seed-demo.js"
python3 - $APP <<'P' || bad=1
import re, sys
bad = 0
names = re.findall(r"\(([A-Z]\w+) & ([A-Z]\w+),", open("CLAUDE.md", encoding="utf-8").read())
names = [n for pair in names[:1] for n in pair]
for f in sys.argv[1:]:
    t = open(f, encoding="utf-8").read()
    if "\u2014" in t or "\u2013" in t: bad = 1; print("FEHLER langer Strich in", f)
    for m in re.findall(r"[\w.+-]+@[\w-]+\.[\w.]+", t):
        if not m.endswith("example.org"): bad = 1; print("FEHLER Mailadresse in", f)
    for n in names:
        if re.search(r"\b%s\b" % n, t): bad = 1; print("FEHLER Name einer Nutzerin oder eines Nutzers in", f)
    if "service_role" in t: bad = 1; print("FEHLER Schlüsselwort service_role in", f)
if not names: bad = 1; print("FEHLER die Namen für die Prüfung stehen nicht mehr in CLAUDE.md")
if "seed.js\"" in open("index.html", encoding="utf-8").read().replace("demo/seed-demo.js", ""): bad = 1; print("FEHLER index.html lädt die echten Beispieldaten")
print("Texte: " + ("schlecht" if bad else "gut")); sys.exit(bad)
P

part "Kontakte";         python3 scripts/test-privacy.py || bad=1
part "Keepalive";        bash scripts/test-keepalive.sh || bad=1
part "Datenschicht";     node scripts/test-data.js || bad=1; node scripts/test-saves.js || bad=1
part "Start ohne Netz";  node scripts/test-sw.js || bad=1
part "SQL";              bash scripts/test-sql.sh | tee "$T/sql" || bad=1; grep -q "NICHT GEPRÜFT" "$T/sql" && offen="$offen SQL"
fi

part "Klicks im Browser"
KW="${KW:-/Users/maerek/Developer/kaio-workbench/bin/kw}"
CR=$(ls -d "$HOME"/Library/Caches/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell 2>/dev/null | sort -V | tail -1)
wahl="${WINDROSE_BROWSER:-}"; [ -n "$wahl" ] || { [ -x "$KW" ] && [ -w "$(dirname "$KW")/../state/shots" ] && wahl=webkit || wahl=chromium; }
if [ "${WINDROSE_OHNE_BROWSER:-}" = 1 ]; then echo "Klicks: NICHT GEPRÜFT (abgeschaltet)"; offen="$offen Klicks"
elif [ "$wahl" = chromium ] && [ ! -x "$CR" ]; then fail "kein Browser: kw shot geht hier nicht und in ~/Library/Caches/ms-playwright liegt kein chromium_headless_shell. Klicks nicht geprüft"
else
  echo "Browser: $wahl"
  port=$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1])')
  : > "$T/log"; python3 scripts/pictures-server.py "$port" "$T" "$T/log" & server=$!
  for i in 1 2 3 4 5 6 7 8 9 10; do curl -s -o /dev/null "http://127.0.0.1:$port/app/" && break; sleep 0.3; done
  chromium() { # ein eigener Browser je Lauf, bis das Ergebnis da ist, höchstens 60 Sekunden, bis zu zwei Versuche
    local i j b; for i in 1 2; do
      "$CR" --single-process --in-process-gpu --use-mock-keychain --no-first-run --user-data-dir="$T/c-$1-$i" --remote-debugging-port=0 --window-size=1440,900 "http://127.0.0.1:$port$2&run=$1" >"$T/c-$1.log" 2>&1 & b=$!
      for j in $(seq 240); do sleep 0.25; [ "$(curl -s "http://127.0.0.1:$port/done?run=$1")" = ja ] && break; kill -0 $b 2>/dev/null || break; done
      kill $b 2>/dev/null; wait $b 2>/dev/null; [ "$(curl -s "http://127.0.0.1:$port/done?run=$1")" = ja ] && return
    done; echo "$1: der Browser gab kein Ergebnis. $(grep -m1 FATAL "$T/c-$1.log")" >> "$T/none"; }
  one() { # Name, Seite: bis zu zwei Versuche, das Bild selbst zählt nicht, nur das Ergebnis im Protokoll
    [ "$wahl" = chromium ] && { chromium "$@"; return; }
    local p i; for i in 1 2; do p=$("$KW" shot "http://127.0.0.1:$port$2&hold=30000&run=$1" --name "full-test-$1" --wait 45 2>&1 | tail -1); [ -f "$p" ] && { mv "$p" "$T/" ; return; }; done; echo "$1: $p" >> "$T/none"; }
  # Name, Breite (- ist der Computer), Seite. Immer zwei zugleich; die Zeitmessungen («viele») laufen für sich, damit nichts sie bremst.
  soll=0; pids=
  lauf() {
    [ -z "${WINDROSE_NUR:-}" ] || case " $WINDROSE_NUR " in *" $1 "*) ;; *) return ;; esac
    local u="/app/?$3"; [ "$2" = - ] || u="/phones?w=$2&u=/app/?$(echo "$3&hold=30000&run=$1" | sed 's/&/%26/g')"
    one "$1" "$u" & pids="$pids $!"; soll=$((soll + 1)); [ $((soll % 2)) = 0 ] && { wait $pids; pids=; }; return 0; }
  lauf ui-hell - "test=ui&theme=light";                lauf ui-dunkel - "test=ui&theme=dark"
  lauf handy-hell 390 "test=ui&theme=light";           lauf handy-dunkel 390 "test=ui&theme=dark"
  lauf ui-bewegt - "test=ui&theme=light&move=1";       lauf handy-bewegt 390 "test=ui&theme=dark&move=1"
  lauf tablet-bewegt 820 "test=ui&theme=light&move=1"; lauf tablet 820 "test=ui&theme=dark"
  lauf db-new - "test=db&db=new&link=1";               lauf db-old - "test=db&db=old"
  lauf db-out - "test=db&db=out&link=1";               lauf db-off - "test=db&db=off"
  lauf zu-zweit - "test=saves&db=new";                 lauf handy-zu-zweit 390 "test=saves&db=new&move=1"
  [ -z "$pids" ] || wait $pids; pids=
  lauf viele - "test=many&many=600";                   lauf handy-viele 390 "test=many&many=600"
  [ -z "$pids" ] || wait $pids
  grep -E "^(TEST|ERROR)" "$T/log"; [ -f "$T/none" ] && cat "$T/none"
  n=$(grep -c "^TEST" "$T/log"); [ "$n" -ge "$soll" ] || fail "nur $n von $soll Browserprüfungen haben geantwortet ($wahl; bei webkit muss ein Workbench-Fenster offen sein)"
  grep -E "^TEST" "$T/log" | grep -vq ", 0 bad" && fail "Klickprüfung"; grep -q "^ERROR" "$T/log" && fail "Fehler in der Konsole"
fi
[ $bad = 0 ] && [ -n "${WINDROSE_NUR:-}" ] && { echo "TEIL GUT, nur geprüft: $WINDROSE_NUR"; exit 0; }
[ $bad = 0 ] && echo "ALLES GUT${offen:+, aber nicht geprüft:$offen}" || echo "ROT"; exit $bad
