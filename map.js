/* ============================================================================
   Windrose: Karte
   Weit weg: eigene Umrisse aus europa.js, sofort da, auch ohne Netz.
   Nah dran: Strassen von OpenFreeMap (frei, ohne Schlüssel und Konto, https://openfreemap.org/tos/),
   gezeichnet von MapLibre. Beides lädt erst, wenn jemand näher heranzoomt.
   Was sich berühren würde, wird ein Feld mit der Anzahl, das eine Liste öffnet.
   ========================================================================== */
window.SO = window.SO || {};
(function (SO) {
  "use strict";
  var M = window.WR_MAP;
  var STREETS_FROM = 9, STREETS_LOAD = 6.5, FAR_MAX = 60, NEAR_MAX = 5000; // Pixel je Karteneinheit; 9 ist etwa eine Region, 5000 ein Quartier
  var STYLE_URL = "https://tiles.openfreemap.org/styles/positron", WAIT = 12000;

  // ---------- Mercator ----------
  function my(l) { return Math.log(Math.tan(Math.PI / 4 + l * Math.PI / 360)) * 180 / Math.PI; }
  function X(lng) { return (lng - M.w0) * M.k; }
  function Y(lat) { return (my(M.n0) - my(lat)) * M.k; }
  function unX(x) { return x / M.k + M.w0; }
  function unY(y) { return (Math.atan(Math.exp((my(M.n0) - y / M.k) * Math.PI / 180)) - Math.PI / 4) * 360 / Math.PI; }

  function hasPos(e) {
    if (!e || e.lat === null || e.lat === undefined || e.lat === "" || e.lng === null || e.lng === undefined || e.lng === "") return false;
    return isFinite(e.lat) && isFinite(e.lng) && Math.abs(e.lat) <= 85 && Math.abs(e.lng) <= 180;
  }
  SO.hasPos = hasPos;

  // Name, Länge, Breite, Art, sichtbar ab, sichtbar bis
  var NAMES = [["Nordsee", 3, 56, "sea"], ["Ostsee", 18.5, 56, "sea"], ["Atlantik", -7.6, 45.4, "sea"], ["Mittelmeer", 6, 40.6, "sea"], ["Adria", 15.6, 43, "sea"],
    ["Frankreich", 1.6, 46.9, "land"], ["Spanien", -3.8, 40, "land"], ["Italien", 14.2, 41.6, "land"], ["Polen", 19.2, 52, "land"], ["Österreich", 14.6, 47.4, "land", 1.7], ["Schweden", 14.5, 58.6, "land"],
    ["Schweiz", 8.1, 46.75, "land", 5], ["Tschechien", 15.3, 49.8, "land"], ["Deutschland", 10.2, 51.2, "land"], ["Dänemark", 9, 55.9, "land", 1.7], ["Grossbritannien", -1.6, 52.6, "land"]];
  var KEY = '<div class="mkey" aria-hidden="true"><span><i></i>Frist in 14 Tagen</span><span><i class="k2"></i>Frist in 6 Wochen</span><span><i class="k3"></i>Frist später</span><span><i class="kb"></i>beworben</span><span><i class="kz"></i>zugesagt</span><span><i class="km">3</i>mehrere, antippen</span><span><i class="kr"></i>geplante Reise</span></div>';
  var CREDIT = '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';

  SO.makeMap = function (box, W) {
    var S = W.S, esc = W.esc, dark = matchMedia("(prefers-color-scheme: dark)");
    var cx = 420, cy = 480, z = 1, es = [], w0 = 0, h0 = 0, fitted = false, pick = null, onPick = null, raf = 0, keyBox = null;
    var d = M.land.join("");
    box.innerHTML = '<div class="streets"></div><svg class="world" aria-hidden="true"><g><path class="shore" d="' + d + '"/><path class="land" d="' + d + '"/><path class="edge" fill-rule="evenodd" d="M-9000-9000H9000V9000H-9000zM1 1V' + (M.h - 1) + "H" + (M.w - 1) + 'V1z"/></g><path class="route"/></svg><div class="names" aria-hidden="true"></div>' + KEY +
      '<div class="flow" aria-hidden="true"></div><div class="pins"></div><p class="credit" hidden>' + CREDIT + '</p><p class="mnote" role="status" hidden>Die Strassen laden gerade nicht. Einträge und Umrisse bleiben.</p>' +
      '<div class="zoom"><button class="btn sq" data-z="1.7" aria-label="Näher">' + W.icon("plus") + '</button><button class="btn sq" data-z="0.59" aria-label="Weiter weg">' + W.icon("minus") + '</button><button class="btn" data-fit>Alle</button></div><div class="cpop" role="dialog" aria-label="Einträge an diesem Ort" hidden></div>' +
      '<div class="pickbar" hidden><span>Auf die Karte tippen, den Punkt bei Bedarf ziehen.</span><button class="btn main" data-done>Fertig</button></div>';
    var $ = function (s) { return box.querySelector(s); }, g = $("g"), pins = $(".pins"), cpop = $(".cpop"), world = $(".world");
    function P(x, y) { return [(x - cx) * z + w0 / 2, (y - cy) * z + h0 / 2]; }

    // ---------- Strassen ----------
    var gl = null, streets = "none", timer = 0, why = ""; // none, load, ready, off
    function file(tag, url) {
      return new Promise(function (yes, no) {
        var n = document.createElement(tag); if (tag === "link") { n.rel = "stylesheet"; n.href = url; } else n.src = url;
        n.onload = yes; n.onerror = function () { n.remove(); no(new Error("Nicht geladen: " + url)); }; document.head.appendChild(n);
      });
    }
    function color(n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); }
    // Der Stil des Anbieters in unseren Farben: graues Land, Wasser und Schrift wie bei den Umrissen, Ortsnamen auf Deutsch.
    function paint(style) {
      var land = color("--land"), water = color("--water"), road = color("--road"), name = color("--mapname"), soft = color("--mapsoft");
      delete style.sprite; // die kleinen Symbole des Anbieters stören neben den Nadeln
      style.layers.forEach(function (l) {
        if (l.layout) Object.keys(l.layout).forEach(function (k) { if (/^icon-/.test(k)) delete l.layout[k]; });
        ["fill-pattern", "line-pattern", "background-pattern"].forEach(function (k) { if (l.paint) delete l.paint[k]; });
        var p = l.paint = l.paint || {}, src = l["source-layer"] || "", t = l.layout && l.layout["text-field"];
        if (l.type === "background") p["background-color"] = land;
        else if (l.type === "fill") { delete p["fill-pattern"]; delete p["fill-outline-color"]; p["fill-color"] = src === "water" ? water : soft; if (src !== "water") p["fill-opacity"] = src === "building" ? 0.9 : 0.5; }
        else if (l.type === "line") p["line-color"] = src === "waterway" ? water : src === "boundary" ? color("--border") : road;
        else if (l.type === "symbol") { p["text-color"] = name; p["text-halo-color"] = land; if (t && JSON.stringify(t).indexOf("name") >= 0) l.layout["text-field"] = ["coalesce", ["get", "name:de"], ["get", "name:latin"], ["get", "name"]]; }
      });
      return style;
    }
    function note(on) { $(".mnote").hidden = !on || z < STREETS_FROM; }
    function camera() { return { center: [unX(cx), unY(cy)], zoom: Math.log2(z * M.k * 360 / 512) }; }
    async function loadStreets() {
      if (streets !== "none") return; streets = "load";
      timer = setTimeout(function () { if (streets === "load") note(true); }, WAIT);
      try {
        if (!window.maplibregl) await Promise.all([file("link", "vendor/maplibre-gl-5.24.2.css"), file("script", "vendor/maplibre-gl-5.24.2.js")]);
        var r = await fetch(STYLE_URL); if (!r.ok) throw new Error("Kartenstil " + r.status);
        gl = new window.maplibregl.Map(Object.assign({ container: $(".streets"), style: paint(await r.json()), interactive: false, attributionControl: false, fadeDuration: 0, maxZoom: 20 }, camera()));
        // Erst eine geladene Kachel zählt: der Stil allein wäre eine leere Fläche.
        gl.on("data", function (e) { if (e.tile && streets !== "ready") { clearTimeout(timer); streets = "ready"; note(false); draw(); } });
        gl.on("error", function (e) { why = String(e.error && e.error.message || e.error); if (streets !== "ready") note(true); });
      } catch (e) { why = e.message; clearTimeout(timer); streets = "off"; note(true); setTimeout(function () { streets = "none"; }, 20000); clamp(); draw(); }
    }
    dark.addEventListener("change", function () { if (!gl) return; fetch(STYLE_URL).then(function (r) { return r.json(); }).then(function (s) { gl.setStyle(paint(s)); }).catch(function () { /* alte Farben bleiben */ }); });

    // ---------- Ausschnitt ----------
    function clamp() {
      z = Math.max(w0 / M.w, h0 / (M.h - 4), Math.min(streets === "off" ? FAR_MAX : NEAR_MAX, z));
      cx = Math.max(0, Math.min(M.w, cx)); var hh = Math.min(M.h / 2, h0 / 2 / z); cy = Math.max(hh, Math.min(M.h - hh, cy));
    }
    function fly(x, y, nz) {
      cancelAnimationFrame(raf);
      if (W.calm() || !fitted) { cx = x; cy = y; z = nz; fitted = true; clamp(); return draw(); }
      var a = [cx, cy, Math.log(z)], b = [x, y, Math.log(nz)], t0 = performance.now();
      (function f(t) {
        var k = Math.max(0, Math.min(1, (t - t0) / 300)), q = 1 - Math.pow(1 - k, 3);
        cx = a[0] + (b[0] - a[0]) * q; cy = a[1] + (b[1] - a[1]) * q; z = Math.exp(a[2] + (b[2] - a[2]) * q); clamp(); draw(); if (k < 1) raf = requestAnimationFrame(f);
      })(t0);
    }
    function span(l) { var xs = l.map(function (e) { return X(e.lng); }), ys = l.map(function (e) { return Y(e.lat); }); return [Math.min.apply(0, xs), Math.max.apply(0, xs), Math.min.apply(0, ys), Math.max.apply(0, ys)]; }
    function fit(l, max) {
      l = l.filter(hasPos); if (!w0) return; if (!l.length) l = [{ lat: 47, lng: 8 }];
      var s = span(l), px = w0 < 600 ? 50 : 130, py = w0 < 600 ? 90 : 80;
      fly((s[0] + s[1]) / 2, (s[2] + s[3]) / 2, Math.min(max || 2.6, (w0 - px * 2) / Math.max(s[1] - s[0], 0.001), (h0 - py * 2) / Math.max(s[3] - s[2], 0.001)));
    }

    // ---------- Nadeln und Gruppen ----------
    function rad(c) { if (c.es.length > 1) return 22; var u = W.level(c.es[0]), s = SO.status(c.es[0]); return u === "u0" || u === "u1" ? 22 : u === "u3" ? 14 : s === "verpasst" || s === "abgesagt" ? 13 : 17; }
    var ck = "", cc = [];
    // Hängt nur von der Stufe ab, nicht vom Ausschnitt: beim Schieben springt nichts.
    function clusters() {
      var key = z.toFixed(4) + "|" + S.sel + "|" + es.map(function (e) { return e.id + e.status + e.deadline + e.lat + e.lng; }).join(); if (key === ck) return cc; ck = key;
      var cl = es.slice().sort(function (a, b) { return (b.id === S.sel) - (a.id === S.sel) || W.near(a, b); }).map(function (e) { var c = { x: X(e.lng), y: Y(e.lat), es: [e] }; c.r = rad(c); return c; }), again = true;
      while (again) {
        again = false;
        for (var i = 0; i < cl.length; i++) for (var j = i + 1; j < cl.length; j++) {
          var a = cl[i], b = cl[j]; if (a.es[0].id === S.sel || Math.hypot(a.x - b.x, a.y - b.y) * z >= a.r + b.r + 3) continue;
          var n = a.es.length, m = b.es.length; a.x = (a.x * n + b.x * m) / (n + m); a.y = (a.y * n + b.y * m) / (n + m); a.es = a.es.concat(b.es); a.r = 22; cl.splice(j, 1); again = true; j = i;
        }
      }
      return (cc = cl);
    }
    // Bewegte Nadeln: draw() baut sie bei jedem Bild neu, darum läuft jede Bewegung nach der Uhr weiter statt von vorn.
    var route = world.querySelector(".route"), intro = 0, split = {}, last0 = {}, looks = {}, join = [], tidy = 0, flow = $(".flow"), chosen = { id: null, t: 0 };
    function replay(n, frames, ms, wait, t0) { var t = performance.now() - t0, a = t < ms + wait && W.move(n, frames, ms, wait); if (a) a.currentTime = t; }
    function living(cl) {
      var now = performance.now(), by = {}, of = {}, first = (es.slice().sort(W.near)[0] || {}).id, home = null, all = intro > 0 && now - intro < 600;
      cl.forEach(function (c) { c.k = c.es.map(function (e) { return e.id; }).join(" "); by[c.k] = c; c.es.forEach(function (e) { of[e.id] = c; if (e.id === first) home = c; }); var o = last0[c.es[0].id]; if (o && o.es.length > c.es.length) split[c.k] = { x: o.x, y: o.y, t: now };
        // Beim Herauszoomen fliessen die Nadeln in ihre Gruppe: ihr letztes Bild gleitet hinein.
        if (c.es.length > 1) c.es.forEach(function (e) { var q = last0[e.id]; if (q && q.used !== now && q.es.length < c.es.length && looks[q.k] && join.length < 40) { join.push({ x: q.x, y: q.y, to: c, look: looks[q.k], t: now }); q.used = now; } }); });
      join = join.filter(function (m) { return now - m.t < 220; }); flow.innerHTML = join.map(function (m) { var p = P(m.to.x, m.to.y); return '<span class="' + m.look[0] + '" style="left:' + p[0].toFixed(1) + "px;top:" + p[1].toFixed(1) + 'px">' + m.look[1] + "</span>"; }).join("");
      clearTimeout(tidy); if (join.length) tidy = setTimeout(function () { join = []; flow.innerHTML = ""; }, 230); // auch wenn danach nichts mehr zeichnet
      join.forEach(function (m, i) { replay(flow.children[i], [{ transform: "translate(" + ((m.x - m.to.x) * z).toFixed(1) + "px," + ((m.y - m.to.y) * z).toFixed(1) + "px)", opacity: 1 }, { transform: "scale(.6)", opacity: 0 }], 220, 0, m.t); });
      last0 = of; looks = {}; if (chosen.id !== S.sel) chosen = { id: S.sel, t: now };
      var order = all && home ? cl.slice().sort(function (a, b) { return Math.hypot(a.x - home.x, a.y - home.y) - Math.hypot(b.x - home.x, b.y - home.y); }) : [];
      [].forEach.call(pins.children, function (n) {
        var k = n.dataset.id || n.dataset.c, c = by[k], o = split[k]; if (!c) return; looks[k] = [n.className, n.dataset.c ? String(c.es.length) : n.querySelector("svg").outerHTML];
        if (all && home) replay(n, [{ opacity: 0, transform: "scale(.3)" }, { opacity: 1, transform: "none" }], 200, Math.min(300, order.indexOf(c) * 20), intro); // von der nächsten Frist nach aussen
        else if (o) replay(n, [{ transform: "translate(" + ((o.x - c.x) * z).toFixed(1) + "px," + ((o.y - c.y) * z).toFixed(1) + "px) scale(.7)" }, { transform: "none" }], 220, 0, o.t); // aus der Gruppe heraus
        else if (k === chosen.id) replay(n, [{ transform: "scale(.7)" }, { transform: "none" }], 200, 0, chosen.t); // die gewählte wächst
      });
      Object.keys(split).forEach(function (k) { if (now - split[k].t > 220) delete split[k]; });
    }
    // Die geplante Reise zeichnet sich einmal, wenn die Karte zum ersten Mal erscheint.
    function drawRoute(d) {
      route.setAttribute("d", d); if (route.getAnimations) route.getAnimations().forEach(function (a) { a.cancel(); }); if (!d || !intro || performance.now() - intro > 600) return;
      var len = Math.ceil(route.getTotalLength()) + 8, dash = len + "px " + len + "px"; replay(route, [{ strokeDasharray: dash, strokeDashoffset: len + "px" }, { strokeDasharray: dash, strokeDashoffset: "0px" }], 300, 260, intro);
    }
    function draw() {
      if (!w0) return;
      if (z >= STREETS_LOAD) loadStreets();
      var near = streets === "ready" && z >= STREETS_FROM; box.classList.toggle("near", near); $(".credit").hidden = !near; if (z < STREETS_FROM) $(".mnote").hidden = true;
      if (gl) gl.jumpTo(camera());
      if (!near) g.setAttribute("transform", "translate(" + (w0 / 2 - cx * z).toFixed(2) + " " + (h0 / 2 - cy * z).toFixed(2) + ") scale(" + z.toFixed(4) + ")");
      var cl = clusters(), at = {}; cl.forEach(function (c) { c.p = P(c.x, c.y); c.es.forEach(function (e) { at[e.id] = c; }); });
      var taken = cl.map(function (c) { return [c.p[0] - c.r, c.p[1] - c.r, c.p[0] + c.r, c.p[1] + c.r]; });
      if (keyBox) taken.push(keyBox); // Namen nicht unter die Legende
      function free(q, own) { return q[0] > 4 && q[2] < w0 - 4 && !taken.some(function (t, j) { return j !== own && t[0] < q[2] && t[2] > q[0] && t[1] < q[3] && t[3] > q[1]; }); }
      var held = pins.contains(document.activeElement) ? document.activeElement.dataset.id || document.activeElement.dataset.c : "";
      pins.innerHTML = cl.map(function (c, k) {
        var p = c.p, e = c.es[0]; if (p[0] < -30 || p[1] < -30 || p[0] > w0 + 30 || p[1] > h0 + 30) return "";
        var pos = 'style="left:' + p[0].toFixed(1) + "px;top:" + p[1].toFixed(1) + 'px"', u = W.level(e), s = SO.status(e);
        if (c.es.length > 1) {
          var open = c.es.filter(function (x) { return SO.status(x) === "offen"; }).length; u = ["u0", "u1", "u2", "u3"].find(function (x) { return c.es.some(function (y) { return W.level(y) === x; }); }) || "";
          return '<button class="pin many ' + u + '" data-c="' + esc(c.es.map(function (x) { return x.id; }).join(" ")) + '" ' + pos + ' aria-label="' + c.es.length + " Einträge nah beieinander, " + open + ' offen, Liste öffnen">' + c.es.length + "</button>";
        }
        var g0 = c.r + 6, w = String(e.name || "").length * 7.6 + 8, r = [p[0] + g0, p[1] - 11, p[0] + g0 + w, p[1] + 11], l = [p[0] - g0 - w, p[1] - 11, p[0] - g0, p[1] + 11], side = free(r, k) ? "r" : free(l, k) ? "l" : ""; if (side) taken.push(side === "r" ? r : l);
        return '<button class="pin s-' + s + (e.is_suggestion ? " sug" : "") + " " + u + '" data-id="' + esc(e.id) + '" ' + pos + ' aria-label="' + esc(e.name + ", " + W.place(e) + ", " + SO.ST[s]) + '">' + W.kind(e, 17) + (side ? '<span class="lab ' + side + '">' + esc(e.name) + "</span>" : "") + "</button>";
      }).join("") + (pick ? '<span class="drop" style="left:' + P(X(pick[1]), 0)[0] + "px;top:" + P(0, Y(pick[0]))[1] + 'px">' + W.icon("pin", 40) + "</span>" : "");
      if (!W.calm()) living(cl);
      if (held) { var h = [].find.call(pins.children, function (n) { return (n.dataset.id || n.dataset.c) === held; }); if (h) h.focus({ preventScroll: true }); }
      $(".names").innerHTML = NAMES.map(function (n) {
        var p = P(X(n[1]), Y(n[2])), w = n[0].length * 4.6 + 8, q = [p[0] - w, p[1] - 11, p[0] + w, p[1] + 11];
        if (z <= (n[4] || 0) || z >= STREETS_FROM || q[0] < 10 || q[2] > w0 - 10 || q[1] < 10 || q[3] > h0 - 10 || taken.some(function (t) { return t[0] < q[2] && t[2] > q[0] && t[1] < q[3] && t[3] > q[1]; })) return "";
        taken.push(q); return '<span class="' + n[3] + '" style="left:' + p[0].toFixed(0) + "px;top:" + p[1].toFixed(0) + 'px">' + n[0] + "</span>";
      }).join("");
      var way = W.trips().filter(hasPos).map(function (e) { var p = at[e.id] ? at[e.id].p : P(X(e.lng), Y(e.lat)); return p[0].toFixed(1) + " " + p[1].toFixed(1); }).filter(function (p, i, l) { return p !== l[i - 1]; });
      drawRoute(way.length > 1 ? "M" + way.join("L") : ""); W.mark();
    }
    function size() { var r = box.getBoundingClientRect(); if (!r.width) return; w0 = r.width; h0 = r.height; var kb = $(".mkey"); keyBox = kb.offsetWidth ? [0, 0, kb.offsetLeft + kb.offsetWidth, kb.offsetTop + kb.offsetHeight] : null; if (gl) gl.resize(); if (!fitted) { intro = performance.now(); fit(es); } clamp(); draw(); }

    // ---------- Finger, Maus, Tasten ----------
    var before = null; // Ausschnitt vor dem Setzen eines Punktes, danach geht es dorthin zurück
    var ptr = {}, moved = 0, last = null, drag = false;
    function at(ev) { var r = box.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; }
    function setPick(x, y) { pick = [unY((y - h0 / 2) / z + cy), unX((x - w0 / 2) / z + cx)]; draw(); if (onPick) onPick(pick[0], pick[1]); }
    function zoomAt(f, p) { cancelAnimationFrame(raf); var x = (p[0] - w0 / 2) / z + cx, y = (p[1] - h0 / 2) / z + cy, o = z; z *= f; clamp(); f = z / o; cx = x - (x - cx) / f; cy = y - (y - cy) / f; clamp(); draw(); }
    // Knöpfe und Tasten zoomen gleitend; mehrmals drücken zählt zusammen.
    var goal = 0, goalT = 0;
    function glide(f, p) {
      var now = performance.now(); if (W.calm()) return zoomAt(f, p); goal = now - goalT < 240 ? goal * f : z * f; goalT = now; var a = Math.log(z), b = Math.log(goal), t0 = now; cancelAnimationFrame(raf);
      (function g() { var k = Math.min(1, (performance.now() - t0) / 240), q = 1 - Math.pow(1 - k, 3); zoomAt(Math.exp(a + (b - a) * q) / z, p); if (k < 1) raf = requestAnimationFrame(g); })();
    }
    function shift(x, y) { cancelAnimationFrame(raf); cx += x / z; cy += y / z; clamp(); draw(); }
    box.addEventListener("pointerdown", function (ev) { if (ev.target.closest(".zoom,.pickbar,.cpop,.credit")) return; cancelAnimationFrame(raf); cpop.hidden = true; ptr[ev.pointerId] = at(ev); moved = 0; last = null; drag = !!ev.target.closest(".drop"); });
    addEventListener("pointermove", function (ev) {
      if (!ptr[ev.pointerId]) return; var p = at(ev), o = ptr[ev.pointerId], ids = Object.keys(ptr); moved += Math.abs(p[0] - o[0]) + Math.abs(p[1] - o[1]); ptr[ev.pointerId] = p; if (moved < 5) return;
      if (drag) return setPick(p[0], p[1]);
      if (ids.length > 1) { var a = ptr[ids[0]], b = ptr[ids[1]], dist = Math.hypot(a[0] - b[0], a[1] - b[1]); if (last) zoomAt(dist / last, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]); last = dist; return; }
      shift(o[0] - p[0], o[1] - p[1]);
    });
    function up(ev) { if (!ptr[ev.pointerId]) return; delete ptr[ev.pointerId]; last = null; if (ev.type === "pointerup" && onPick && !drag && moved < 5) { var p = at(ev); setPick(p[0], p[1]); } drag = false; }
    addEventListener("pointerup", up); addEventListener("pointercancel", up);
    box.addEventListener("click", function (ev) { if ((moved >= 5 || onPick) && ev.detail && !ev.target.closest(".zoom,.pickbar,.credit,.cpop")) ev.stopPropagation(); }, true);
    box.addEventListener("wheel", function (ev) { if (ev.target.closest(".cpop")) return; ev.preventDefault(); zoomAt(Math.exp(-ev.deltaY * (ev.ctrlKey ? 0.01 : 0.0022)), at(ev)); }, { passive: false });
    box.tabIndex = 0; box.setAttribute("role", "group"); box.setAttribute("aria-label", "Karte. Pfeiltasten schieben, Plus und Minus zoomen.");
    box.addEventListener("keydown", function (ev) {
      if (ev.target !== box && !ev.target.closest(".pins")) return; var k = { ArrowLeft: [-80, 0], ArrowRight: [80, 0], ArrowUp: [0, -80], ArrowDown: [0, 80] }[ev.key];
      if (k) { ev.preventDefault(); shift(k[0], k[1]); } else if (ev.key === "+" || ev.key === "-") { ev.preventDefault(); glide(ev.key === "+" ? 1.7 : 0.59, [w0 / 2, h0 / 2]); }
      else if (onPick && ev.target === box && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); setPick(w0 / 2, h0 / 2); }
    });
    box.addEventListener("click", function (ev) {
      var b = ev.target.closest("[data-z],[data-fit],[data-done],[data-c]"); if (!b) return;
      if (b.dataset.z) { var o = S.sel && W.get(S.sel), op = o && hasPos(o) ? P(X(o.lng), Y(o.lat)) : null; glide(+b.dataset.z, op && op[0] > 0 && op[1] > 0 && op[0] < w0 && op[1] < h0 ? op : [w0 / 2, h0 / 2]); } // der offene Eintrag bleibt im Bild
      else if ("fit" in b.dataset) fit(es); else if ("done" in b.dataset) endPick(); else group(b);
    });
    // Liste einer Gruppe, die nächste Frist zuoberst
    function group(b) {
      var ids = b.dataset.c.split(" "), l = ids.map(W.get).filter(Boolean).sort(W.near), s = span(l), y = parseFloat(b.style.top), x = parseFloat(b.style.left), w = Math.min(300, w0 - 16);
      cpop.innerHTML = "<header><span>" + l.length + " Einträge</span>" + (Math.max(s[1] - s[0], s[3] - s[2]) > 0.01 ? '<button class="btn" data-near>Heranzoomen</button>' : "") + "</header>" +
        l.map(function (e) { var t = SO.status(e); return '<button data-id="' + esc(e.id) + '">' + W.glyph(t) + "<span><b>" + esc(e.name) + "</b>" + esc([e.city, t === "offen" ? "Frist " + W.due(e) : SO.ST[t]].filter(Boolean).join(", ")) + "</span></button>"; }).join("");
      cpop.hidden = false; cpop.style.width = w + "px"; cpop.style.left = Math.max(8, Math.min(w0 - w - 8, x - w / 2)) + "px";
      var h = cpop.offsetHeight; cpop.style.top = Math.max(8, Math.min(h0 - h - 8, y > h0 / 2 ? y - 28 - h : y + 28)) + "px";
      var nb = cpop.querySelector("[data-near]"); if (nb) nb.onclick = function (e) { e.stopPropagation(); cpop.hidden = true; fit(l, 2000); };
      cpop.querySelector("button").focus({ preventScroll: true }); W.move(cpop, [{ opacity: 0, transform: "scale(.94)" }, { opacity: 1, transform: "none" }], 150);
    }
    function endPick() { onPick = null; if (before) { cx = before[0]; cy = before[1]; z = before[2]; before = null; clamp(); } else fit(es); $(".pickbar").hidden = true; box.classList.remove("picking"); pick = null; draw(); W.picked(); }

    return {
      pins: function (l) { var was = es; es = l.filter(hasPos); if (es.length !== was.length || es.some(function (e, i) { return e !== was[i]; })) ck = ""; // neue Einträge: Namen und Gruppen neu, nicht nur bei anderem Ort
         cpop.hidden = true; draw(); }, size: size, draw: draw, state: function () { return { z: z, streets: streets, why: why, picking: !!onPick }; },
      closeGroup: function () { var o = !cpop.hidden; cpop.hidden = true; return o; },
      pick: function (cb, init) { var known = fitted; size(); before = known ? [cx, cy, z] : null; onPick = cb; pick = init; $(".pickbar").hidden = false; box.classList.add("picking"); size(); if (init) fly(X(init[1]), Y(init[0]), Math.max(z, 600)); else draw(); },
      endPick: endPick,
      // Auf den Eintrag zufliegen, auf dem Computer neben das offene Blatt
      show: function (e) { if (!w0 || !box.offsetWidth || !hasPos(e)) return draw(); var nz = Math.max(z, 5), o = innerWidth >= 900 && W.covers() ? 220 / nz : 0; fly(X(e.lng) + o, Y(e.lat), nz); }
    };
  };
})(window.SO);
