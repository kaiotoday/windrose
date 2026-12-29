/* ============================================================================
   Windrose: Start ohne Netz
   Immer zuerst das Netz, damit neue Fassungen sofort da sind. Nur wenn es nicht antwortet, kommt die
   gemerkte Datei. Gemerkt wird nur die App selbst: Einträge, Anmeldung und Anhänge laufen über den
   Server der Datenbank und werden hier nicht angefasst (den letzten Stand merkt sich data.js).
   ========================================================================== */
"use strict";
var CACHE = "windrose-app-1", WAIT = 8000;
var SHELL = ["./", "config.js", "demo/seed-demo.js", "vendor/supabase-2.110.8.min.js", "data.js", "europa.js", "map.js", "app.js", "styles.css", "fonts/inter-tight-latin.woff2", "manifest.json", "icon.svg", "icon-180.png"];

self.addEventListener("install", function (ev) {
  ev.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL.map(function (u) { return new Request(u, { cache: "reload" }); })); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (ev) {
  ev.waitUntil(caches.keys().then(function (l) { return Promise.all(l.filter(function (k) { return /^windrose-app-/.test(k) && k !== CACHE; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
// Adresse ohne Fragezeichen-Teil: ein Anmelde-Link darf nie im Speicher landen.
function plain(url) { var u = new URL(url); return u.origin + u.pathname.replace(/index\.html$/, ""); }
self.addEventListener("fetch", function (ev) {
  var r = ev.request; if (r.method !== "GET" || new URL(r.url).origin !== self.location.origin) return;
  ev.respondWith((async function () {
    var c = await caches.open(CACHE), key = plain(r.url), timer, stop = new AbortController();
    try {
      timer = setTimeout(function () { stop.abort(); }, WAIT);
      var a = await fetch(r.mode === "navigate" ? r.url : r, { cache: "no-cache", signal: stop.signal, credentials: "same-origin" });
      if (a.ok && a.type === "basic" && !a.redirected) ev.waitUntil(c.put(key, a.clone()));
      if (a.status < 500) return a; throw new Error("Antwort " + a.status);
    } catch (e) {
      var old = await c.match(key) || (r.mode === "navigate" ? await c.match(plain(self.registration.scope)) : null); if (old) return old; throw e;
    } finally { clearTimeout(timer); }
  })());
});
