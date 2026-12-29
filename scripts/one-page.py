#!/usr/bin/env python3
"""Baut die App im Demo-Modus als eine einzige Datei zum Anklicken (erfundene Einträge, keine Anmeldung).
Aufruf: one-page.py <Zieldatei.html>. Die Strassenkarte fehlt darin, die Umrisse sind da."""
import base64, re, sys
from pathlib import Path
root = Path(__file__).resolve().parent.parent
read = lambda n: (root / n).read_text(encoding="utf-8")
font = base64.b64encode((root / "fonts/inter-tight-latin.woff2").read_bytes()).decode()
css = read("styles.css").replace("url(fonts/inter-tight-latin.woff2)", "url(data:font/woff2;base64," + font + ")")
# Manche Vorschau sperrt den Speicher des Browsers: dann merkt sich die Seite alles nur, bis sie zugeht.
MEMORY = 'try{localStorage.length}catch(e){(function(m){Object.defineProperty(window,"localStorage",{value:{getItem:function(k){return k in m?m[k]:null},setItem:function(k,v){m[k]=String(v)},removeItem:function(k){delete m[k]}}})})({})}'
def script(m):
    n = m.group(1)
    if n.startswith("vendor/"): return ""
    t = MEMORY + 'window.STANDORT_CONFIG={supabaseUrl:"",supabaseAnonKey:""};' if n == "config.js" else read(n)
    return "<script>" + t.replace("</script", "<\\/script") + "</script>"
page = re.sub(r'\s*<link rel="(?:manifest|icon|apple-touch-icon|preload)"[^>]*>', "", read("index.html"))
page = page.replace('<link rel="stylesheet" href="styles.css">', "<style>" + css + "</style>")
page = re.sub(r'<script src="([^"]+)"></script>', script, page)
assert "src=\"" not in re.sub(r"<script>.*?</script>", "", page, flags=re.S)
Path(sys.argv[1]).write_text(page, encoding="utf-8")
print(sys.argv[1], len(page) // 1024, "KB")
