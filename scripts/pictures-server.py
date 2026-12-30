#!/usr/bin/env python3
"""Kleiner Server für Bilder und Prüfungen: nur dieser Computer, nur erfundene Einträge.
Aufruf: pictures-server.py <port> <Entwurfsordner> <Protokolldatei>
  /app/?do=list,entry      die App im Demo-Modus, danach die genannten Schritte (siehe DRIVER)
  /app/?theme=dark         hell oder dunkel erzwingen
  /app/?test=ui            Klickprüfung, das Ergebnis steht im Protokoll (scripts/ui-test.js)
  /app/?db=new|old|out|off dieselbe App gegen eine Attrappe der Datenbank: mit neuen Feldern, ohne, abgemeldet, ohne Netz
  /app/?db=new&do=demo-01,notes   zwei Fassungen einer Notiz; do=demo-01,fields dasselbe im Formular; do=demo-01,gone   Eintrag gelöscht, Notiz noch offen
  /app/?move=1             mit Bewegung; sonst meldet der Browser "weniger Bewegung" und alles steht still
  /app/?move=1&at=120      nach dem letzten Schritt jede Bewegung bei 120 ms anhalten (Bild aus der Mitte)
  /app/?many=600           so viele erfundene Einträge statt der 30 aus der Demo (scripts/many-test.js misst, wie flink es bleibt)
  /drafts/a.html           ein Entwurf
  /phones?u=..&u=..        bis zu drei Seiten nebeneinander, je 390 x 844; mit w=820 so breit wie ein Tablet
config.js wird immer ersetzt: nie eine Anmeldung, nie echte Einträge."""
import html, mimetypes, sys, time, urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

port, drafts, log = int(sys.argv[1]), Path(sys.argv[2]).resolve(), Path(sys.argv[3])
root = Path(__file__).resolve().parent.parent
# Ein unsichtbares WebKit-Fenster zeichnet keine Animationsbilder: für Bilder laufen sie über einen Zeitgeber.
STILL = "<style>*,*::before,*::after{transition:none!important;animation:none!important}</style>"
REPORT = """<script>
window.requestAnimationFrame=function(f){return setTimeout(function(){f(performance.now())},16)};window.cancelAnimationFrame=clearTimeout;
(function(){function s(k,m){try{navigator.sendBeacon("/log",k+" "+location.pathname+location.search+" "+m)}catch(e){}}
addEventListener("error",function(e){if(e.message)s("ERROR",e.message+" "+(e.filename||"")+":"+e.lineno)});
addEventListener("unhandledrejection",function(e){s("ERROR","promise "+e.reason)});
var c=console.error;console.error=function(){s("ERROR",[].join.call(arguments," "));c.apply(console,arguments)};window.__report=s})();
</script>"""
HOLD = '<img src="/slow?ms=%d&run=%s" alt="" style="position:absolute;width:1px;height:1px;opacity:0">'
# Vor allen anderen Skripten: leerer Speicher, gewähltes Farbschema, keine Ortssuche nach aussen, Attrappe der Datenbank
BEFORE = """<script>(function(){var q=new URLSearchParams(location.search),t=q.get("theme"),db=q.get("db");localStorage.clear();
var mm=window.matchMedia.bind(window),mv=q.get("move")==="1",an=Element.prototype.animate;window.matchMedia=function(s){return t&&/prefers-color-scheme/.test(s)?{matches:t==="dark",addEventListener:function(){}}:/prefers-reduced-motion/.test(s)?{matches:!mv,addEventListener:function(){}}:mm(s)};
window.wrMoves=[];Element.prototype.animate=function(k,o){wrMoves.push({n:this.className&&this.className.baseVal!==undefined?this.className.baseVal:this.className||this.id,ms:o.duration,wait:o.delay||0,loop:o.iterations||1,keys:Object.keys(Object.assign({},k[0],k[1]))});return an.call(this,k,o)};
var f=window.fetch.bind(window),P=[{display_name:"Paris, Frankreich",lat:"48.8566",lon:"2.3522",address:{city:"Paris",country:"Frankreich"}},{display_name:"Paris, Texas",lat:"33.66",lon:"-95.55",address:{city:"Paris",country:"USA"}}];window.wrAsked=[];
window.fetch=function(u,o){if(typeof u!=="string")return f(u,o);if(u.indexOf("nominatim")>=0){wrAsked.push(u);return Promise.resolve({ok:true,json:function(){return Promise.resolve(u.indexOf("/reverse")>=0?{address:{town:"Zürich",country:"Schweiz"}}:/q=Nirgendwo/.test(u)?[]:P)}})}
if(u.indexOf("nirgends.example.org")>=0)return window.wrServer.down?Promise.reject(new TypeError("Failed to fetch")):Promise.resolve({status:200});return f(u,o)};
if(db){window.wrDb=db;if(q.get("link"))location.hash=db==="out"?"error=access_denied&error_code=otp_expired&error_description=x":"access_token=nur-attrappe&refresh_token=x";if(db!=="out")localStorage.setItem("sb-nirgends-auth-token",JSON.stringify({user:{id:"u1",email:"wer@example.org"}}))}})();</script>"""
FAKE = """;(function(){var neu=["organiser","contact_name","contact_role","contact_email","contact_phone","contact_lang","contact_note","last_contact","website","answer_by","pay_by","setup_at","cost_items","currency"],alt=window.wrDb==="old";
var rows=window.STANDORT_SEED.map(function(e,i){var r=Object.assign({},e,{updated_at:"t"+i});if(alt)neu.forEach(function(k){delete r[k]});if(i<3){r.contact="Mira Seefeld, stand@example.org, +49 30 0000 0101";r.cost="180 Euro Standgebühr"}if(alt&&r.status==="warteliste")r.status="wartet";return r});
var s=window.wrServer=window.wrFake({rows:rows,fields:!alt,waitlist:!alt,stamp:100,down:window.wrDb==="off",session:window.wrDb==="out"?null:{user:{email:"wer@example.org"}}});
if(window.wrDb==="off"||window.wrDb==="new")localStorage.setItem("windrose-last",JSON.stringify({at:new Date(Date.now()-9e6).toISOString(),fields:true,mail:"wer@example.org",entries:rows}));
s.client.auth.signInWithOtp=function(o){s.mail=o;return Promise.resolve({})};window.supabase={createClient:function(){s.sawHash=/access_token/.test(location.hash);return s.client}}})();"""
# Viele Einträge: verteilt über Europa, Häufung in den Städten, Fristen über zwei Jahre, manches fehlt
MANY = """;(function(n){var L=window.STANDORT_SEED,base=L.slice(),r=7;function z(){r=(r*16807)%2147483647;return r/2147483647}function d(k){var x=new Date();x.setHours(12,0,0,0);x.setDate(x.getDate()+k);return x.toISOString().slice(0,10)}
for(var i=base.length;i<n;i++){var b=base[i%base.length],dl=Math.floor(z()*700)-120,st=["offen","offen","offen","offen","beworben","wartet","zugesagt","abgesagt"][Math.floor(z()*8)],far=z()<0.6;
L.push(Object.assign({},b,{id:"viel-"+i,slug:"viel-"+i,name:b.name+" "+(i+1),lat:+(far?38+z()*20:b.lat+z()*0.3).toFixed(4),lng:+(far?-6+z()*26:b.lng+z()*0.3).toFixed(4),deadline:z()<0.35?null:d(dl),event_start:z()<0.2?null:d(dl+60),event_end:null,status:st,is_suggestion:z()<0.3,archived:z()<0.05,visit_start:null,visit_end:null}))}})(ANZAHL);"""
DRIVER = """<script>
(function(){var steps=(new URLSearchParams(location.search).get("do")||"").split(",").filter(Boolean);
function c(q){var n=[].find.call(document.querySelectorAll(q),function(x){return x.offsetWidth});if(n)n.click();else window.__report("ERROR","missing "+q)}
var other=function(id,p){var r=wrServer.rows.find(function(x){return x.id===id});Object.assign(r,p,{updated_at:"t"+ ++wrServer.stamp})},act={
/* zu zweit, nur mit db=new: beide ändern dieselbe Notiz, beide dieselben Felder im Formular */
notes:function(){document.querySelector("#note").value="Stand am Eingang wäre besser, letztes Jahr war es hinten sehr ruhig.";other("demo-01",{note:"Frau vom Büro hat angerufen: Tische bringen sie mit."});SO.store.refetch();setTimeout(function(){document.querySelector(".clash").scrollIntoView({block:"center"})},200)},
gone:function(){document.querySelector("#note").value="Stand am Eingang wäre besser, letztes Jahr war es hinten sehr ruhig. Für nächstes Mal: zwei Tische und eigene Lampen mitnehmen.";wrServer.rows=wrServer.rows.filter(function(r){return r.id!=="demo-01"});SO.store.refetch()},
fields:function(){c('#detail [data-a="edit"]');document.querySelector("#f-city").value="Altstadt";document.querySelector("#f-deadline").value="2027-02-15";other("demo-01",{city:"Neustadt",deadline:"2027-02-20"});c("#form .btn.main")},
filter:function(){c(".fbtn")},"new":function(){c("[data-new]")},row:function(){c("#list .row:nth-of-type(6)")},applied:function(){c('#detail [data-st="beworben"]')},yes:function(){c('#detail [data-st="zugesagt"]')},group:function(){c(".pin.many")},near:function(){c("[data-near]")},zoom:function(){c('[data-z="1.7"]')},out:function(){c('[data-z="0.59"]')},next:function(){c('[data-m="1"]')},menu:function(){c("[data-acct]")},all:function(){c("#start [data-more]")},contact:function(){document.querySelector("#detail .who").scrollIntoView()},down:function(){document.querySelector("#form details").open=true;document.querySelector("#form .pform")&&document.querySelector("#form .pform").scrollIntoView()}};
["start","map","list","cal"].forEach(function(v){act[v]=function(){c('[data-go="'+v+'"]:not(.brand)')}});
var i=0;function next(){if(i<steps.length){var s=steps[i++];if(/^demo-/.test(s))SO.app.detail(s);else act[s]();if(i===steps.length&&at)setTimeout(freeze,/applied|yes/.test(s)?60:0);setTimeout(next,350)}}
var at=+new URLSearchParams(location.search).get("at");function freeze(){document.getAnimations().forEach(function(a){a.pause();a.currentTime=at})}setTimeout(next,500);
if(steps.indexOf("zoom")>=0)[3,6,9,14].forEach(function(t){setTimeout(function(){window.__report("MAP",t+"s "+JSON.stringify(SO.app.map().state()))},t*1000)})})();
</script>"""

DONE = set()  # Prüfungen (?run=name), deren Ergebnis da ist: die Seite muss nicht länger warten

class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def out(self, body, kind="text/html; charset=utf-8", code=200):
        body = body.encode() if isinstance(body, str) else body
        self.send_response(code); self.send_header("Content-Type", kind); self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body)
    def do_POST(self):
        text = self.rfile.read(int(self.headers.get("Content-Length") or 0)).decode("utf-8", "replace")
        DONE.update(urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query).get("run", []))
        with log.open("a") as f: f.write(text + "\n")
        self.out("ok", "text/plain")
    def do_GET(self):
        u = urllib.parse.urlsplit(self.path); q = urllib.parse.parse_qs(u.query); ref = self.headers.get("Referer") or ""
        if u.path == "/done":  # ist das Ergebnis dieser Prüfung da?
            return self.out("ja" if q.get("run", [""])[0] in DONE else "nein", "text/plain")
        if u.path == "/slow":
            end, run = time.time() + min(int(q.get("ms", ["0"])[0]), 30000) / 1000, q.get("run", [""])[0]
            while time.time() < end and run not in DONE:
                time.sleep(min(0.2, max(0.01, end - time.time())))
            return self.out(b"GIF89a\x01\x00\x01\x00\x80\x00\x00\x00\x00\x00\x00\x00\x00!\xf9\x04\x01\x00\x00\x00\x00,\x00\x00\x00\x00\x01\x00\x01\x00\x00\x02\x02D\x01\x00;", "image/gif")
        if u.path == "/phones":
            frames = "".join('<iframe src="%s"></iframe>' % html.escape(x, True) for x in q.get("u", [])[:3])
            return self.out('<!doctype html><meta charset="utf-8"><style>body{margin:0;height:900px;background:#d9dcde;display:flex;gap:45px;align-items:center;justify-content:center}iframe{width:%dpx;height:844px;border:0;border-radius:28px;background:#fff}</style>' % int(q.get("w", ["390"])[0]) + frames)
        if u.path.startswith("/app/"):
            name = u.path[5:] or "index.html"
            if name == "config.js":
                url, key = ("https://nirgends.example.org", "nur-attrappe") if "db=" in ref else ("", "")
                return self.out('window.STANDORT_CONFIG={supabaseUrl:"%s",supabaseAnonKey:"%s",shouldCreateUser:false};' % (url, key), "text/javascript")
            if name.startswith("vendor/supabase") and "db=" in ref:
                return self.out((root / "scripts/fake-server.js").read_text() + FAKE, "text/javascript")
            base, f = root, root / name
        elif u.path.startswith("/drafts/"):
            base, f = drafts, drafts / u.path[8:]
        else:
            return self.out("not here", "text/plain", 404)
        f = f.resolve()
        if base not in f.parents or not f.is_file():
            return self.out("not here", "text/plain", 404)
        kind = mimetypes.guess_type(f.name)[0] or "text/plain"
        if f.name == "map.js" and "nomap=1" in ref:  # Kartenquelle antwortet nicht
            return self.out(f.read_text().replace("https://tiles.openfreemap.org", "http://127.0.0.1:9"), kind)
        if f.name == "seed-demo.js" and "many=" in ref:
            return self.out(f.read_text() + MANY.replace("ANZAHL", str(int(urllib.parse.parse_qs(urllib.parse.urlsplit(ref).query)["many"][0]))), kind)
        if f.name == "styles.css" and "theme=" in ref:
            return self.out(f.read_text().replace("@media(prefers-color-scheme:dark)", "@media " + ("all" if "theme=dark" in ref else "not all")), kind)
        if f.suffix != ".html":
            return self.out(f.read_bytes(), kind)
        t, run = f.read_text(), urllib.parse.quote(q.get("run", [""])[0])
        if base is root:
            test = q.get("test", [""])[0]
            t = t.replace("<head>", "<head>" + BEFORE, 1).replace("</body>", (('<script src="scripts/%s-test.js"></script>' % test) if test in ("ui", "db", "saves", "many") else DRIVER) + HOLD % (int(q.get("hold", ["2500"])[0]), run) + "</body>")
        else:
            t = t.replace("</body>", HOLD % (int(q.get("hold", ["900"])[0]), run) + "</body>")
        self.out(t.replace("<head>", "<head>" + ("" if q.get("move") == ["1"] else STILL) + REPORT, 1))

class S(ThreadingHTTPServer):
    request_queue_size = 128  # sonst gehen bei zwei Browsern zugleich einzelne Dateien verloren
    def handle_error(self, *a): pass  # ein Browser, der mitten im Laden endet, ist kein Fehler
S(("127.0.0.1", port), H).serve_forever()
