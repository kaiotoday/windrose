#!/bin/bash
# Führt das Skript aus .github/workflows/keepalive.yml gegen eine Attrappe aus: Datum, Fehler, erst Fehler dann Datum, nichts da.
set -uo pipefail
cd "$(dirname "$0")/.."; T=$(mktemp -d "${TMPDIR:-/tmp}/wr-wach.XXXXXX"); bad=0
python3 - "$T/job.sh" <<'P'
import sys, textwrap
t = open(".github/workflows/keepalive.yml", encoding="utf-8").read()
assert t.count("run: |\n") == 1; open(sys.argv[1], "w").write(textwrap.dedent(t.split("run: |\n")[1]))
P
cat > "$T/server.py" <<'P'
import http.server, sys
n = {"spaet": 0}
class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self): self.do_POST()
    def do_POST(self):
        self.rfile.read(int(self.headers.get("Content-Length") or 0)); k = self.path.split("/")[1]; right = self.command == "POST" and self.path.endswith("/rest/v1/rpc/wach") and self.headers.get("apikey") == "attrappe"
        if k == "spaet": n[k] += 1
        good = right and (k == "gut" or k == "spaet" and n[k] > 1); body = b'"2026-12-29"' if good else b"[]" if k == "leer" else b'{"message":"nein"}'
        self.send_response(200 if good or k == "leer" else 503); self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body)
s = http.server.HTTPServer(("127.0.0.1", 0), H); open(sys.argv[1], "w").write(str(s.server_port)); s.serve_forever()
P
python3 "$T/server.py" "$T/port" & server=$!; trap 'kill $server 2>/dev/null' EXIT
for i in 1 2 3 4 5 6 7 8 9 10; do [ -s "$T/port" ] && break; sleep 0.2; done; U="http://127.0.0.1:$(cat "$T/port")"
try() { # Name, Adresse, Schlüssel, erwartetes Ende; wie bei GitHub mit bash -e
  SUPABASE_URL="$2" SUPABASE_ANON_KEY="$3" PAUSE=0 bash -eo pipefail "$T/job.sh" > "$T/out" 2>&1; local r=$?; [ $r = "$4" ] || { bad=1; echo "FEHLER Keepalive $1: Ende $r statt $4"; cat "$T/out"; }; }
try "Datum" "$U/gut" attrappe 0; try "Schrägstrich am Ende" "$U/gut/" attrappe 0; try "zweiter Versuch" "$U/spaet" attrappe 0; try "Fehler" "$U/weg" attrappe 1; try "leere Antwort" "$U/leer" attrappe 1; try "Server weg" "http://127.0.0.1:9" attrappe 1; try "ohne Angaben" "" "" 1
[ $bad = 0 ] && echo "Keepalive: 7 gut"; exit $bad
