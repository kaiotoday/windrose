/* Bleibt die App mit 600 Einträgen flink und lesbar? Misst, wie lange der Browser je Handgriff rechnet.
   Läuft über scripts/pictures-server.py: /app/?test=many&many=600 */
setTimeout(async function () {
  var out = [], bad = 0, W = SO.app, phone = innerWidth < 900, q = new URLSearchParams(location.search), $ = function (s) { return document.querySelector(s); }, all = function (s) { return [].slice.call(document.querySelectorAll(s)); };
  function ok(n, v) { if (!v) { bad++; out.push("FAIL " + n); } else out.push("ok " + n); }
  function wait(ms) { return new Promise(function (r) { var t = performance.now() + ms, c = new MessageChannel(); c.port1.onmessage = function () { if (performance.now() >= t) r(); else c.port2.postMessage(0); }; c.port2.postMessage(0); }); }
  var times = [];
  /* Mittlerer von fünf Läufen, samt dem Ausrechnen der Anordnung. */
  function time(name, max, f) { var l = []; for (var i = 0; i < 5; i++) { var t = performance.now(); f(i); document.body.offsetHeight; l.push(performance.now() - t); } l.sort(function (a, b) { return a - b; }); times.push(name + " " + l[2].toFixed(1)); ok(name + " in " + max + " ms (" + l[2].toFixed(1) + ")", l[2] <= max); }
  function go(v) { all('[data-go="' + v + '"]').find(function (n) { return n.offsetWidth && !n.classList.contains("brand"); }).click(); }
  try {
    ok("entries " + W.data().length, W.data().length === +q.get("many"));
    time("Fristen", 100, function () { go("start"); }); time("Liste", 100, function () { go("list"); });
    time("Suche", 100, function (i) { var n = $('[type="search"]'); n.value = "markt".slice(0, i + 1); n.dispatchEvent(new Event("input", { bubbles: true })); }); $('[type="search"]').value = ""; $('[type="search"]').dispatchEvent(new Event("input", { bubbles: true }));
    time("Kalender", 100, function () { go("cal"); }); time("Karte", 100, function () { go("map"); }); await wait(700);
    var box = $(".mapbox"); function key(k) { box.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true })); }
    time("Karte schieben", 16, function (i) { key(i % 2 ? "ArrowLeft" : "ArrowRight"); }); time("Karte zoomen", 30, function (i) { key(i < 3 ? "+" : "-"); }); key("-"); key("-"); key("-"); key("-");
    var pins = all(".pin"), r = pins.map(function (n) { var b = n.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; }), hit = 0; r.forEach(function (a, i) { r.forEach(function (b, j) { if (j > i && a[0] < b[2] - 1 && b[0] < a[2] - 1 && a[1] < b[3] - 1 && b[1] < a[3] - 1) hit++; }); });
    ok("map: marks do not cover each other, " + pins.length + " marks, " + hit + " touch", pins.length > 3 && hit <= pins.length * 0.05);
    var e = W.data().find(function (x) { return W.level(x) && !x.archived && !x.is_suggestion; }); time("Eintrag", 100, function () { W.detail(e.id); }); W.close();
    ok("no sideways scroll", document.documentElement.scrollWidth <= innerWidth);
  } catch (x) { bad++; out.push("FAIL stopped: " + x.message + " " + (x.stack || "").slice(0, 200)); }
  navigator.sendBeacon("/log?run=" + encodeURIComponent(q.get("run") || "x"), "TEST many=" + q.get("many") + " " + innerWidth + ": " + out.filter(function (x) { return x[0] === "o"; }).length + " ok, " + bad + " bad " + out.filter(function (x) { return x[0] === "F"; }).join(" | ") + " [ms: " + times.join(", ") + "]");
}, 600);
