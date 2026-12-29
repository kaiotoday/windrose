#!/usr/bin/env python3
"""Kleiner Server für Bilder und Prüfungen im Demo-Modus.
Aufruf: pictures-server.py <port> <Entwurfsordner> <Protokolldatei>
  /app/?do=list      die heutige App, erfundene Daten, danach die genannten Schritte
  /drafts/a.html     ein Entwurf
  /phones?u=..&u=..  bis zu drei Seiten nebeneinander, je 390 x 844
config.js und seed.js werden ersetzt: nie eine Anmeldung, nie echte Einträge."""
import html, mimetypes, sys, time, urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

port, drafts, log = int(sys.argv[1]), Path(sys.argv[2]).resolve(), Path(sys.argv[3])
root = Path(__file__).resolve().parent.parent
# Ein unsichtbares WebKit-Fenster zeichnet keine Animationsbilder: für Bilder laufen sie über einen Zeitgeber.
REPORT = """<style>*,*::before,*::after{transition:none!important;animation:none!important}</style><script>
window.requestAnimationFrame=function(f){return setTimeout(function(){f(performance.now())},16)};window.cancelAnimationFrame=clearTimeout;
(function(){function s(k,m){try{navigator.sendBeacon("/log",k+" "+location.pathname+location.search+" "+m)}catch(e){}}
addEventListener("error",function(e){if(e.message)s("ERROR",e.message+" "+(e.filename||"")+":"+e.lineno)});
addEventListener("unhandledrejection",function(e){s("ERROR","promise "+e.reason)});
var c=console.error;console.error=function(){s("ERROR",[].join.call(arguments," "));c.apply(console,arguments)};window.__report=s})();
</script>"""
HOLD = '<img src="/slow?ms=%d&run=%s" alt="" style="position:absolute;width:1px;height:1px;opacity:0">'
DRIVER = """<script>
(function(){var steps=(new URLSearchParams(location.search).get("do")||"").split(",").filter(Boolean),phone=innerWidth<880;
function c(q){var n=document.querySelector(q);if(n)n.click();else window.__report("ERROR","missing "+q)}
var act={map:function(){c(phone?'.tab[data-tab="map"]':'[data-view-target="map"]')},list:function(){c(phone?'.tab[data-tab="list"]':'[data-view-target="list"]')},
calendar:function(){c(phone?'.tab[data-tab="calendar"]':'[data-view-target="calendar"]')},filter:function(){c("#filterMenu > summary")},
entry:function(){c("#rows .row")},"new":function(){c(phone?'.tab[data-tab="add"]':"#btnAddDesktop")}};
var i=0;function next(){if(i<steps.length){act[steps[i++]]();setTimeout(next,350)}}setTimeout(next,700);
var n=0,t=setInterval(function(){var m=window.SO&&SO.map.getMap&&SO.map.getMap(),g=null;if(m)m.eachLayer(function(l){if(l.getMaplibreMap)g=l.getMaplibreMap()});
if(g&&!g.__seen){g.__seen=1;g.on("error",function(e){window.__report("MAPERR",e.error&&e.error.message)})}
if(++n%5===0)window.__report("MAP",n*200+"ms "+(g?"loaded="+g.loaded()+" tiles="+g.areTilesLoaded()+" zoom="+g.getZoom().toFixed(1):"no layer")+" note="+(document.getElementById("mapNoBackground")||{}).hidden);if(n>=40)clearInterval(t)},200)})();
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
        u = urllib.parse.urlsplit(self.path); q = urllib.parse.parse_qs(u.query)
        if u.path == "/slow":
            end, run = time.time() + min(int(q.get("ms", ["0"])[0]), 30000) / 1000, q.get("run", [""])[0]
            while time.time() < end and run not in DONE:
                time.sleep(min(0.2, max(0.01, end - time.time())))
            return self.out(b"GIF89a\x01\x00\x01\x00\x80\x00\x00\x00\x00\x00\x00\x00\x00!\xf9\x04\x01\x00\x00\x00\x00,\x00\x00\x00\x00\x01\x00\x01\x00\x00\x02\x02D\x01\x00;", "image/gif")
        if u.path == "/phones":
            frames = "".join('<iframe src="%s"></iframe>' % html.escape(x, True) for x in q.get("u", [])[:3])
            return self.out('<!doctype html><meta charset="utf-8"><style>body{margin:0;height:900px;background:#d9dcde;display:flex;gap:45px;align-items:center;justify-content:center}iframe{width:390px;height:844px;border:0;border-radius:28px;background:#fff}</style>' + frames)
        if u.path.startswith("/app/"):
            name = u.path[5:] or "index.html"
            if name == "config.js":
                return self.out('window.STANDORT_CONFIG={supabaseUrl:"",supabaseAnonKey:"",shouldCreateUser:false};', "text/javascript")
            base, f = root, root / ("demo/seed-demo.js" if name == "seed.js" else name)
        elif u.path.startswith("/drafts/"):
            base, f = drafts, drafts / u.path[8:]
        else:
            return self.out("not here", "text/plain", 404)
        f = f.resolve()
        if base not in f.parents or not f.is_file():
            return self.out("not here", "text/plain", 404)
        kind = mimetypes.guess_type(f.name)[0] or "text/plain"
        if f.name == "map.js" and "nomap=1" in (self.headers.get("Referer") or ""):  # Kartenquelle antwortet nicht
            return self.out(f.read_text().replace("https://tiles.openfreemap.org", "http://127.0.0.1:9"), kind)
        if f.suffix != ".html":
            return self.out(f.read_bytes(), kind)
        t, run = f.read_text(), urllib.parse.quote(q.get("run", [""])[0])
        if base is root:  # keine echten Namen in Bildern
            t = t.replace("Studio Arno · ", "").replace(" · Studio Arno", "").replace("Studio Arno", "Demo").replace("studioarno", "example")
            t = t.replace("</body>", DRIVER + HOLD % (int(q.get("hold", ["3000"])[0]), run) + "</body>")
        else:
            t = t.replace("</body>", HOLD % (int(q.get("hold", ["900"])[0]), run) + "</body>")
        self.out(t.replace("<head>", "<head>" + REPORT, 1))

ThreadingHTTPServer(("127.0.0.1", port), H).serve_forever()
