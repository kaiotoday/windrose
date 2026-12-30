/* ============================================================================
   Windrose: Ansichten und Bedienung
   Fristen, Karte, Liste, Kalender, Eintrag, Formular, Anmeldung.
   Braucht data.js (SO.store), europa.js und map.js. Eingaben gehen nur durch esc() in die Seite.
   ========================================================================== */
(function (SO) {
  "use strict";
  var store = SO.store, esc = SO.esc, pd = SO.pd, iso = SO.iso, diff = SO.diff, days = SO.days, status = SO.status, safe = SO.safeUrl, CATS = SO.CATS, ST = SO.ST;
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || document).querySelectorAll(s)); }
  function data() { return store.list(); }
  function get(id) { return store.getById(id); }
  function wide() { return innerWidth >= 900; }
  var CALM = matchMedia("(prefers-reduced-motion: reduce)"), TODAY = SO.today();

  // ============================================================================
  //  Bewegung: nur Zugabe. Der Zustand steht schon, bevor sie beginnt, und nichts wartet auf ihr Ende.
  //  Alles läuft über move(): wer im Gerät weniger Bewegung wünscht, bekommt keine.
  // ============================================================================
  function move(n, frames, ms, wait, more) {
    if (!n || CALM.matches || !n.animate) return null;
    var a = n.animate(frames, Object.assign({ duration: ms, delay: wait || 0, easing: "cubic-bezier(.2,.7,.2,1)", fill: "backwards" }, more));
    // Steht die Uhr der Bewegungen still (Fenster verdeckt), darf trotzdem nichts unsichtbar bleiben.
    setTimeout(function () { if (a.playState === "running") a.finish(); }, ms + (wait || 0) + 80); return a;
  }
  function from(x, y) { return [{ opacity: 0, transform: "translate(" + x + "px," + y + "px)" }, { opacity: 1, transform: "none" }]; }
  // Ein geschlossenes Blatt ist sofort zu und nicht mehr bedienbar, nur sein Bild gleitet noch weg.
  function leave(n, frames, ms) {
    ms = ms || 200; n.hidden = true; var a = move(n, frames, ms, 0, { easing: "ease-in", fill: "both" }); if (!a) return;
    n.classList.add("leaving"); n.inert = true; n.away = a; setTimeout(function () { if (n.away === a) stay(n); }, ms);
  }
  function stay(n) { if (n.away) n.away.cancel(); n.away = null; n.inert = false; n.classList.remove("leaving"); }
  // Öffnen: die Nadel schwingt einmal ein (beim Laden begonnen, im Kopf fertig), die Zahl zählt auf ihren Wert, die Zeilen kommen nacheinander.
  function swinging() { var n = $("#load .nd"), a = n && n.getAnimations && n.getAnimations()[0]; return a ? a.currentTime || 0 : -1; }
  function swing(n, at) { if (!n || at < 0) return; n.style.animationDelay = -at + "ms"; n.classList.add("swing"); }
  function opening() {
    if (S.opened) return; S.opened = true; countDown($("#start .cnt b"));
    [".mth h3,#start .dep", ".arr"].forEach(function (q) { $$("#start " + q).forEach(function (n, i) { move(n, from(0, 8), 220, 80 + Math.min(i, 12) * 28); }); });
  }
  function countDown(b) {
    var n = b && !CALM.matches ? Number(b.textContent) : NaN, t0 = performance.now(), ms = 600; if (!(n > 0)) return;
    move(b.nextElementSibling, [{ opacity: 0 }, { opacity: 1 }], 200, ms - 100); // «Tage» kommt erst, wenn die Zahl steht: sonst rückt es
    (function f() { var k = Math.min(1, (performance.now() - t0) / ms), more = Math.round(9 * Math.pow(1 - k, 2)); if (!b.isConnected) return; b.textContent = n + more; if (more) requestAnimationFrame(f); })();
    setTimeout(function () { b.textContent = n; }, ms);
  }
  // Zeile und Eintrag sind dasselbe Ding: die Zeile wächst zum Blatt, ihr Name wird zur Überschrift, und beim Schliessen geht es zurück an den Platz.
  // Es bewegen sich nur zwei Abbilder (Fläche und Name), Zeile und Blatt selbst stehen schon.
  function rect(n) { return n ? n.getBoundingClientRect() : null; }
  function nameOf(n) { return n && (n.querySelector("strong,h2") || n); }
  function onto(a, b, sx, sy) { return "translate(" + (a.left - b.left) + "px," + (a.top - b.top) + "px) scale(" + sx + "," + sy + ")"; }
  function image(cls, r, frames, ms) {
    var g = document.createElement("div"), a; g.className = cls; g.style.cssText = "left:" + r.left + "px;top:" + r.top + "px;width:" + r.width + "px;height:" + r.height + "px"; g.setAttribute("aria-hidden", "true"); document.body.appendChild(g);
    a = move(g, frames, ms); setTimeout(function () { if (!a || a.playState !== "paused") g.remove(); }, ms); return g;
  }
  function become(line, el, back) { // line: { box, name, size } der Zeile
    var to = rect(el), h = $("h2", el), hr = rect(h), ms = 280; if (!line || CALM.matches || !el.animate || !hr || line.box.bottom < 0 || line.box.top > innerHeight) return false;
    var big = { transform: "none", opacity: 1 }, small = { transform: onto(line.box, to, line.box.width / to.width, line.box.height / to.height), opacity: 1 }, gone = { transform: small.transform, opacity: 0 };
    image("grow", to, back ? [big, gone] : [small, big], ms); if (hr.bottom < 0 || !line.name) return true;
    var k = line.size / parseFloat(getComputedStyle(h).fontSize), at = { transform: onto(line.name, hr, k, k) }, g = image("grow name", hr, back ? [{ transform: "none" }, at] : [at, { transform: "none" }], ms); g.textContent = h.textContent;
    if (!back) [].slice.call(h.parentNode.children, 1, 4).forEach(function (n) { move(n, [{ opacity: 0 }, { opacity: 0, offset: 0.5 }, { opacity: 1 }], ms, 0, { easing: "linear" }); }); // Platz für den Namen im Flug
    move(back ? line.el : h, [{ opacity: 0 }, { opacity: 0, offset: 0.98 }, { opacity: 1 }], ms, 0, { easing: "linear" }); return true; // das echte Wort übernimmt am Ende
  }
  function lineOf(b) { var n = b && nameOf(b); return b ? { box: rect(b), name: rect(n), el: n, size: parseFloat(getComputedStyle(n).fontSize) } : null; }
  // Nach einem neuen Stand im offenen Eintrag: der Schritt füllt sich und die Linie läuft weiter, bei der Zusage dreht die Nadel einmal, sonst bleibt es still.
  function stepped(raw, p0, p1) {
    if (raw === "zugesagt") return move($("#detail .dabei .nd"), [{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }], 300, 0, { easing: "ease-in-out" });
    var b = $('#detail .track [data-st="' + raw + '"] .g'); if (!b) return; move(b, [{ transform: "scale(.7)", opacity: 0.3 }, { transform: "none", opacity: 1 }], 200);
    if (p0 !== p1) move($("#detail .run"), [{ transform: "scaleX(" + p0 + ")" }, { transform: "scaleX(" + p1 + ")" }], 300);
  }

  // ============================================================================
  //  Texte und Zeichen
  // ============================================================================
  var MON = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
  var MS = ["Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sept.", "Okt.", "Nov.", "Dez."];
  function add(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  function fmt(i, y) { var d = pd(i); return d ? d.getDate() + ". " + MS[d.getMonth()] + (y === false ? "" : " " + d.getFullYear()) : ""; }
  function range(a, b) {
    var x = pd(a), y = pd(b); if (!x) return fmt(b); if (!y || a === b) return fmt(a);
    if (x.getFullYear() === y.getFullYear()) return (x.getMonth() === y.getMonth() ? x.getDate() + "." : fmt(a, false)) + " bis " + fmt(b);
    return fmt(a) + " bis " + fmt(b);
  }
  function inDays(n) { return n === null ? "" : n === 0 ? "heute" : n === 1 ? "morgen" : n > 1 ? "in " + n + " Tagen" : n === -1 ? "gestern vorbei" : "seit " + -n + " Tagen vorbei"; }
  // Alte Texte enthalten Bereichsstriche («20.-22. November» mit langem Strich): beim Zeigen steht «bis».
  function plain(t) { return String(t || "").replace(/(\d\.?|[a-zäé]{3,})\s*[\u2013\u2014]\s*(?=\d)/gi, "$1 bis ").replace(/\s*[\u2013\u2014]\s*/g, ", "); }
  function place(e) { return [e.city, e.country].filter(Boolean).join(", "); }
  function dates(e) { return e.dates_text ? plain(e.dates_text) : range(e.event_start, e.event_end); }
  function due(e) { return pd(e.deadline) ? fmt(e.deadline) : plain(e.deadline_text) || "laufend"; }
  function lastDay(e) { return days(e.event_end || e.event_start); }
  // Wie nah die Frist ist: u0 letzte drei Tage, u1 zwei Wochen, u2 sechs Wochen, u3 später oder ohne Datum. Nur solange die Bewerbung offen ist.
  function level(e) { var n = days(e.deadline); return status(e) !== "offen" ? "" : n === null || n > 42 ? "u3" : n > 14 ? "u2" : n > 3 ? "u1" : "u0"; }
  // Währung eines Eintrags: gespeichert, sonst die erste, die im früheren Text steht. Eine unbekannte bleibt, wie sie ist.
  var CUR = ["CHF", "EUR", "DKK", "NOK", "SEK", "PLN", "CZK", "HUF", "GBP"], SIGN = { "€": "EUR", "£": "GBP", "zł": "PLN", "kč": "CZK", ft: "HUF", euro: "EUR", franken: "CHF" }, KR = { "Dänemark": "DKK", Norwegen: "NOK", Schweden: "SEK" };
  function curOf(e) {
    if (!e || e.currency) return e ? e.currency : ""; var m = new RegExp("(^|[^a-zà-ž])(" + CUR.join("|") + "|euro|franken|zł|kč|ft|kr)(?![a-zà-ž])|[€£]", "i").exec(e.cost || ""), s = m ? m[2] || m[0] : "";
    return /^kr$/i.test(s) ? KR[e.country] || "" : SIGN[s.toLowerCase()] || s.toUpperCase();
  }
  function money(n, cur) { return (cur || "CHF") + " " + Number(n).toFixed(n % 1 ? 2 : 0).replace(/\B(?=(\d{3})+(?!\d))/g, "\u2019"); }
  function sum(l) { return l.reduce(function (a, c) { return a + c[1]; }, 0); }
  function many(n, one, more) { return n + " " + (n === 1 ? one : more); }

  var KIND = {
    markt: '<path d="M3 9.5 5 4h14l2 5.5M4.5 10v10M19.5 10v10M3 9.5c0 3 4.5 3 4.5 0 0 3 4.5 3 4.5 0 0 3 4.5 3 4.5 0 0 3 4.5 3 4.5 0"/>',
    festival: '<path d="M6 21V4M6 4l12 4-12 5"/>', messe: '<path d="M4 4h16v16H4zM4 12h16M12 4v16"/>', sonstiges: '<path d="m12 3 9 9-9 9-9-9z"/>'
  };
  var ICON = {
    start: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>', map: '<path d="m9 5-5 2v13l5-2 6 2 5-2V5l-5 2zM9 5v13M15 7v13"/>', list: '<path d="M4 6h16M4 12h16M4 18h16"/>', cal: '<path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', x: '<path d="m6 6 12 12M18 6 6 18"/>', warn: '<path d="M12 4 21 20H3zM12 10v4.5M12 17.2v.3"/>', search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
    filter: '<path d="M4 7h16M7 12h10M10 17h4"/>', left: '<path d="m14 6-6 6 6 6"/>', right: '<path d="m10 6 6 6-6 6"/>', pin: '<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2"/>'
  };
  var GLYPH = {
    offen: '<circle cx="8" cy="8" r="6"/>', beworben: '<circle cx="8" cy="8" r="6"/><path class="f" d="M8 2a6 6 0 0 1 0 12z"/>', wartet: '<circle cx="8" cy="8" r="6"/><path d="M8 4.5V8l2.5 1.5"/>',
    zugesagt: '<circle class="f" cx="8" cy="8" r="6.6"/><path class="n" d="m5 8.2 2.2 2.2L11.2 6"/>', warteliste: '<circle cx="8" cy="8" r="6" stroke-dasharray="2.4 2.3"/><path d="M5.4 8h5.2"/>',
    abgesagt: '<circle cx="8" cy="8" r="6"/><path d="m5.6 5.6 4.8 4.8M10.4 5.6l-4.8 4.8"/>', verpasst: '<circle cx="8" cy="8" r="6"/><path d="m3.8 12.2 8.4-8.4"/>'
  };
  var LOGO = '<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true"><path class="sq" d="M0 0h32v32H0z"/><path class="nd" d="M16 4 26 27 16 21 6 27z"/></svg>';
  function svg(p, s, c) { return '<svg class="i ' + (c || "") + '" viewBox="0 0 24 24" width="' + (s || 20) + '" height="' + (s || 20) + '" aria-hidden="true">' + p + "</svg>"; }
  function icon(n, s) { return svg(ICON[n], s); }
  function kind(e, s) { return svg(KIND[SO.normCat(e)], s || 18, "kind"); }
  function glyph(s) { return '<svg class="g" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">' + GLYPH[s] + "</svg>"; }
  function stat(e) { var s = status(e); return '<span class="stat s-' + s + '">' + glyph(s) + ST[s] + "</span>"; }
  // Zeichen für überfällig und die letzten Tage: Farbe allein genügt nicht.
  function warn(e) { return !e || level(e) === "u0" ? svg(ICON.warn, 17, "warn") : ""; }

  // ============================================================================
  //  Zustand, Filter, Reihenfolge
  // ============================================================================
  var S = { view: "start", pool: "aktiv", q: "", sort: "deadline", cats: new Set(Object.keys(CATS)), sts: new Set(Object.keys(ST)), lands: new Set(),
    month: new Date(TODAY.getFullYear(), TODAY.getMonth(), 1), planned: false, sel: null, sheet: null, edit: null, dirty: false, saving: false, back: null, more: {}, no: 0 }; // no zählt die geöffneten Formulare
  function results() { return store.fields || data().some(function (e) { return e.status === "warteliste"; }) ? ["zugesagt", "warteliste", "abgesagt"] : ["zugesagt", "abgesagt"]; }
  function inPool(e, p) { p = p || S.pool; return p === "archiv" ? !!e.archived : p === "vorschlag" ? !e.archived && !!e.is_suggestion : !e.archived && !e.is_suggestion; }
  function land(e) { return String(e.country || "").trim().toLocaleLowerCase("de-CH"); }
  function pass(e) {
    if (!S.cats.has(SO.normCat(e)) || !S.sts.has(status(e)) || (S.lands.size && !S.lands.has(land(e)))) return false;
    return !S.q || [e.name, e.city, e.country].join(" ").toLowerCase().indexOf(S.q) >= 0;
  }
  function L(x, y) { return String(x || "").localeCompare(String(y || ""), "de"); }
  function byDue(a, b) { return String(a.deadline || "9").localeCompare(String(b.deadline || "9")); }
  function near(a, b) { return (level(a) || "u9").localeCompare(level(b) || "u9") || byDue(a, b); }
  function rank(e) { var n = days(e.deadline); return n === null ? 1 : n < 0 ? 2 : 0; }
  function cmp(a, b) {
    if (S.sort === "name") return L(a.name, b.name);
    if (S.sort === "country") return L(a.country, b.country) || L(a.city, b.city) || L(a.name, b.name);
    if (S.sort === "event") return L(a.event_start || "9", b.event_start || "9") || L(a.name, b.name);
    return rank(a) - rank(b) || L(a.deadline, b.deadline) || L(a.name, b.name); // kommende Fristen, dann ohne Frist, zuletzt vorbei
  }
  function list() { return data().filter(function (e) { return inPool(e) && pass(e); }).sort(cmp); }
  function active(f) { return data().filter(function (e) { return inPool(e, "aktiv") && f(e); }).sort(byDue); }
  function todo() { return active(function (e) { return status(e) === "offen" && pd(e.deadline); }); }
  function trips() { return active(function (e) { return pd(e.visit_start) && days(e.visit_end || e.visit_start) >= 0; }).sort(function (a, b) { return L(a.visit_start, b.visit_start); }); }

  // Was bei einem Eintrag der Reihe nach ansteht
  var STEP = [["deadline", "Bewerben bis"], ["answer_by", "Antwort bis"], ["pay_by", "Zahlen bis"], ["setup_at", "Aufbau"], ["event_start", "Beginn"]];
  function steps(e) { return STEP.filter(function (s) { return pd(e[s[0]]); }).map(function (s) { return { k: s[0], label: s[1], date: e[s[0]], n: days(e[s[0]]) }; }); }
  function agenda() {
    var out = []; active(function () { return true; }).forEach(function (e) {
      var s = e.status; steps(e).forEach(function (x) {
        if (x.k === "answer_by" && (s === "beworben" || s === "wartet" || s === "warteliste") && x.n >= -14 || (x.k === "pay_by" || x.k === "setup_at") && s === "zugesagt" && x.n >= 0) out.push(Object.assign({ e: e }, x));
      });
    }); return out.sort(function (a, b) { return L(a.date, b.date); });
  }
  // Was an einem Eintrag fehlt oder nicht mehr stimmt
  function lacks(e) {
    var n = days(e.deadline), l = [], end = lastDay(e);
    if (end !== null && end < 0) return ["Termin vorbei"]; if (SO.normStatus(e) !== "offen") return l;
    if (n !== null && n < 0) l.push("Frist vorbei"); if (n === null) l.push("ohne feste Frist"); if (!safe(e.link) && !safe(e.website)) l.push("ohne Link"); return l;
  }
  function check() { return active(function (e) { return lacks(e).length; }).sort(function (a, b) { return lacks(b).length - lacks(a).length || byDue(a, b); }); }

  // ============================================================================
  //  Gerüst
  // ============================================================================
  var V = [["start", "Fristen"], ["map", "Karte"], ["list", "Liste"], ["cal", "Kalender"]], bar = document.createElement("div"), map = null;
  function build() {
    document.body.insertAdjacentHTML("afterbegin",
      '<div id="app" hidden><div class="head"><header class="top"><button class="brand" data-go="start" aria-label="Windrose, zur ersten Ansicht">' + LOGO + "<span>Windrose</span></button>" +
      '<nav class="views" aria-label="Ansicht">' + V.map(function (v) { return '<button data-go="' + v[0] + '"><i class="here"></i>' + v[1] + "</button>"; }).join("") + "</nav>" +
      '<div class="acct"><button class="btn quiet demo" data-acct aria-expanded="false"></button><button class="btn main" data-new>' + icon("plus", 18) + "Neuer Eintrag</button></div></header>" +
      '<p class="offline" role="status" hidden></p></div>' +
      '<main><section id="start" aria-label="Fristen"></section><section id="map" aria-label="Karte"><div class="host"></div><div class="mapbox"></div></section>' +
      '<section id="list" aria-label="Liste"><div class="host"></div><div class="rows"></div></section><section id="cal" aria-label="Kalender"><div class="calhead"></div><div class="host"></div><div class="calbody"></div></section></main>' +
      '<nav class="tabs" aria-label="Ansicht">' + V.map(function (v) { return '<button data-go="' + v[0] + '"><i class="here"></i>' + icon(v[0], 22) + "<span>" + v[1] + "</span></button>"; }).join("") + '<button data-new class="tabnew">' + icon("plus", 22) + "<span>Neu</span></button></nav></div>" +
      '<div class="amenu" hidden></div><div id="gate" hidden></div><div id="scrim" hidden></div><aside id="detail" class="sheet" role="dialog" aria-label="Eintrag" hidden></aside><aside id="form" class="sheet" role="dialog" aria-modal="true" aria-label="Eintrag bearbeiten" hidden></aside><div id="toasts" aria-live="polite"></div>');
    bar.className = "bar";
    bar.innerHTML = '<label class="search">' + icon("search", 18) + '<input type="search" placeholder="Name oder Ort suchen" aria-label="Suche"></label>' +
      '<div class="fwrap"><button class="btn fbtn" aria-expanded="false">' + icon("filter", 18) + 'Filter<b class="fnum" hidden></b></button><div class="pop" hidden></div></div>' +
      '<div class="seg" role="group" aria-label="Sammlung"><button data-pool="aktiv">Aktiv</button><button data-pool="vorschlag">Vorschläge <b></b></button><button data-pool="archiv">Archiv</button></div>' +
      '<label class="sort">Sortiert nach<select aria-label="Sortierung"><option value="deadline">Frist</option><option value="event">Termin</option><option value="country">Land</option><option value="name">Name</option></select></label><span class="count" aria-live="polite"></span>';
    map = SO.makeMap($(".mapbox"), { S: S, esc: esc, move: move, calm: function () { return CALM.matches; }, level: level, near: near, place: place, due: due, kind: kind, glyph: glyph, icon: icon, get: get, trips: trips, mark: mark,
      covers: function () { return S.sheet === "detail"; }, picked: function () { open("form"); S.dirty = true; } });
  }

  // Der Filter in Worten, damit niemand rätselt, warum etwas fehlt
  function words(names, all) {
    var l = []; if (S.lands.size) l.push(Array.from(S.lands).map(function (x) { return names[x]; }).join(", "));
    if (S.cats.size < 4) l.push(Object.keys(CATS).filter(function (c) { return S.cats.has(c); }).map(function (c) { return CATS[c]; }).join(", ") || "keine Art");
    var on = all.filter(function (s) { return S.sts.has(s); }), off = all.filter(function (s) { return !S.sts.has(s); });
    if (off.length) l.push(!on.length ? "kein Status" : off.length < on.length ? "ohne " + off.map(function (s) { return ST[s]; }).join(", ") : on.map(function (s) { return ST[s]; }).join(", "));
    return l.length ? ": " + l.join("; ") : "";
  }
  function renderBar() {
    var pool = data().filter(function (e) { return inPool(e); }), n = list().length, all = ["offen", "beworben", "wartet", "verpasst"].concat(results()), names = {};
    pool.forEach(function (e) { if (land(e) && !names[land(e)]) names[land(e)] = String(e.country).trim(); });
    S.lands.forEach(function (l) { if (!names[l]) S.lands.delete(l); });
    var act = (S.lands.size ? 1 : 0) + (S.cats.size < 4 ? 1 : 0) + (all.some(function (s) { return !S.sts.has(s); }) ? 1 : 0);
    $(".fnum", bar).textContent = act; $(".fnum", bar).hidden = !act; $(".fbtn", bar).classList.toggle("on", !!act);
    $(".seg b", bar).textContent = data().filter(function (e) { return inPool(e, "vorschlag"); }).length;
    $$(".seg button", bar).forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.pool === S.pool); });
    $(".count", bar).textContent = many(n, "Eintrag", "Einträge") + words(names, all); $(".sort select", bar).value = S.sort;
    function C(f) { return pool.filter(f).length; }
    function opt(t, v, label, on, c) { return '<label><input type="checkbox" data-f="' + t + '" value="' + esc(v) + '"' + (on ? " checked" : "") + "><span>" + label + "</span><i>" + c + "</i></label>"; }
    function so(s) { return opt("st", s, glyph(s) + ST[s], S.sts.has(s), C(function (e) { return status(e) === s; })); }
    var p = $(".pop", bar), top = p.scrollTop;
    p.innerHTML = '<div class="phead"><strong>Filter</strong><button class="link" data-reset>Alles zurücksetzen</button></div><div class="pcols"><fieldset><legend>Land</legend>' +
      Object.keys(names).sort(function (a, b) { return L(names[a], names[b]); }).map(function (l) { return opt("land", l, esc(names[l]), S.lands.has(l), C(function (e) { return land(e) === l; })); }).join("") + "</fieldset><fieldset><legend>Art</legend>" +
      Object.keys(CATS).map(function (c) { return opt("cat", c, svg(KIND[c], 16, "kind") + CATS[c], S.cats.has(c), C(function (e) { return SO.normCat(e) === c; })); }).join("") + "</fieldset><fieldset><legend>Status</legend>" +
      ["offen", "beworben", "wartet", "verpasst"].map(so).join("") + '<p class="leg">Ergebnis</p>' + results().map(so).join("") + "</fieldset></div>"; p.scrollTop = top;
  }
  function empty() {
    var t = S.pool === "archiv" ? ["Das Archiv ist leer", "Archivierte Einträge stehen hier."] : S.pool === "vorschlag" ? ["Keine Vorschläge offen", "Neue Funde aus der Recherche erscheinen hier."] : ["Nichts gefunden", "Suche oder Filter anpassen, oder einen neuen Eintrag anlegen."];
    return '<div class="empty"><strong>' + t[0] + "</strong><p>" + t[1] + "</p></div>";
  }
  function since(at) { var d = new Date(at); if (isNaN(d)) return ""; var t = String(d.getHours()).padStart(2, "0") + "." + String(d.getMinutes()).padStart(2, "0") + " Uhr"; return iso(d) === iso(TODAY) ? "heute, " + t : fmt(iso(d)) + ", " + t; }
  var connecting = false;
  function renderState() {
    var b = $("[data-acct]"), o = $(".offline"), off = !store.isDemo() && !store.online;
    b.textContent = store.isDemo() ? "Demo, nicht geteilt" : "Konto"; o.hidden = !off;
    if (off) o.innerHTML = connecting ? "<span>Wird aktualisiert, Stand " + esc(since(store.at)) + "</span>" : "<span><b>Keine Verbindung.</b> Stand " + esc(since(store.at)) + ", nur zum Lesen.</span><button class=\"link\" data-retry>Erneut versuchen</button>";
  }
  function render() {
    if ($("#app").hidden) return; TODAY = SO.today(); renderState(); renderBar();
    var l = list(), one = (todo()[0] || {}).id; $("#start").innerHTML = start(); if (S.opened && S.one !== one) move($("#start .first,#start .none"), from(0, 8), 200); S.one = one; $(".rows").innerHTML = l.length ? rows(l) : empty();
    calendar(); map.pins(S.view === "start" ? active(function () { return true; }) : l); mark();
  }
  function mark() { $$("[data-id]").forEach(function (n) { n.classList.toggle("sel", n.dataset.id === S.sel); }); }
  function go(v) {
    if (v === "cal" && S.pool !== "aktiv") S.pool = "aktiv"; // der Kalender zeigt immer die aktiven
    var was = S.shown, old = was && was !== v ? $$("[aria-current=page] .here").find(function (n) { return n.offsetWidth; }) : null, r0 = old && old.getBoundingClientRect(); S.shown = v;
    S.view = v; $("#app").dataset.view = v; $$("[data-go]").forEach(function (b) { if (!b.classList.contains("brand")) b.setAttribute("aria-current", b.dataset.go === v ? "page" : "false"); });
    if (v !== "start") $("#" + (v === "map" && wide() ? "list" : v) + " .host").appendChild(bar);
    pop(false); render(); map.size(); if (!r0) return;
    // Das dunkle Feld gleitet zum neuen Namen, der Inhalt kommt weich aus derselben Richtung.
    var n = $$("[aria-current=page] .here").find(function (x) { return x.offsetWidth; }), r1 = n && n.getBoundingClientRect(), at = V.map(function (x) { return x[0]; });
    if (n) move(n, [{ transform: "translateX(" + (r0.left - r1.left) + "px) scaleX(" + r0.width / r1.width + ")" }, { transform: "none" }], 200);
    $$("main>section").forEach(function (s) { if (s.offsetWidth) move(s, from(at.indexOf(v) > at.indexOf(was) ? 12 : -12, 0), 200); });
  }
  function pop(on) { $(".pop", bar).hidden = !on; $(".fbtn", bar).setAttribute("aria-expanded", on); }

  // ============================================================================
  //  Fristen (erste Ansicht)
  // ============================================================================
  function dep(e) {
    var d = pd(e.deadline);
    return '<li><button class="dep ' + level(e) + '" data-id="' + esc(e.id) + '"><time datetime="' + e.deadline + '">' + d.getDate() + '</time><span class="to"><strong>' + esc(e.name) + "</strong>" + esc(place(e)) + '</span><span class="ev-on">' + esc(dates(e)) + '</span><span class="in">' + warn(e) + inDays(days(e.deadline)) + "</span></button></li>";
  }
  function arr(t, sub, right, id, g, late) { return '<li><button class="arr' + (late ? " late" : "") + '" data-id="' + esc(id) + '">' + (g || "") + "<span><strong>" + (late ? warn() : "") + esc(t) + "</strong>" + esc(sub) + "</span><time>" + esc(right) + "</time></button></li>"; }
  function block(k, t, l, cap) {
    if (!l.length) return ""; var all = S.more[k] || l.length <= cap + 1;
    return '<section class="blk"><h3>' + t + " <i>" + l.length + "</i></h3><ul>" + (all ? l : l.slice(0, cap)).join("") + "</ul>" + (l.length > cap + 1 ? '<button class="link" data-more="' + k + '">' + (all ? "Weniger zeigen" : "Alle " + l.length + " zeigen") + "</button>" : "") + "</section>";
  }
  function start() {
    var td = todo(), f = td[0], rest = td.slice(1), show = S.more.go ? rest : rest.slice(0, 9), n = f && days(f.deadline), groups = [];
    var out = '<section class="go"><header><h1>Bewerben</h1><p>' + (td.length ? many(td.length, "Frist offen", "Fristen offen") : "Keine Frist offen") + "</p></header>";
    if (f) out += '<div class="first ' + level(f) + '"><p class="cnt">' + (n ? "<b>" + n + "</b><span>" + (n === 1 ? "Tag" : "Tage") + "</span>" : '<b class="now">heute</b>') + '</p><div><p class="k">Nächste Frist: ' + warn(f) + fmt(f.deadline) + "</p><h2>" + esc(f.name) + "</h2><p>" + esc([place(f), dates(f)].filter(Boolean).join(", ")) + '</p><div class="acts"><button class="btn main" data-id="' + esc(f.id) + '">Ansehen</button><button class="btn" data-applied="' + esc(f.id) + '">Ist beworben</button></div></div></div>';
    else out += '<div class="none"><h2>Alles beworben.</h2><p>' + (data().length ? "Sobald ein Eintrag eine Frist hat, steht sie hier." : "Noch kein Eintrag da.") + '</p><div class="acts"><button class="btn main" data-new>' + icon("plus", 18) + "Neuer Eintrag</button></div></div>";
    show.forEach(function (e) { var d = pd(e.deadline), k = d.getFullYear() * 12 + d.getMonth(), g = groups[groups.length - 1]; if (!g || g.k !== k) groups.push(g = { k: k, m: d.getMonth(), l: [] }); g.l.push(e); });
    if (show.length) out += '<div class="plan-h" aria-hidden="true"><span>Monat</span><span>Tag</span><span>Markt</span><span>Termin</span><span>Frist</span></div>' + groups.map(function (g) { return '<div class="mth"><h3>' + MS[g.m].replace(".", "") + "</h3><ul>" + g.l.map(dep).join("") + "</ul></div>"; }).join("");
    if (rest.length > 9) out += '<button class="btn" data-more="go">' + (S.more.go ? "Weniger zeigen" : "Alle " + rest.length + " zeigen") + "</button>";
    var wait = active(function (e) { return e.status === "beworben" || e.status === "wartet"; }), maybe = active(function (e) { return e.status === "warteliste"; });
    var yes = active(function (e) { var x = lastDay(e); return e.status === "zugesagt" && (x === null || x >= 0); }).sort(function (a, b) { return L(a.event_start || "9", b.event_start || "9"); }), chk = check();
    function line(e, right) { return arr(e.name, place(e), right, e.id, glyph(status(e))); }
    return out + '</section><section class="back"><header><h1>Antworten</h1><p>' + wait.length + " unterwegs, " + yes.length + " zugesagt</p></header>" +
      block("next", "Was ansteht", agenda().map(function (x) { return arr(x.label.replace(" bis", "") + (x.n < 0 ? " überfällig" : ""), x.e.name, fmt(x.date, false), x.e.id, "", x.n < 0); }), 5) +
      block("yes", "Zugesagt", yes.map(function (e) { return line(e, dates(e)); }), 6) + block("maybe", "Warteliste", maybe.map(function (e) { return line(e, dates(e)); }), 6) +
      block("wait", "Unterwegs", wait.map(function (e) { return line(e, ST[e.status]); }), 6) + block("chk", "Zu prüfen", chk.map(function (e) { return line(e, lacks(e).join(", ")); }), 6) + "</section>";
  }

  // ============================================================================
  //  Liste
  // ============================================================================
  function rows(l) {
    return '<div class="lh" aria-hidden="true"><span>Frist</span><span>Markt</span><span>Termin</span><span>Status</span></div>' + l.map(function (e) {
      var n = days(e.deadline), s = status(e);
      return '<button class="row s-' + s + " " + level(e) + '" data-id="' + esc(e.id) + '"><span class="fr"><b>' + esc(n !== null ? fmt(e.deadline, false) : due(e)) + "</b>" + (s === "offen" && n !== null ? "<span>" + warn(e) + inDays(n) + "</span>" : n !== null && n < 0 ? "vorbei" : "") + '</span><span class="nm"><strong>' + esc(e.name) + "</strong>" + kind(e, 15) + esc(place(e)) + '</span><span class="meta"><span class="dt">' + esc(dates(e) || "Termin offen") + "</span>" + stat(e) + "</span></button>";
    }).join("");
  }

  // ============================================================================
  //  Kalender: ein Monat als Fahrplan. Oben die Fristen, darunter eine Zeile je Markt, eine Spalte je Tag.
  // ============================================================================
  function calendar() {
    var m = S.month, end = new Date(m.getFullYear(), m.getMonth() + 1, 0), es = data().filter(function (e) { return inPool(e, "aktiv") && pass(e) && (!S.planned || pd(e.visit_start)); });
    function hit(s, t) { var x = pd(s), y = pd(t) || x; return x && x <= end && y >= m; }
    var ev = es.filter(function (e) { return hit(e.event_start, e.event_end); }), vi = es.filter(function (e) { return hit(e.visit_start, e.visit_end); }), dl = es.filter(function (e) { return hit(e.deadline, e.deadline); });
    var un = es.filter(function (e) { return !pd(e.event_start) && !pd(e.visit_start); }).length, open = dl.filter(function (e) { return status(e) === "offen"; }).length;
    $(".calhead").innerHTML = "<h1>" + MON[m.getMonth()] + " <span>" + m.getFullYear() + '</span></h1><p class="calsum">' + many(ev.length, "Termin", "Termine") + ", " + many(open, "Frist", "Fristen") + ", " + vi.length + " geplant</p>" +
      '<div class="calnav"><button class="btn sq" data-m="-1" aria-label="Vorheriger Monat">' + icon("left") + '</button><button class="btn" data-m="0">Heute</button><button class="btn sq" data-m="1" aria-label="Nächster Monat">' + icon("right") + '</button><button class="btn plan" data-plan aria-pressed="' + S.planned + '">Nur geplante</button></div>';
    $(".calbody").innerHTML = strip(m, end, ev.concat(vi.filter(function (e) { return ev.indexOf(e) < 0; })), dl) + (un ? '<p class="undated">' + many(un, "Eintrag hat", "Einträge haben") + " noch keinen genauen Termin.</p>" : "");
  }
  function strip(m, end, es, dl) {
    var N = end.getDate(), big = wide(), head = "", bg = "", i;
    function first(e) { return Math.min.apply(0, [e.visit_start, e.event_start].map(pd).filter(function (x) { return x && x <= end; }).map(function (x) { return Math.max(0, diff(m, x)); })); }
    es.sort(function (a, b) { return first(a) - first(b) || L(a.name, b.name); });
    for (i = 0; i < N; i++) {
      var d = add(m, i), now = iso(d) === iso(TODAY);
      head += '<span class="' + (d.getDay() === 1 ? "mo" : "") + (now ? " now" : "") + '"><i>' + ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"][d.getDay()] + "</i>" + (i + 1) + "</span>";
      if (d.getDay() % 6 === 0 || now) bg += '<i class="' + (now ? "now" : "we") + '" style="grid-column:' + (i + 1) + '"></i>';
    }
    // Fristen in Spuren: jede Beschriftung braucht K Tage Platz und klappt am Monatsende nach links
    var K = big ? 6 : 17, lanes = [], due = dl.sort(byDue).map(function (e) {
      var c = diff(m, pd(e.deadline)), flip = c + K > N, a = flip ? c - K + 1 : c, b = a + K - 1, l = 0, s = status(e), day = fmt(e.deadline, false);
      while (lanes[l] && lanes[l].some(function (x) { return x[0] <= b && x[1] >= a; })) l++; (lanes[l] = lanes[l] || []).push([a, b]);
      return '<button class="dl ' + level(e) + (flip ? " flip" : "") + (s === "offen" ? "" : " gone") + '" data-id="' + esc(e.id) + '" style="--k:' + K + ";grid-column:" + (a + 1) + "/" + (b + 2) + ";grid-row:" + (l + 1) + '" aria-label="' + esc("Frist " + day + ": " + e.name + ", " + ST[s]) + '" title="' + esc("Frist " + day + ", " + ST[s]) + '"><i></i><span>' + (big ? "" : pd(e.deadline).getDate() + ". ") + esc(e.name) + "</span></button>";
    });
    function piece(a, b, k, txt) {
      var x = pd(a), y = pd(b) || x; if (!x || x > end || y < m) return ""; var c1 = Math.max(0, diff(m, x)), c2 = Math.max(c1, Math.min(N - 1, diff(m, y))), w = c2 - c1 + 1;
      return '<span class="b ' + k + (x < m ? " from" : "") + (y > end ? " to" : "") + '" style="grid-column:' + (c1 + 1) + "/" + (c2 + 2) + '">' + (txt && w >= (big ? txt.length * 0.2 + 0.5 : txt.length * 0.72 + 1) ? txt : "") + "</span>";
    }
    return '<div class="strip" style="--n:' + N + '"><div class="sh" aria-hidden="true"><span class="sn"></span><div class="sd">' + head + '</div></div><div class="sf"><span class="sn">Bewerben bis</span><div class="sd">' + (due.join("") || "<p>Keine Frist in diesem Monat.</p>") + "</div></div>" +
      es.map(function (e) {
        var s = status(e), ev = piece(e.event_start, e.event_end, "event", { zugesagt: "zugesagt", warteliste: "Warteliste", beworben: "beworben", wartet: "beworben" }[s]), vi = piece(e.visit_start, e.visit_end, "visit", "vor Ort");
        return '<button class="sr s-' + s + (ev && vi ? " two-b" : "") + '" data-id="' + esc(e.id) + '" title="' + esc(e.name + ", " + place(e)) + '"><span class="sn"><strong>' + esc(e.name) + "</strong>" + esc(e.city) + "<em>" + esc((e.city && dates(e) ? ", " : "") + dates(e)) + '</em></span><span class="sd">' + bg + ev + vi + "</span></button>";
      }).join("") + (es.length ? "" : '<p class="empty">Kein Termin in diesem Monat.</p>') + '</div><p class="key"><span><i class="fl"></i>Frist</span><span><i class="b event open"></i>noch bewerben</span><span><i class="b event"></i>beworben oder Warteliste</span><span><i class="b event yes"></i>zugesagt</span><span><i class="b visit"></i>vor Ort</span><span><i class="b event off"></i>verpasst oder abgesagt</span></p>';
  }

  // ============================================================================
  //  Blätter, kurze Meldungen, Ändern
  // ============================================================================
  function open(n, line) {
    var el = $("#" + n), modal = n === "form" || !wide(), a = document.activeElement, was = S.sheet;
    if (!S.sheet) S.back = { el: a, id: a && a.dataset ? a.dataset.id : null };
    $$(".sheet").forEach(function (s) { stay(s); if (s !== el) s.hidden = true; }); stay($("#scrim"));
    S.sheet = n; el.hidden = false; if (n === "detail") el.scrollTop = 0; el.setAttribute("aria-modal", modal); $("#scrim").hidden = !modal; $("#app").inert = modal; $("#app").classList.toggle("beside", n === "detail" && !modal);
    var c = $(".close", el); if (c) c.focus({ preventScroll: true }); if (S.view !== "cal") map.size();
    if (was) { if (was !== n) move($(".sbody", el), [{ opacity: 0.2 }, { opacity: 1 }], 160); return; }
    if (wide()) { if (!modal) become(line, el); move(el, from(24, 0), 200); } else move(el, [{ transform: "translateY(100%)" }, { transform: "none" }], 280);
    if (modal) move($("#scrim"), [{ opacity: 0 }, { opacity: 1 }], 200);
  }
  // Blatt wegnehmen, ohne nach Ungespeichertem zu fragen
  function hide(ms) {
    if (!S.sheet) return; var left = S.sheet === "detail" ? leaveBox() : null; if (left) remind(left); var el = $("#" + S.sheet), b = S.back, scrim = $("#scrim"), id = S.sheet === "detail" && !scrim.hidden ? null : S.sheet === "detail" && S.sel; S.sheet = null; $("#app").classList.remove("beside");
    // Neben der Liste geht der Eintrag zurück in seine Zeile, sonst gleitet das Blatt weg.
    var home = id && $$('main [data-id="' + CSS.escape(id) + '"]').find(function (n) { return n.offsetWidth && !n.classList.contains("pin") && !n.classList.contains("btn"); });
    if (home) become(lineOf(home), el, true);
    leave(el, wide() ? from(24, 0).reverse() : [{ transform: el.style.transform || "none" }, { transform: "translateY(100%)" }], ms); el.style.transform = ""; if (!scrim.hidden) leave(scrim, [{ opacity: scrim.style.opacity || 1 }, { opacity: 0 }], ms); scrim.style.opacity = ""; S.sel = null; S.dirty = false;
    $("#scrim").hidden = true; $("#app").inert = false; $("#app").classList.remove("beside"); mark(); map.size(); S.back = null; if (!b) return;
    // Die Ansicht wurde vielleicht neu gezeichnet: dann bekommt derselbe Eintrag den Fokus zurück.
    var t = b.el && b.el.isConnected && b.el !== document.body ? b.el : b.id && $$('main [data-id="' + CSS.escape(b.id) + '"]').find(function (x) { return x.offsetWidth; }); if (t) t.focus({ preventScroll: true });
  }
  function close(ms) {
    if (S.sheet === "form" && S.dirty) return toast("Noch nicht gespeichert.", { label: "Eingaben verwerfen", run: function () { hide(); } });
    hide(ms);
  }
  // Handy: das Blatt am Kopf fassen, oder irgendwo, wenn es ganz oben steht. Es folgt dem Finger, hat Schwung und lässt sich
  // auch mitten in der Bewegung wieder fassen. Beim Loslassen zählt, wohin es mit dem Schwung käme.
  function pull(el) {
    var y0 = 0, x0 = 0, base = 0, dy = 0, on = 0, marks = [], scrim = $("#scrim"); // on: 0 nichts, 1 vielleicht, 2 zieht
    function p(ev) { return ev.touches[0]; }
    function put(y) { dy = Math.max(0, y); el.style.transform = "translateY(" + dy + "px)"; scrim.style.opacity = Math.max(0, 1 - dy / el.offsetHeight).toFixed(3); }
    el.addEventListener("touchstart", function (ev) {
      on = 0; if (wide() || ev.touches.length > 1) return; y0 = p(ev).clientY; x0 = p(ev).clientX; marks = []; base = 0;
      var m = /^matrix\((.+)\)$/.exec(getComputedStyle(el).transform), y = m ? +m[1].split(",")[5] : 0;
      if (y > 1) { el.getAnimations().concat(scrim.getAnimations()).forEach(function (a) { a.cancel(); }); base = y; put(y); on = 2; return; } // im Flug gefasst
      if (ev.target.closest("input,textarea,select") || el.scrollTop > 0 && !ev.target.closest(".shead")) return; on = 1; dy = 0;
    }, { passive: true });
    el.addEventListener("touchmove", function (ev) {
      if (!on) return; var y = p(ev).clientY - y0, x = p(ev).clientX - x0; if (on === 1) { if (Math.abs(y) < 6 && Math.abs(x) < 6) return; if (y <= Math.abs(x)) { on = 0; return; } on = 2; }
      if (ev.cancelable) ev.preventDefault(); put(base + y); var t = performance.now(); marks.push([t, dy]); while (marks.length > 2 && t - marks[0][0] > 90) marks.shift();
    }, { passive: false });
    function end(ev) {
      if (on !== 2) return; on = 0; var a = marks[0], z = marks[marks.length - 1], t = a ? z[0] - a[0] : 0, v = t >= 10 && performance.now() - z[0] < 60 ? (z[1] - a[1]) / t : 0; // Pixel je Millisekunde
      // Nur angetippt oder wieder nach oben geschoben: es geht weiter auf.
      if (ev.type === "touchend" && a && (v > 0.2 || v > -0.2 && dy > base) && dy + v * 160 > 140) close(Math.round(Math.max(150, Math.min(300, (el.offsetHeight - dy) / Math.max(v, 2)))));
      if (!S.sheet || !el.style.transform) return; var o = scrim.style.opacity; el.style.transform = ""; scrim.style.opacity = "";
      move(el, [{ transform: "translateY(" + dy + "px)" }, { transform: "none" }], 300, 0, { easing: "cubic-bezier(.2,1.25,.4,1)" }); move(scrim, [{ opacity: o }, { opacity: 1 }], 200); // weich landen
    }
    el.addEventListener("touchend", end); el.addEventListener("touchcancel", end);
  }
  function toast(m, act) {
    var t = document.createElement("div"), s = document.createElement("span"); t.className = "toast"; s.textContent = m; t.appendChild(s);
    if (act) { var b = document.createElement("button"); b.textContent = act.label; b.onclick = function () { t.remove(); act.run(); }; t.appendChild(b); }
    $$("#toasts .toast:not(.stick)").forEach(function (n) { n.remove(); }); $("#toasts").appendChild(t); move(t, from(0, 8), 160); setTimeout(function () { t.remove(); }, act ? 7000 : 4000);
  }
  SO.toast = toast;
  // Eine Notiz, zu der es keinen Eintrag mehr gibt: sie bleibt stehen, bis sie kopiert oder verworfen ist. Andere Meldungen nehmen sie nicht weg.
  function keepNote(name, text) {
    var t = document.createElement("div"), s = document.createElement("span"), q = document.createElement("blockquote"), a = document.createElement("div"), c = document.createElement("button"), x = document.createElement("button");
    t.className = "toast stick"; a.className = "acts"; s.textContent = "«" + (name || "Der Eintrag") + "» wurde gelöscht. Deine Notiz war noch nicht gespeichert:"; q.textContent = text; c.textContent = "Notiz kopieren"; x.textContent = "Verwerfen"; x.dataset.drop = "";
    c.onclick = async function () { try { await navigator.clipboard.writeText(text); t.remove(); toast("Kopiert."); } catch (e) { toast("Kopieren ging nicht: bitte den Text markieren."); } }; x.onclick = function () { t.remove(); };
    a.append(c, x); t.append(s, q, a); $("#toasts").prepend(t); move(t, from(0, 8), 160);
  }
  async function trouble(x) {
    if (!x || !x.conflict) { if (!x || !x.message) console.error(x); return toast(x && x.message || "Das ging nicht."); }
    toast("Von der anderen Person geändert. Hier steht jetzt der neue Stand."); try { await store.refetch(); } catch (e) { /* Hinweis steht oben */ }
  }
  // Immer nur eine Arbeit zugleich. Ein zweiter Klick wird übergangen, ausser er soll zählen (queue): dann kommt er danach dran.
  var busy = false, running = null, release = null;
  function begin() { busy = true; running = new Promise(function (r) { release = r; }); document.body.classList.add("busy"); }
  function finish() { busy = false; document.body.classList.remove("busy"); release(); }
  async function work(f, queue) { if (busy && !queue) return false; while (busy) await running; begin(); try { return (await f()) !== false; } catch (x) { await trouble(x); return false; } finally { finish(); } }
  function pick(e, keys) { var o = {}; keys.forEach(function (k) { o[k] = e[k] === undefined ? null : e[k]; }); return o; }
  // In welchen Feldern steht weder der Stand, den die Person vor sich hatte (base), noch der gewünschte, noch ein eigener von vorhin (sent)?
  function clashing(e, p, base, sent) { return Object.keys(p).filter(function (k) { return !SO.same(e[k], base[k]) && !SO.same(e[k], p[k]) && !(sent && k in sent && SO.same(e[k], sent[k])); }); }
  // Schreibt nur diese Felder. Hat die andere Person anderswo im Eintrag etwas geändert, gilt beides; in denselben Feldern
  // wird nichts überschrieben, dann nennt der Fehler sie (keys).
  var own = []; // was von hier aus gespeichert wurde, der Reihe nach
  async function write(id, p, base, sent) {
    for (var i = 0; ; i++) {
      var e = get(id), x, l, r; if (!e) { x = new Error("Dieser Eintrag wurde gelöscht."); x.gone = true; throw x; }
      l = clashing(e, p, base, sent); if (l.length) { x = new Error("Von der anderen Person geändert."); x.conflict = true; x.keys = l; throw x; }
      try { r = await store.update(id, p, e.updated_at); own.push({ id: id, p: p }); return r; } catch (y) { if (!y.conflict || i > 3) throw y; } // der neue Stand ist jetzt da: noch einmal vergleichen
    }
  }
  // Es zählt, was beim Klick dastand, nicht was beim Drankommen dasteht: dazwischen kann die andere Person geändert haben.
  function change(id, p, msg) {
    var keys = Object.keys(p), base = pick(get(id) || {}, keys), n = own.length;
    return work(async function () {
      var e = get(id), sent = {}; if (!e) return false; if (equal(p, e)) return true; // steht schon so da
      own.slice(n).forEach(function (o) { if (o.id === id) Object.assign(sent, o.p); });
      var old = pick(e, keys); if (await write(id, p, base, sent)) done(id, p, old, msg);
    }, true);
  }
  // Meldung mit «Rückgängig»: gilt nur, solange noch da steht, was eben gespeichert wurde.
  function done(id, p, old, msg) {
    toast(msg, { label: "Rückgängig", run: function () {
      work(async function () {
        if ("note" in p && drafts[id] && drafts[id].note) drafts[id].note.sent = old;
        try { await write(id, old, p); toast("Rückgängig gemacht."); } catch (x) { if (!x.conflict) throw x; toast("Nicht rückgängig gemacht: die andere Person hat das seither geändert."); }
      }, true);
    } });
  }

  // ---------- Angefangenes im Eintrag: Notiz und Besuch ----------
  // Je Eintrag, was getippt und noch nicht gespeichert ist (val), und was dort stand, als das Tippen begann (base).
  // Steht inzwischen etwas anderes da, zeigt der Eintrag beide Fassungen und fragt. sent: eben selbst gesendet, also nichts Fremdes.
  var drafts = {}, PART = { note: ["note"], visit: ["visit_start", "visit_end"] };
  function inputs(k) { return k === "note" ? [$("#note")] : [$("#v1"), $("#v2")]; }
  function typedIn(k) { var o = {}; inputs(k).forEach(function (i, j) { o[PART[k][j]] = i.value.trim(); }); return o; }
  function equal(a, b) { return Object.keys(a).every(function (k) { return SO.same(a[k], b[k]); }); }
  function gather() {
    var id = $("#detail").of; if (!id || !$("#note")) return; var d = drafts[id] || {};
    Object.keys(PART).forEach(function (k) { if (inputs(k).some(function (i) { return !SO.same(i.value, i.defaultValue); })) d[k] = { val: typedIn(k), base: d[k] ? d[k].base : $("#detail").was[k], sent: d[k] && d[k].sent, text: inputs(k)[0].value, name: $("#detail").called }; else delete d[k]; });
    if (Object.keys(d).length) drafts[id] = d; else delete drafts[id];
  }
  // Mit dem jetzigen Stand vergleichen: erledigt, noch offen oder zwei Fassungen
  function settle(e) {
    var d = drafts[e.id]; if (!d) return {};
    Object.keys(d).forEach(function (k) { var x = d[k], cur = pick(e, PART[k]); if (x.sent && equal(cur, x.sent)) x.base = cur; x.clash = !equal(cur, x.base); if (equal(x.val, cur) || equal(x.val, x.base)) delete d[k]; });
    if (!Object.keys(d).length) delete drafts[e.id]; return d;
  }
  // Der Eintrag verschwindet aus dem Blatt: Getipptes merken. Gibt den Eintrag zurück, wenn dort noch etwas offen ist.
  function leaveBox() { var id = $("#detail").of; if (!id) return null; gather(); $("#detail").of = null; var e = get(id); if (e) settle(e); return e && drafts[id] ? id : null; }
  function remind(id) { var d = drafts[id]; if (!d || !get(id)) return; toast("Noch nicht gespeichert: " + (d.note ? "Notiz" : "Besuch") + " bei " + get(id).name + ".", { label: "Zurück dazu", run: function () { if (get(id) && S.sheet !== "form") detail(id); } }); }
  function unsaved() { gather(); return Object.keys(drafts).filter(get); }
  // Einträge, die es nicht mehr gibt: eine angefangene Notiz dazu wird gezeigt, nicht weggeworfen. Selbst gelöscht ist selbst gewollt,
  // und was gerade im offenen Formular steht, ist nicht verloren. Sagt, ob etwas gerettet wurde.
  function rescue() {
    var kept = false; if (!store.isDemo() && !store.user) return kept; if ($("#detail").of && !get($("#detail").of)) { gather(); $("#detail").of = null; }
    Object.keys(drafts).forEach(function (id) {
      if (get(id) || id === S.carried && (S.sheet === "form" || map.state().picking)) return;
      var d = drafts[id].note; delete drafts[id]; if (d && d.text.trim() && id !== S.removing) { keepNote(d.name, d.text); kept = true; }
    }); return kept;
  }
  async function savePart(k, msg) {
    var id = S.sel, e = get(id), p = typedIn(k), at; gather(); settle(e); var d = drafts[id] && drafts[id][k], base = d ? d.base : pick(e, PART[k]), sent = d && d.sent, old; if (d) d.sent = p;
    if (d && d.clash) return showBoth(id, k); if (equal(p, pick(e, PART[k]))) return toast(msg);
    await work(async function () {
      try { old = pick(get(id) || {}, PART[k]); if (await write(id, p, base, sent)) done(id, p, old, msg); }
      catch (x) { if (!x.conflict) throw x; at = true; }
    }, true); if (at) showBoth(id, k);
  }
  // Zwei Fassungen: beide zeigen und fragen
  function showBoth(id, k) {
    if (S.sheet !== "detail" || S.sel !== id) return remind(id);
    detail(id, true); var c = $('#detail .clash[data-part="' + k + '"]'); toast("Die andere Person hat das eben geändert. Beide Fassungen stehen da."); if (c) { c.scrollIntoView({ block: "center" }); $(".btn", c).focus({ preventScroll: true }); }
  }
  function twoOf(k, e) {
    return '<div class="clash" role="alert" data-part="' + k + '"><b>Zwei Fassungen</b><p>' + (k === "note" ? "Die andere Person hat die Notiz geändert, während du geschrieben hast." : "Die andere Person hat den Besuch geändert, während du geplant hast.") + ' Deine Fassung steht im Feld und ist noch nicht gespeichert.</p><p class="k">Von der anderen Person</p><blockquote>' +
      (esc(k === "note" ? e.note : range(e.visit_start, e.visit_end)) || "(leer)") + '</blockquote><div class="acts">' + (k === "note" && String(e.note || "").trim() ? '<button class="btn main" data-a="both">Beide behalten</button>' : "") + '<button class="btn" data-a="mine">Meine speichern</button><button class="btn" data-a="theirs">Andere behalten</button></div></div>';
  }
  function choose(a, k) {
    var id = S.sel, e = get(id), d; gather(); d = drafts[id] && drafts[id][k]; if (!d) return detail(id, true);
    if (a === "theirs") { inputs(k).forEach(function (i) { i.value = i.defaultValue; }); detail(id, true); return $("#" + (k === "note" ? "note" : "v1")).focus({ preventScroll: true }); }
    if (a === "both") $("#note").value = String(e.note).trim() + "\n\n" + d.val.note; d.base = pick(e, PART[k]); return savePart(k, k === "note" ? "Notiz gespeichert." : "Besuch im Kalender markiert.");
  }

  // ============================================================================
  //  Eintrag
  // ============================================================================
  function kv(k, v) { return "<dt>" + k + "</dt><dd>" + v + "</dd>"; }
  function host(u) { try { var x = new URL(u); return x.hostname.replace(/^www\./, "") + (x.pathname !== "/" ? x.pathname : ""); } catch (e) { return u; } }
  function out(u, t) { return '<a href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(t || host(u)) + "</a>"; }
  function linked(t) { var m = /https?:\/\/[^\s]+/i.exec(t || ""), u = m && safe(m[0]); return u ? esc(t.slice(0, m.index)) + out(u) + esc(t.slice(m.index + m[0].length)) : esc(t); }
  // Mail und Telefon, auch aus einem alten Text wie «Name, name@..., +41 ...»
  function reach(mail, phone) {
    var m = /[^\s,;<>()]+@[^\s,;<>()]+\.[a-z]{2,}/i.exec(mail || ""), p = /\+?\d[\d\s()\/.-]{6,}\d/.exec(phone || "");
    return (m ? '<a class="btn" href="mailto:' + esc(m[0]) + '">Mail schreiben</a>' : "") + (p ? '<a class="btn" href="tel:' + p[0].replace(/\(0\)/g, "").replace(/[^\d+]/g, "") + '">Anrufen</a>' : "");
  }
  function who(e) { return String(e.contact_name || "").trim().toLowerCase(); }
  function mates(e) { return who(e) ? data().filter(function (x) { return x.id !== e.id && who(x) === who(e); }) : []; }
  function person(e) {
    var has = store.fields && (e.contact_name || e.contact_email || e.contact_phone || e.organiser), old = String(e.contact || "").trim(), h = '<section class="who"><h3>' + (store.fields ? "Kontaktperson" : "Kontakt") + "</h3>";
    if (has) h += '<p class="pname">' + (e.contact_name ? "<b>" + esc(e.contact_name) + "</b>" : "") + esc([e.contact_role, e.organiser].filter(Boolean).join(", ")) + (e.contact_lang ? "<br>Spricht " + esc(e.contact_lang) : "") + "</p>";
    if (old) h += (has ? '<p class="hint">Früher notiert: ' + esc(old) + "</p>" : "<p>" + esc(old) + "</p>"); if (!has && !old) h += '<p class="hint">Noch niemand eingetragen.</p>';
    h += '<div class="acts">' + reach(has && e.contact_email || old, has && e.contact_phone || old) + '<button class="btn' + (has || old ? " quiet" : "") + '" data-a="who">' + (has || !store.fields && old ? "Ändern" : store.fields ? "Person eintragen" : "Eintragen") + "</button></div>";
    if (has && (pd(e.last_contact) || e.contact_note)) h += '<p class="talk">' + (pd(e.last_contact) ? "<i>Zuletzt " + fmt(e.last_contact) + "</i>" : "") + esc(e.contact_note) + "</p>";
    var also = has ? mates(e).filter(function (x) { return !x.archived; }) : []; if (also.length) h += '<p class="hint">Auch bei: ' + also.map(function (x) { return '<button class="link" data-id="' + esc(x.id) + '">' + esc(x.name) + "</button>"; }).join(", ") + "</p>";
    return h + "</section>";
  }
  function way(e) {
    var l = steps(e), nx = l.find(function (x) { return x.n >= 0; }); if (!l.length) return '<p class="hint">Noch keine Daten eingetragen.</p>';
    return '<ol class="way">' + l.map(function (x) { return '<li class="' + (x.n < 0 ? "gone" : x === nx ? "cur" : "") + '"><span>' + x.label + "</span><b>" + fmt(x.date) + "</b><i>" + (x.n < 0 ? "vorbei" : inDays(x.n)) + "</i></li>"; }).join("") + "</ol>";
  }
  // Kalenderdatei: jeder Termin ein ganzer Tag, bei der Bewerbungsfrist eine Erinnerung sieben Tage vorher
  function ics(e) {
    function T(s) { return String(s).replace(/([\\,;])/g, "\\$1").replace(/\r?\n/g, "\\n"); } function D(s) { return s.replace(/-/g, ""); }
    // Zeilen höchstens 75 Bytes, so verlangt es das Format
    function fold(s) { var o = "", n = 0; Array.from(s).forEach(function (c) { var b = new TextEncoder().encode(c).length; if (n + b > 73) { o += "\r\n "; n = 1; } o += c; n += b; }); return o; }
    var l = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Windrose//DE"], stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, "");
    function ev(k, t, a, b, al) { l.push("BEGIN:VEVENT", "UID:" + e.id + "-" + k + "@windrose", "DTSTAMP:" + stamp, "DTSTART;VALUE=DATE:" + D(a), "DTEND;VALUE=DATE:" + D(iso(add(pd(b), 1))), "SUMMARY:" + T(t + ": " + e.name), "LOCATION:" + T(place(e))); if (al) l.push("BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + T(t + ": " + e.name), "TRIGGER:-P7D", "END:VALARM"); l.push("END:VEVENT"); }
    steps(e).forEach(function (x) { if (x.k === "event_start") ev("markt", "Markt", e.event_start, pd(e.event_end) ? e.event_end : e.event_start); else ev(x.k, x.label, x.date, x.date, x.k === "deadline"); });
    if (pd(e.visit_start)) ev("vorort", "Vor Ort", e.visit_start, pd(e.visit_end) ? e.visit_end : e.visit_start); l.push("END:VCALENDAR", ""); return l.map(fold).join("\r\n");
  }

  // ---------- Anhänge ----------
  var files = { id: null, list: null, error: "", at: 0 }, fileSeq = 0;
  async function loadFiles(id) {
    var my = ++fileSeq; if (files.id !== id) files = { id: id, list: null, error: "", at: 0 };
    try { var l = await store.files(id); if (my !== fileSeq) return; files = { id: id, list: l, error: "", at: Date.now() }; } catch (x) { if (my !== fileSeq) return; files.error = x.message; }
    var b = $("#files"); if (b && S.sel === id) b.innerHTML = fileList();
  }
  function fileList() {
    if (files.error) return '<p class="hint">' + esc(files.error) + "</p>"; if (!files.list) return '<p class="hint">Wird geladen</p>'; if (!files.list.length) return '<p class="hint">Noch keine Anhänge.</p>';
    return files.list.map(function (f) { return '<div class="att">' + (safe(f.url) || /^blob:/.test(f.url) ? '<a href="' + esc(f.url) + '" target="_blank" rel="noopener">' + esc(f.filename) + "</a>" : "<span>" + esc(f.filename) + "</span>") + '<button class="link" data-a="rmfile" data-f="' + esc(f.id) + '" aria-label="' + esc(f.filename) + ' löschen">Löschen</button></div>'; }).join("");
  }
  function upload(f) {
    var id = S.sel; if (!f || !id) return Promise.resolve();
    if (!/^(application\/pdf|image\/(png|jpeg|gif|webp))$/.test(f.type)) { toast("Nur PDF und Bilder (PNG, JPG, GIF, WebP)."); return Promise.resolve(); }
    if (f.size > 10 * 1024 * 1024) { toast("Die Datei ist grösser als 10 MB."); return Promise.resolve(); }
    toast("Wird hochgeladen"); return work(async function () { await store.addFile(id, f); toast("Datei angehängt."); await loadFiles(id); });
  }

  function detail(id, keep, line) {
    var e = get(id); if (!e) return; var box = $("#detail"), other = box.of && box.of !== id ? leaveBox() : (gather(), null), d = settle(e); S.sel = id;
    var n = days(e.deadline), s = status(e), raw = SO.normStatus(e), t = dates(e), l = safe(e.link), w = safe(e.website), c = SO.costs(e), track = ["offen", "beworben", "wartet"], res = results(), cur = res.indexOf(raw) >= 0 ? 3 : track.indexOf(raw), top = box.scrollTop;
    // Angefangene Eingaben und der Fokus bleiben, wenn die andere Person gerade etwas ändert.
    var act = keep && box.contains(document.activeElement) ? document.activeElement : null, hold = act && (act.id ? "#" + act.id : act.dataset.st ? '[data-st="' + act.dataset.st + '"]' : act.dataset.a ? '[data-a="' + act.dataset.a + '"]' : ""), caret = act && act.id === "note" ? [act.selectionStart, act.selectionEnd] : null;
    var next = { offen: "Als Nächstes: bewerben", beworben: "Als Nächstes: auf Antwort warten", wartet: "Als Nächstes: Antwort eintragen", warteliste: "Als Nächstes: nachfragen, ob ein Platz frei wird", zugesagt: "Ihr seid dabei", abgesagt: "Dieses Mal nicht" }[raw];
    var nx = s === "offen" || s === "verpasst" || s === "abgesagt" ? null : steps(e).find(function (x) { return x.k !== "deadline" && x.n >= 0; }), q = hasPos(e) ? encodeURIComponent(e.lat + "," + e.lng) : "";
    // Die Linie zeigt, wie weit es ist: nach der Bewerbung läuft sie bis zum nächsten Schritt.
    var p1 = cur > 0 ? 1 : 0, was = keep && box.of === id ? box.raw : raw, p0 = keep ? box.p : p1; box.of = id; box.called = e.name; box.sig = sig(e); box.was = { note: pick(e, PART.note), visit: pick(e, PART.visit) }; box.raw = raw; box.p = p1;
    box.innerHTML = '<div class="shead"><span>' + kind(e, 16) + CATS[SO.normCat(e)] + (e.is_suggestion ? ", Vorschlag" : "") + (e.archived ? ", im Archiv" : "") + '</span><button class="btn sq close" data-close aria-label="Schliessen">' + icon("x") + "</button></div>" +
      '<div class="sbody"><h2>' + esc(e.name) + '</h2><p class="where">' + esc([place(e), t].filter(Boolean).join(", ")) + "</p>" +
      '<div class="duebox s-' + s + " " + level(e) + (s === "verpasst" ? " late" : "") + '">' + (nx ? '<span class="k">' + nx.label + "</span><strong>" + fmt(nx.date) + "</strong><em>" + inDays(nx.n) + "</em>" : '<span class="k">Bewerben bis</span><strong>' + esc(due(e)) + "</strong>") + (!nx && n !== null ? "<em>" + (s === "verpasst" ? warn() : warn(e)) + (s === "offen" || n >= 0 ? inDays(n) : "Frist vorbei, " + ST[s].toLowerCase()) + "</em>" : "") + (!nx && n !== null && e.deadline_text ? "<em>" + esc(plain(e.deadline_text)) + "</em>" : "") + "</div>" +
      (l || w ? '<div class="two links">' + (l ? '<a class="btn main" href="' + esc(l) + '" target="_blank" rel="noopener">' + (store.fields ? "Anmeldeformular" : "Zur Anmeldung") + "</a>" : "") + (w ? '<a class="btn" href="' + esc(w) + '" target="_blank" rel="noopener">Webseite</a>' : "") + "</div>" : "") +
      (e.is_suggestion && !e.archived ? '<div class="two"><button class="btn main" data-a="adopt">Übernehmen</button><button class="btn" data-a="archive">Verwerfen</button></div>' : "") +
      '<section><h3>Bewerbung</h3><p class="hint' + (raw === "zugesagt" ? ' dabei">' + LOGO : '">') + next + '</p><div class="track"><i class="run" style="transform:scaleX(' + p1 + ')"></i>' + track.map(function (x, i) { return '<button data-st="' + x + '" aria-pressed="' + (raw === x) + '" class="s-' + x + (cur > i ? " past" : "") + '">' + glyph(x) + "<span>" + ST[x] + "</span></button>"; }).join("") + '</div><div class="res"><span class="k">Ergebnis</span><div class="n' + res.length + '">' + res.map(function (x) { return '<button class="btn" data-st="' + x + '" aria-pressed="' + (raw === x) + '">' + glyph(x) + ST[x] + "</button>"; }).join("") + "</div></div></section>" +
      '<section><h3>Was ansteht</h3>' + way(e) + '<div class="acts">' + (steps(e).length || pd(e.visit_start) ? '<button class="btn" data-a="ics">In meinen Kalender</button>' : "") + '<button class="btn quiet" data-a="edit">Daten ändern</button></div></section>' + person(e) +
      '<section class="visit"><h3>Besuch planen</h3><p class="hint">' + (e.visit_start ? "Im Kalender markiert." : "Wann seid ihr vor Ort?") + "</p>" + (d.visit && d.visit.clash ? twoOf("visit", e) : "") + '<div class="two"><label>Von<input type="date" id="v1" value="' + esc(e.visit_start || e.event_start) + '"></label><label>Bis<input type="date" id="v2" value="' + esc(e.visit_end || e.visit_start || e.event_end || e.event_start) + '"></label></div>' + open1(d.visit) + '<div class="acts">' + (d.visit && d.visit.clash ? "" : '<button class="btn" data-a="visit">Besuch speichern</button>') + (e.visit_start ? '<button class="btn quiet" data-a="novisit">Plan entfernen</button>' : "") + "</div></section>" +
      "<section><h3>Kosten</h3>" + (c.length ? '<table class="costs">' + c.map(function (x) { return "<tr><td>" + esc(x[0]) + "</td><td>" + esc(money(x[1], curOf(e))) + "</td></tr>"; }).join("") + "<tr><th>Zusammen</th><th>" + esc(money(sum(c), curOf(e))) + "</th></tr></table>" : "") + (e.cost ? '<p class="hint">' + (c.length ? "Früher notiert: " : "") + esc(e.cost) + "</p>" : c.length ? "" : '<p class="hint">Noch nichts eingetragen.</p>') + '<div class="acts"><button class="btn" data-a="cost">' + (c.length || !store.fields && e.cost ? "Kosten ändern" : store.fields ? "Kosten aufteilen" : "Kosten eintragen") + "</button></div></section>" +
      "<section><h3>Notiz</h3>" + (d.note && d.note.clash ? twoOf("note", e) : "") + '<textarea id="note" rows="4" aria-label="Notiz" placeholder="Einschätzung, Rückmeldung, nächste Schritte">\n' + esc(e.note) + "</textarea>" + open1(d.note) + (d.note && d.note.clash ? "" : '<div class="acts"><button class="btn" data-a="note">Notiz speichern</button></div>') + "</section>" +
      "<section><h3>Angaben</h3><dl>" + (t ? kv("Termin", esc(t)) : "") + (place(e) ? kv("Ort", esc(place(e))) : "") + kv("Koordinaten", (hasPos(e) ? Number(e.lat).toFixed(4) + ", " + Number(e.lng).toFixed(4) : "fehlen") + ' <button class="link" data-a="pos">Position ändern</button>') + (e.link && !l ? kv("Link", esc(e.link)) : "") + (e.source ? kv("Quelle", linked(e.source)) : "") + "</dl>" +
      (q ? '<div class="acts"><a class="btn" href="https://maps.google.com/?q=' + q + '" target="_blank" rel="noopener">Google Maps</a><a class="btn" href="https://maps.apple.com/?ll=' + q + "&amp;q=" + encodeURIComponent(e.name || "Ort") + '" target="_blank" rel="noopener">Apple Maps</a></div>' : "") + "</section>" +
      '<section><h3>Anhänge</h3><p class="hint">PDF und Bilder bis 10 MB.' + (store.isDemo() ? " In der Demo bleiben sie nur bis zum Neuladen." : "") + '</p><div id="files">' + (files.id === id ? fileList() : '<p class="hint">Wird geladen</p>') + '</div><div class="acts"><label class="btn file">Datei wählen<input type="file" id="file" accept="application/pdf,image/png,image/jpeg,image/gif,image/webp"></label></div></section>' +
      '<div class="foot"><button class="btn" data-a="edit">Bearbeiten</button>' + (e.is_suggestion && !e.archived ? "" : '<button class="btn" data-a="archive">' + (e.archived ? "Wiederherstellen" : "Archivieren") + "</button>") + (e.is_suggestion ? "" : '<button class="btn" data-a="again">Fürs nächste Jahr übernehmen</button>') + '<button class="btn quiet del" data-a="del">Löschen</button></div></div>';
    if (d.note) $("#note").value = d.note.text; if (d.visit) { $("#v1").value = d.visit.val.visit_start; $("#v2").value = d.visit.val.visit_end; }
    if (keep) { blanks(box); box.scrollTop = top; var f = hold && $(hold, box); if (f) { f.focus({ preventScroll: true }); if (caret) f.setSelectionRange(caret[0], caret[1]); } mark(); if (was !== raw) stepped(raw, p0, p1); }
    else { blanks(box); open("detail", line); mark(); map.show(e); loadFiles(id); if (other) remind(other); }
  }
  function open1(x) { return x && !x.clash ? '<p class="hint">Noch nicht gespeichert.</p>' : ""; }
  // Woraus der Eintrag gezeichnet ist. Bleibt das gleich, wird er nicht neu gezeichnet: Schreibmarke und Tastatur bleiben, wo sie sind.
  function sig(e) { return JSON.stringify([e, store.fields, iso(TODAY), mates(e).map(function (x) { return [x.id, x.name, x.archived]; })]); }
  function hasPos(e) { return SO.hasPos(e); }
  function blanks(box) { $$("input[type=date]", box).forEach(function (i) { i.classList.toggle("nil", !i.value); }); }

  // ============================================================================
  //  Formular: Name, Ort und Frist genügen, der Rest ist aufklappbar
  // ============================================================================
  var PF = [["contact_role", "Aufgabe", "text"], ["organiser", "Veranstalter", "text"], ["contact_email", "Mail", "email"], ["contact_phone", "Telefon", "tel"], ["contact_lang", "Sprache", "text"], ["last_contact", "Zuletzt gesprochen", "date"]];
  function people() { var by = {}; data().forEach(function (e) { if (who(e) && !by[who(e)]) by[who(e)] = e; }); return Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return L(a.contact_name, b.contact_name); }); }
  function form(e) {
    var F = store.fields, v = function (k) { return e && e[k] !== null && e[k] !== undefined ? esc(e[k]) : ""; }, c = e ? SO.costs(e) : [];
    function inp(k, label, type, cls) { return "<label" + (cls ? ' class="' + cls + '"' : "") + ">" + label + '<input id="f-' + k + '" type="' + (type || "text") + '"' + (type === "url" ? ' placeholder="https://"' : "") + ' value="' + v(k) + '"></label>'; }
    S.edit = e ? e.id : null; S.entry = e || null; S.tried = null; S.first = null; S.carried = null; S.no++; S.dirty = false; S.auto = !e || !e.city && !e.country; geoSeq++;
    $("#form").setAttribute("aria-label", e ? "Eintrag bearbeiten" : "Neuer Eintrag");
    $("#form").innerHTML = '<div class="shead"><span>' + (e ? "Eintrag bearbeiten" : "Neuer Eintrag") + '</span><button class="btn sq close" data-close aria-label="Schliessen">' + icon("x") + '</button></div><form class="sbody" novalidate>' +
      '<label class="big">Name<input id="f-name" placeholder="Wie heisst der Markt?" value="' + v("name") + '"></label>' +
      '<fieldset class="kinds"><legend>Art</legend>' + Object.keys(CATS).map(function (k) { return '<label><input type="radio" name="cat" value="' + k + '"' + ((e ? SO.normCat(e) : "markt") === k ? " checked" : "") + "><span>" + svg(KIND[k], 18, "kind") + CATS[k] + "</span></label>"; }).join("") + "</fieldset>" +
      '<label for="f-where">Ort</label><div class="wrow"><input id="f-where" autocomplete="off" enterkeyhint="search" placeholder="Stadt, Adresse oder Karten-Link"><button type="button" class="btn" data-a="geo">Suchen</button></div><div class="hits" hidden></div><p class="hint pos" role="status"></p><button type="button" class="btn" data-a="pick">' + icon("pin", 18) + "Auf Karte wählen</button>" +
      inp("deadline", "Bewerben bis", "date") +
      "<details" + (e ? " open" : "") + '><summary>Mehr Angaben</summary><div class="fgrid"><label>Status<select id="f-status">' + ["offen", "beworben", "wartet"].concat(results()).map(function (s) { return '<option value="' + s + '"' + (e && SO.normStatus(e) === s ? " selected" : "") + ">" + ST[s] + "</option>"; }).join("") + "</select></label>" + inp("deadline_text", "Notiz zur Frist") +
      inp("event_start", "Termin von", "date") + inp("event_end", "Termin bis", "date") + inp("dates_text", "Termin als Text", "text", "wide") + (F ? inp("answer_by", "Antwort bis", "date") + inp("pay_by", "Zahlen bis", "date") + inp("setup_at", "Aufbau", "date") + inp("website", "Webseite", "url") : "") + inp("link", F ? "Anmeldeformular" : "Link zur Anmeldung", "url", F ? "" : "wide") +
      inp("city", "Stadt") + inp("country", "Land") + inp("lat", "Breitengrad") + inp("lng", "Längengrad") + (F ? "" : inp("contact", "Kontakt") + inp("cost", "Kosten")) + '<label class="wide">Notiz<textarea id="f-note" rows="3">' + v("note") + "</textarea></label></div></details>" +
      (F ? '<details class="pform"' + (e && (e.contact_name || e.contact_email || e.contact) ? " open" : "") + '><summary>Kontaktperson</summary><div class="fgrid"><label class="wide">Name<input id="f-contact_name" list="people" autocomplete="off" value="' + v("contact_name") + '"><datalist id="people">' + people().map(function (p) { return '<option value="' + esc(p.contact_name) + '">' + esc(p.organiser) + "</option>"; }).join("") + "</datalist></label>" + PF.map(function (f) { return inp(f[0], f[1], f[2]); }).join("") + '<label class="wide">Abgemacht<textarea id="f-contact_note" rows="2">' + v("contact_note") + "</textarea></label>" + (e && e.contact ? inp("contact", "Früher notiert", "text", "wide") : "") + "</div></details>" +
        '<details class="cform"' + (e && (c.length || e.cost) ? " open" : "") + '><summary>Kosten</summary>' + (e && e.cost ? inp("cost", "Früher notiert") : "") + '<label>Währung<select id="f-currency">' + CUR.concat(!curOf(e) || CUR.indexOf(curOf(e)) >= 0 ? [] : [curOf(e)]).map(function (x) { return "<option" + (x === (curOf(e) || "CHF") ? " selected" : "") + ">" + esc(x) + "</option>"; }).join("") + '</select></label><div class="crows"></div><button type="button" class="btn quiet" data-a="crow">' + icon("plus", 18) + 'Posten dazu</button><p class="csum"></p></details>' : "") +
      '<p class="err" role="alert" hidden></p><div class="foot"><button class="btn main">Speichern</button><button type="button" class="btn quiet" data-close>Abbrechen</button></div></form>';
    if (F) { (c.length ? c : [["Standgebühr", ""], ["Strom", ""], ["Kaution", ""]]).forEach(crow); csum(); } pos(); blanks($("#form")); S.base = read();
  }
  function crow(c) { $("#form .crows").insertAdjacentHTML("beforeend", '<div class="crow"><input aria-label="Posten" value="' + esc(c[0]) + '"><input aria-label="Betrag" inputmode="decimal" value="' + esc(SO.amountText(c[1])) + '"></div>'); }
  function num(s) { s = String(s).trim().replace(/[\u2019'\s]/g, "").replace(",", "."); return /^[+-]?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN; }
  function costs() { return $$("#form .crow").map(function (r) { var i = $$("input", r); return [i[0].value.trim() || "Weiteres", i[1].value.trim() ? SO.amount(i[1].value) : null]; }).filter(function (c) { return c[1] !== null; }); }
  function csum() { var c = costs().filter(function (x) { return !isNaN(x[1]); }); $("#form .csum").textContent = c.length ? "Zusammen " + money(sum(c), $("#f-currency").value) : ""; }
  function fv(k) { return $("#f-" + k); }
  function spot() { var a = num(fv("lat").value), b = num(fv("lng").value); return isNaN(a) || isNaN(b) || Math.abs(a) > 90 || Math.abs(b) > 180 ? null : [a, b]; }
  function pos(text) { var p = spot(); $(".pos").textContent = text || (!p ? "Noch keine Position." : [[fv("city").value, fv("country").value].filter(Boolean).join(", "), p[0].toFixed(4) + ", " + p[1].toFixed(4)].filter(Boolean).join(" · ")); }
  function fail(text, k) { var er = $("#form .err"); er.hidden = !text; er.textContent = text; var i = text && k && fv(k); if (i) { var d = i.closest("details"); if (d) d.open = true; i.focus(); } return !text; }
  function web(t) { t = String(t).trim(); return t && !/^[a-z][a-z0-9+.-]*:/i.test(t) && /^[^\s\/]+\.[a-z]{2,}/i.test(t) ? "https://" + t : t; }

  // Alles im Formular, so wie es dasteht. Der Vergleich mit dem Stand beim Öffnen (S.base) sagt, was hier wirklich geändert wurde.
  function read() {
    var p = {}, k = $('#form [name="cat"]:checked'); $$('#form [id^="f-"]').forEach(function (i) { var n = i.id.slice(2); if (n !== "where") p[n] = i.value.trim(); }); p.category = k ? k.value : "markt";
    p.cost_items = JSON.stringify($$("#form .crow").map(function (r) { return $$("input", r).map(function (i) { return i.value.trim(); }); }).filter(function (c) { return c[1]; })); return p;
  }
  function edited(now, then) { return Object.keys(now).filter(function (k) { return !SO.same(now[k], then[k]); }); }
  // Passt der alte Text nicht mehr zum neuen Termin, geht er weg (und kommt mit dem alten Termin wieder).
  function oldText() {
    var t = fv("dates_text"), was = S.base.dates_text, a = fv("event_start").value, moved = a !== S.base.event_start || fv("event_end").value !== S.base.event_end; if (!was) return;
    if (moved && a && t.value.trim() === was) { t.value = ""; t.placeholder = "vorher: " + was; } else if (!moved && !t.value) { t.value = was; t.placeholder = ""; }
  }

  async function save() {
    if (S.saving) return; var raw = read(), p = Object.assign({}, raw), at = spot(), bad = costs().find(function (c) { return isNaN(c[1]); }), id = S.edit, no = S.no, saved = null, mine;
    if (!p.name) return fail("Bitte einen Namen eingeben.", "name"); if (!at) return fail("Position fehlt: Ort suchen oder auf der Karte wählen.", "where");
    if (p.event_start && p.event_end && p.event_end < p.event_start) return fail("Termin bis liegt vor Termin von.", "event_end");
    var u = ["website", "link"].find(function (k) { if (k in p) p[k] = web(p[k]); return p[k] && !safe(p[k]); }); if (u) return fail("Diese Internetadresse stimmt nicht: " + p[u], u); if (bad) return fail("Der Betrag bei «" + bad[0] + "» ist keine Zahl.");
    fail(""); p.lat = at[0]; p.lng = at[1]; if (store.fields) { p.cost_items = costs(); if (!p.cost_items.length && p.currency === (curOf(S.entry) || "CHF")) p.currency = S.entry && S.entry.currency || ""; } else delete p.cost_items; // ohne Beträge keine Währung erfinden
    // Beim Ändern geht nur weg, was hier geändert wurde. Was die andere Person in einem anderen Feld getan hat, bleibt.
    if (id) { mine = edited(raw, S.base); [["cost_items", "currency"], ["lat", "lng"], ["lng", "lat"]].forEach(function (x) { if (mine.indexOf(x[0]) >= 0) mine.push(x[1]); }); Object.keys(p).forEach(function (k) { if (mine.indexOf(k) < 0) delete p[k]; }); p = SO.clean(p, store.fields); }
    var b = $("#form .btn.main"), sent = S.tried; S.saving = true; b.disabled = true; while (busy) await running; begin();
    try { saved = !id ? await store.create(p, "form " + no) : Object.keys(p).length ? (S.tried = Object.assign({}, sent, p), await write(id, p, pick(S.entry, Object.keys(p)), sent)) : get(id) || await write(id, p, {}); }
    catch (x) {
      if (x.sent && S.no === no) S.first = raw; // so ging das neue Formular hinaus, ohne dass eine Antwort kam
      if (S.no !== no) await trouble(x); else if (x.gone) gone();
      // Der neue Eintrag war doch angekommen, und die andere Person hat ihn schon geändert: ab hier ist es eine Änderung.
      else if (x.conflict && x.row) { S.edit = x.row.id; S.entry = x.row; S.base = S.first || S.base; S.tried = null; $("#form .shead span").textContent = "Eintrag bearbeiten"; clash(x.keys); }
      else if (x.conflict && x.keys) clash(x.keys); else fail(x.message || "Speichern ging nicht.");
    }
    finally { S.saving = false; b.disabled = false; finish(); }
    if (!saved) return; if (S.no !== no) return toast("Gespeichert.");
    // Ab jetzt ist es ein bestehender Eintrag, auch wenn das Formular offen bleibt: nie ein zweiter.
    var more = edited(read(), raw).length; S.edit = saved.id; S.entry = saved; S.base = raw; S.tried = null; if (S.sheet !== "form") return toast("Gespeichert.");
    if (more) { S.dirty = true; if ($("#form .clash")) $("#form .clash").remove(); $("#form .shead span").textContent = "Eintrag bearbeiten"; return toast("Gespeichert. Was du währenddessen getippt hast, ist noch offen."); }
    // Die angefangene Notiz ist nur dann gespeichert, wenn sie ins Formular mitging. Bei zwei Fassungen bleibt sie offen.
    if (S.carried) { gather(); if (drafts[S.carried]) delete drafts[S.carried].note; $("#detail").of = null; S.carried = null; }
    S.dirty = false; if (!id && S.pool !== "aktiv") { S.pool = "aktiv"; } render(); if (!get(saved.id)) { hide(); return toast("Gespeichert."); } detail(saved.id); sameElsewhere(get(saved.id));
  }
  // Dieselbe Person bei mehreren Märkten: neue Nummer oder Mail auf Wunsch überall eintragen
  function sameElsewhere(e) {
    var K = ["contact_role", "organiser", "contact_email", "contact_phone", "contact_lang"], l = store.fields && e ? mates(e).filter(function (x) { return K.some(function (k) { return (x[k] || "") !== (e[k] || ""); }); }) : [];
    if (!l.length) return toast("Gespeichert.");
    toast("Gespeichert.", { label: "Person auch bei " + many(l.length, "anderem", "anderen") + " ändern", run: function () { var p = {}, not = []; K.forEach(function (k) { p[k] = e[k] || ""; }); work(async function () {
      for (var i = 0; i < l.length; i++) { try { await write(l[i].id, p, pick(l[i], K)); } catch (x) { if (!x.conflict && !x.gone) throw x; if (x.conflict) not.push(l[i].name); } }
      toast(not.length ? "Nicht geändert, weil die andere Person dort eben etwas eingetragen hat: " + not.join(", ") + "." : "Überall geändert.");
    }, true); } });
  }
  // Dieselben Felder gleichzeitig geändert: beide Fassungen zeigen und fragen
  function told(k, v) { if (k === "category") return CATS[v] || ""; if (k === "status") return ST[v] || ""; if (k === "cost_items") return SO.costs({ cost_items: v }).map(function (c) { return c[0] + " " + money(c[1], fv("currency") && fv("currency").value); }).join(", "); return pd(v) ? fmt(v) : String(v === null || v === undefined ? "" : v); }
  function labelOf(k) { if (k === "category") return "Art"; if (k === "cost_items") return "Kosten"; var l = fv(k) && fv(k).closest("label"); return l ? l.firstChild.textContent : k; }
  function notice(h) { var c = $("#form .clash"); if (c) c.remove(); $("#form .sbody").insertAdjacentHTML("afterbegin", '<div class="clash" role="alert">' + h + "</div>"); $("#form").scrollTop = 0; c = $("#form .clash .btn"); if (c) c.focus(); }
  function clash(keys) {
    var e = get(S.edit), raw = read(); S.seen = e; S.keys = keys = keys || []; // seen: diese Fassung steht jetzt vor der Person, nur auf sie gilt die Antwort
    if (e) [["lat", "lng"], ["lng", "lat"]].forEach(function (x) { if (keys.indexOf(x[0]) >= 0 && keys.indexOf(x[1]) < 0) keys.push(x[1]); });
    notice("<b>Gleichzeitig geändert</b><p>Die andere Person hat eben dasselbe geändert. Deine Eingaben sind noch da, aber nicht gespeichert.</p>" + (e ? '<dl class="vs">' + keys.map(function (k) { return "<dt>" + esc(labelOf(k)) + "</dt><dd><i>Von dir</i> " + (esc(told(k, k === "cost_items" ? costs() : raw[k])) || "(leer)") + "</dd><dd><i>Andere</i> " + (esc(told(k, e[k])) || "(leer)") + "</dd>"; }).join("") + "</dl>" : "") +
      '<div class="acts"><button type="button" class="btn main" data-a="force">Meine speichern</button><button type="button" class="btn" data-a="reload">Andere behalten</button></div>');
  }
  function gone() { S.edit = null; S.entry = null; S.tried = null; S.no++; S.dirty = true; $("#form .shead span").textContent = "Neuer Eintrag"; notice("<b>Dieser Eintrag wurde gelöscht</b><p>Die andere Person hat ihn eben gelöscht. Deine Eingaben sind noch da: Speichern legt ihn neu an.</p>"); }
  // Den neuen Stand ins Formular holen, die eigenen Eingaben in den anderen Feldern bleiben
  function rebase(e, not) {
    var raw = read(), mine = edited(raw, S.base).filter(function (k) { return not.indexOf(k) < 0; }), carried = S.carried; form(e); S.carried = carried; S.dirty = mine.length > 0;
    mine.forEach(function (k) { if (k !== "category" && k !== "cost_items" && !fv(k)) return; // dieses Feld gibt es im neuen Stand nicht mehr
      if (k === "category") $('#form [name="cat"][value="' + raw[k] + '"]').checked = true; else if (k === "cost_items") { $("#form .crows").textContent = ""; JSON.parse(raw[k]).forEach(function (c) { crow(["", ""]); var i = $$("#form .crow:last-child input"); i[0].value = c[0]; i[1].value = c[1]; }); } else fv(k).value = raw[k]; });
    if (mine.length) { if (store.fields) csum(); pos(); blanks($("#form")); } return mine.length;
  }

  // ---------- Ortssuche: Nominatim von OpenStreetMap, höchstens eine Anfrage je Sekunde, nur auf Knopf oder Enter ----------
  var GEO = "https://nominatim.openstreetmap.org", geoLast = 0, geoCache = {}, geoSeq = 0;
  async function ask(path, my) {
    if (geoCache[path]) return geoCache[path]; var t = Math.max(0, geoLast + 1200 - Date.now()); geoLast = Date.now() + t; if (t) await new Promise(function (r) { setTimeout(r, t); }); if (my !== geoSeq) return null;
    var c = new AbortController(), k = setTimeout(function () { c.abort(); }, 10000);
    try { var r = await fetch(GEO + path + "&format=json&addressdetails=1&accept-language=de", { signal: c.signal, headers: { Accept: "application/json" } }); if (!r.ok) throw new Error("Suche " + r.status); return (geoCache[path] = await r.json()); } finally { clearTimeout(k); }
  }
  function town(a) { a = a || {}; return a.city || a.town || a.village || a.municipality || a.county || ""; }
  function setPos(a, b, city, country) {
    fv("lat").value = (+a).toFixed(5); fv("lng").value = (+b).toFixed(5); S.dirty = true; $(".hits").hidden = true;
    if (city !== undefined) { fv("city").value = city; fv("country").value = country; S.auto = true; return pos(); } pos();
    if (!S.auto) return; var my = ++geoSeq; // Stadt und Land nur füllen, wenn sie niemand von Hand geschrieben hat
    ask("/reverse?zoom=12&lat=" + (+a).toFixed(5) + "&lon=" + (+b).toFixed(5), my).then(function (r) { if (!r || my !== geoSeq || !S.auto) return; fv("city").value = town(r.address); fv("country").value = (r.address || {}).country || ""; pos(); }).catch(function () { /* von Hand eintragen geht immer */ });
  }
  var coords = SO.coords;
  async function geo() {
    var t = fv("where").value.trim(), m = coords(t), h = $(".hits"), my; if (/goo\.gl|apple\.co\//i.test(t)) return pos("Kurzlink: bitte im Browser öffnen und die lange Adresse einfügen.");
    if (m) return setPos(m[1], m[2]); if (/^https?:/i.test(t)) return pos("In diesem Link stehen keine Koordinaten."); if (t.length < 3) return pos("Bitte mindestens drei Buchstaben eingeben.");
    my = ++geoSeq; pos("Wird gesucht");
    try { var r = await ask("/search?limit=5&q=" + encodeURIComponent(t), my); if (!r || my !== geoSeq) return; pos(); h.hidden = false; h.hits = r; h.innerHTML = r.length ? r.map(function (x, i) { return '<button type="button" data-hit="' + i + '">' + esc(x.display_name) + "</button>"; }).join("") : "<p>Kein Treffer. Anders schreiben oder auf der Karte wählen.</p>"; }
    catch (e) { if (my === geoSeq) pos("Die Ortssuche antwortet gerade nicht. Auf der Karte wählen geht."); }
  }

  // ============================================================================
  //  Anmeldung, Konto, keine Verbindung
  // ============================================================================
  function acct(on) {
    var m = $(".amenu"); if (!m) return; m.hidden = !on; $("[data-acct]").setAttribute("aria-expanded", !!on); if (!on) return;
    m.innerHTML = store.isDemo() ? "<p>Erfundene Beispiele. Änderungen bleiben nur in diesem Browser.</p><button data-reset-demo>Demo zurücksetzen</button>" : "<p>Angemeldet als</p><strong>" + esc(store.user && store.user.email) + "</strong><p>Stand " + esc(since(store.at)) + "</p><button data-logout>Abmelden</button>"; $("button", m).focus();
  }
  var mailTo = "", badLink = /error_description=|error_code=/.test(location.hash);
  function gate(k, note) {
    var g = $("#gate"), code = (window.STANDORT_CONFIG || {}).emailCode === true, at = swinging(); acct(false); if ($("#load")) $("#load").remove(); if (at >= 0) S.swing = at;
    if (!k) { g.hidden = true; g.innerHTML = ""; $("#app").hidden = false; return; }
    if (S.sheet) hide(); $("#app").hidden = true; g.hidden = false; g.className = "gate";
    var T = { mail: ["Anmelden", "Du bekommst einen Anmelde-Link per E-Mail. Öffne ihn auf diesem Gerät. Nur freigeschaltete Adressen haben Zugriff."], sent: ["Schau in dein Postfach", "Der Anmelde-Link ist unterwegs an " + mailTo + ". Öffne die Mail auf diesem Gerät, dann bist du angemeldet."],
      off: ["Keine Verbindung", "Der Server antwortet nicht. Bitte die Internetverbindung prüfen und noch einmal versuchen."], config: ["Konfiguration fehlerhaft", "Die Datei config.js fehlt oder ist unvollständig."] }[k];
    g.innerHTML = '<div class="big">' + LOGO + "<b>Windrose</b><p>Märkte, Festivals und Messen: Fristen, Orte, Zusagen.</p></div><form novalidate data-k=\"" + k + '"><h1>' + T[0] + "</h1><p>" + esc(T[1]) + "</p>" +
      (k === "mail" ? '<label>E-Mail<input id="g-mail" type="email" inputmode="email" autocomplete="email" value="' + esc(mailTo) + '"></label>' : k === "sent" && code ? '<label>Oder Code aus der Mail<input id="g-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6"></label>' : "") + '<p class="err" role="alert"' + (note ? "" : " hidden") + ">" + esc(note) + "</p>" +
      (k === "mail" ? '<button class="btn main">Anmelde-Link senden</button>' : k === "sent" ? (code ? '<button class="btn main">Anmelden</button>' : "") + '<button type="button" class="btn" data-gate="mail">Andere E-Mail</button>' : '<button type="button" class="btn main" data-reload>Erneut versuchen</button>') + "</form>"; ($("input", g) || $("button", g)).focus(); swing($(".nd", g), at);
  }
  async function signIn(f) {
    var er = $(".err", f), b = $(".btn.main", f), k = f.dataset.k, v = k === "mail" ? $("#g-mail").value.trim().toLowerCase() : k === "sent" && $("#g-code") ? $("#g-code").value.trim() : ""; if (!b || k !== "mail" && k !== "sent") return;
    function say(t) { er.hidden = !t; er.textContent = t; } if (k === "mail" && !/^\S+@\S+\.\S+$/.test(v)) return say("Bitte eine gültige E-Mail-Adresse eingeben."); if (k === "sent" && !v) return say("Bitte den Code eingeben.");
    say(""); b.disabled = true; try { if (k === "mail") { await store.sendOtp(v); mailTo = v; gate("sent"); } else await store.verifyOtp(mailTo, v); } catch (x) { say(x.message || "Das ging nicht."); } finally { b.disabled = false; }
  }
  function showApp() { if (store.isDemo() || store.online) cleanAddress(); if ($("#app").hidden || !$("#gate").hidden) { S.swing = -1; gate(""); go(S.view); swing($(".brand .nd"), S.swing); opening(); } }
  // Nach dem Anmelde-Link steht der Schlüssel in der Adresse: weg damit, aber erst, wenn die Anmeldung ihn gelesen hat.
  function cleanAddress() { if (/access_token=|refresh_token=|error_description=/.test(location.hash)) history.replaceState(null, "", location.pathname + location.search); }
  function onAuth() {
    if (store.isDemo()) return; if (store.user) { if (store.at) showApp(); return; }
    var no = store.notAllowed; store.notAllowed = false; drafts = {}; own = []; $("#detail").of = null; $("#toasts").replaceChildren(); ["#detail", "#form", "#start", ".rows", ".calbody"].forEach(function (q) { $(q).innerHTML = ""; }); map.pins([]); if (no || $("#gate").hidden || $("#gate form").dataset.k === "off") { gate("mail", no ? "Diese E-Mail ist nicht freigeschaltet." : badLink ? "Dieser Anmelde-Link gilt nicht mehr. Bitte einen neuen senden." : ""); badLink = false; cleanAddress(); }
  }
  async function retry() { if (connecting || store.isDemo() || !store.supabase) return; connecting = true; renderState(); try { await store.connect(); } catch (e) { /* der Hinweis bleibt stehen */ } connecting = false; if (!$("#app").hidden) renderState(); }
  function onChange() {
    if ($("#app").hidden) return; var kept = rescue(); render(); if (S.sheet !== "detail" || !S.sel) return;
    var e = get(S.sel); if (e) { if (sig(e) !== $("#detail").sig) detail(S.sel, true); return; }
    $("#detail").of = null; hide(); if (!busy && !kept) toast("Dieser Eintrag wurde gelöscht.");
  }

  // ============================================================================
  //  Ereignisse
  // ============================================================================
  async function action(a, b) {
    var id = S.sel, e = get(id), later = null;
    function sure() { if (b.dataset.sure) return true; b.dataset.sure = 1; b.textContent = "Endgültig löschen?"; return false; }
    if (a === "geo") geo(); else if (a === "crow") { crow(["", ""]); $$("#form .crow:last-child input")[0].focus(); } else if (a === "force") { if (!get(S.edit)) return gone(); S.entry = S.seen; $("#form .clash").remove(); save(); }
    else if (a === "reload") { if (!get(S.edit)) return gone(); toast(rebase(S.seen, S.keys || []) ? "Übernommen. Deine anderen Eingaben sind noch nicht gespeichert." : "Übernommen."); $("#form .close").focus(); }
    else if (a === "pick" || a === "pos") { if (a === "pos") toForm(e); else later = S.dirty; var s = spot(), n = S.edit; hide(); S.edit = n; S.dirty = !!later; map.pick(function (x, y) { setPos(x, y); }, s); go("map"); toast(s ? "Punkt ziehen oder neu tippen." : "Auf die Karte tippen."); }
    else if (!e) return;
    else if (a === "visit") { var v1 = $("#v1").value, v2 = $("#v2").value || v1; if (!pd(v1)) return toast("Bitte den ersten Tag wählen."); if (v2 < v1) return toast("Der letzte Tag liegt vor dem ersten."); $("#v2").value = v2; await savePart("visit", "Besuch im Kalender markiert."); }
    else if (a === "novisit") { $("#v1").value = $("#v1").defaultValue; $("#v2").value = $("#v2").defaultValue; await change(id, { visit_start: null, visit_end: null }, "Plan entfernt."); }
    else if (a === "note") await savePart("note", "Notiz gespeichert.");
    else if (a === "both" || a === "mine" || a === "theirs") await choose(a, b.closest(".clash").dataset.part);
    else if (a === "adopt") { if (await change(id, { is_suggestion: false }, "Übernommen, jetzt unter Aktiv.")) hide(); }
    else if (a === "archive") { if (await change(id, { archived: !e.archived }, e.archived ? "Wiederhergestellt." : e.is_suggestion ? "Vorschlag verworfen." : "Archiviert.")) hide(); }
    else if (a === "edit") { toForm(e); open("form"); } else if (a === "who" || a === "cost") {
      toForm(e); open("form"); var d = $(a === "who" ? ".pform" : ".cform") || $("#form details"), i = store.fields ? $(a === "who" ? "#f-contact_name" : ".crow input", d) : fv(a === "who" ? "contact" : "cost"); d.open = true; i.scrollIntoView({ block: "center" }); requestAnimationFrame(function () { i.focus({ preventScroll: true }); });
    }
    else if (a === "ics") { var l = document.createElement("a"); l.href = URL.createObjectURL(new Blob([ics(e)], { type: "text/calendar" })); l.download = "windrose-" + String(e.name).toLowerCase().replace(/[^a-z0-9äöüéèê]+/g, "-") + ".ics"; l.click(); setTimeout(function () { URL.revokeObjectURL(l.href); }, 1000); toast("Kalenderdatei erstellt."); }
    else if (a === "again") await work(async function () {
      var c = Object.assign({}, e, { status: "offen", archived: false, dates_text: "", event_start: null, event_end: null, deadline: null, deadline_text: "", answer_by: null, pay_by: null, setup_at: null, visit_start: null, visit_end: null });
      var r = await store.create(c, "wieder " + id); if (!r) return; detail(r.id); toast("Übernommen: Kontakt, Links und Kosten bleiben, die Daten sind leer.");
    });
    else if (a === "del") { if (!sure()) return; await work(async function () { var r; S.removing = id; try { r = await store.remove(id, e.updated_at); } finally { S.removing = null; } delete drafts[id]; if (S.sel === id) hide(); toast("Gelöscht." + (r && r.warning ? " " + r.warning : "")); }); }
    else if (a === "rmfile") { var x = (files.list || []).find(function (y) { return y.id === b.dataset.f; }); if (!x || !sure()) return; await work(async function () { var r = await store.removeFile(id, x); toast("Datei gelöscht." + (r && r.warning ? " " + r.warning : "")); await loadFiles(id); }); }
  }
  function signOff() { return store.signOut().then(function () { gate("mail"); toast("Abgemeldet."); }).catch(trouble); }
  // Eine angefangene Notiz geht mit ins Formular, sonst stünde dort die alte.
  function toForm(e) { gather(); var d = settle(e).note; form(e); if (d && !d.clash) { fv("note").value = d.text; S.dirty = true; S.carried = e.id; } }
  function wire() {
    $$(".sheet").forEach(pull); document.addEventListener("touchstart", function () { /* damit iOS :active zeigt */ }, { passive: true });
    document.addEventListener("click", function (ev) {
      var t = ev.target; if (!t.closest(".fwrap")) pop(false); if (!t.closest(".amenu,[data-acct]")) acct(false);
      var b = t.closest("button,[data-id],a"); if (!b) { if (t.id === "scrim") close(); return; } var d = b.dataset;
      // Links zu Anhängen gelten eine Stunde
      if (b.tagName === "A") { if (b.closest("#files") && !store.isDemo() && Date.now() - files.at > 55 * 6e4) { ev.preventDefault(); loadFiles(S.sel); toast("Links erneuert, bitte noch einmal antippen."); } return; }
      if ("acct" in d) return acct($(".amenu").hidden); if (d.gate) return gate(d.gate); if ("reload" in d) return location.reload(); if ("retry" in d) return retry();
      if ("resetDemo" in d) { acct(false); store.demoReset(); return toast("Die Demo steht wieder am Anfang."); } if ("logout" in d) { acct(false); var left = unsaved(), lost = $("#toasts .stick"); if (left.length || lost) return toast("Noch nicht gespeichert: " + (left.length ? get(left[0]).name : "deine Notiz") + ".", { label: "Trotzdem abmelden", run: signOff }); return signOff(); }
      if (d.more) { S.more[d.more] = !S.more[d.more]; $("#start").innerHTML = start(); mark(); var m = $('[data-more="' + d.more + '"]'); return m && m.focus({ preventScroll: true }); } if (d.applied) return change(d.applied, { status: "beworben" }, "Eingetragen: beworben.");
      // Während auf der Karte gewählt wird, wartet das Formular: jeder andere Eintrag führt zuerst dorthin zurück.
      if (map.state().picking && ("new" in d || d.id && !d.a)) return map.endPick();
      if (d.go) { if (S.sheet) hide(); if (map.state().picking) map.endPick(); else go(d.go); } else if ("new" in d) { form(); open("form"); requestAnimationFrame(function () { if (wide()) fv("name").focus(); }); } else if ("close" in d) close();
      else if (b.classList.contains("fbtn")) pop($(".pop", bar).hidden); else if ("reset" in d) { S.lands.clear(); S.cats = new Set(Object.keys(CATS)); S.sts = new Set(Object.keys(ST)); render(); }
      else if (d.pool) { S.pool = d.pool; if (S.sheet === "detail") hide(); if (d.pool !== "aktiv" && S.view === "cal") go("list"); else render(); }
      else if (d.m) { var x = +d.m, mo = S.month; S.month = x ? new Date(S.month.getFullYear(), S.month.getMonth() + x, 1) : new Date(TODAY.getFullYear(), TODAY.getMonth(), 1); calendar(); mark(); $('[data-m="' + d.m + '"]').focus(); if (+mo !== +S.month) [".calhead h1", ".calbody"].forEach(function (q) { move($(q), from(S.month > mo ? 32 : -32, 0), 220); }); } else if ("plan" in d) { S.planned = !S.planned; calendar(); mark(); $("[data-plan]").focus(); }
      else if (d.st) { if (S.sel && SO.normStatus(get(S.sel)) !== d.st) change(S.sel, { status: d.st }, "Status: " + ST[d.st]); } else if (d.hit) { var h = $(".hits").hits[d.hit]; setPos(h.lat, h.lon, town(h.address), (h.address || {}).country || ""); fv("where").value = ""; }
      else if (d.a) action(d.a, b); else if (d.id) { var ln = b.classList.contains("pin") || b.closest(".cpop") ? null : lineOf(b.closest(".first") || b); map.closeGroup(); detail(d.id, false, ln); }
    });
    document.addEventListener("change", function (ev) { if (ev.target.id === "file") { var f = ev.target.files[0]; ev.target.value = ""; upload(f); } else if (ev.target.closest(".cform")) csum(); });
    document.addEventListener("submit", function (ev) { ev.preventDefault(); if (ev.target.closest("#gate")) signIn(ev.target); else save(); });
    document.addEventListener("input", function (ev) {
      var i = ev.target, k; if (i.type === "date") i.classList.toggle("nil", !i.value); if (i.type === "search") { S.q = i.value.trim().toLowerCase(); return render(); } if (!i.closest("#form")) return; if (i.id !== "f-where") S.dirty = true;
      if (i.id === "f-contact_name") { k = people().find(function (p) { return p.contact_name === i.value; }); if (S.entry && S.entry.contact_name === i.value) k = S.entry; // zurück beim eigenen Namen: die eigenen Angaben, nicht die einer gleichnamigen Person
        if (k) PF.forEach(function (f) { var n = fv(f[0]); if (f[0] === "last_contact" || n.value && n.value !== n.defaultValue && n.value !== n.auto) return; n.value = n.auto = k[f[0]] || ""; }); } // selbst Getipptes bleibt
      else if (/^f-event_(start|end)$/.test(i.id)) oldText();
      else if (i.id === "f-where") { if (/goo\.gl|apple\.co\//i.test(i.value) || coords(i.value.trim()) && /[@=!]|\.\d{2,}$/.test(i.value.trim())) geo(); } else if (/^f-(city|country)$/.test(i.id)) { S.auto = !fv("city").value && !fv("country").value; pos(); } else if (/^f-(lat|lng)$/.test(i.id)) pos(); else if (i.closest(".cform")) csum();
    });
    bar.addEventListener("change", function (ev) {
      var i = ev.target; if (i.matches("select")) { S.sort = i.value; return render(); } if (!i.dataset.f) return; var s = { land: S.lands, cat: S.cats, st: S.sts }[i.dataset.f], v = i.value, f = i.dataset.f;
      if (i.checked) s.add(v); else s.delete(v); render(); var n = $$('[data-f="' + f + '"]', bar).find(function (x) { return x.value === v; }); if (n) n.focus();
    });
    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") { if (!$(".pop", bar).hidden) { pop(false); $(".fbtn", bar).focus(); } else if (!$(".amenu").hidden) { acct(false); $("[data-acct]").focus(); } else if (S.sheet) close(); else if (map.state().picking) map.endPick(); else map.closeGroup(); }
      if (ev.key === "Enter" && ev.target.id === "f-where") { ev.preventDefault(); geo(); }
      if (ev.key === "Tab" && S.sheet && $("#" + S.sheet).getAttribute("aria-modal") === "true") {
        var f = $$("button,a[href],input,select,textarea,summary", $("#" + S.sheet)).filter(function (n) { return n.offsetWidth && !n.disabled; }), a = f[0], z = f[f.length - 1];
        if (ev.shiftKey && document.activeElement === a) { ev.preventDefault(); z.focus(); } else if (!ev.shiftKey && document.activeElement === z) { ev.preventDefault(); a.focus(); }
      }
    });
    var rt, seen = Date.now(); addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(function () { if (!$("#app").hidden) { if (S.sheet) { var m = S.sheet === "form" || !wide(); $("#" + S.sheet).setAttribute("aria-modal", m); $("#scrim").hidden = !m; $("#app").inert = m; $("#app").classList.toggle("beside", !m); } go(S.view); } }, 80); });
    // Zurück in der App oder wieder am Netz: neuen Stand holen, auch wenn die Live-Verbindung schlief
    addEventListener("online", retry); document.addEventListener("visibilitychange", function () { if (document.hidden) { seen = Date.now(); return; } if (store.isDemo() || !store.user) return; if (iso(TODAY) !== iso(SO.today())) render(); if (!store.online) retry(); else if (Date.now() - seen > 3e4) store.refetchSoon(); });
    addEventListener("beforeunload", function (ev) { if (S.dirty || unsaved().length || $("#toasts .stick")) ev.preventDefault(); });
  }

  // ============================================================================
  //  Start
  // ============================================================================
  async function boot() {
    build(); wire(); store.subscribeChange(onChange); store.onAuthChange(onAuth);
    store.onFatal(function (e) { if (store.at) renderState(); else gate(e.kind === "config" ? "config" : "off"); });
    connecting = true; try { await store.init(showApp); } catch (e) { connecting = false; return gate(e.kind === "config" ? "config" : "off"); }
    connecting = false; if (store.isDemo() || store.user && store.at) { showApp(); renderState(); } else if (!store.user && $("#gate").hidden) onAuth();
    if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(function () { /* geht auch ohne */ });
  }
  // Für die Prüfungen (scripts/ui-test.js)
  SO.app = { S: S, get: get, data: data, list: list, todo: todo, agenda: agenda, check: check, lacks: lacks, level: level, days: days, iso: iso, add: add, ics: ics, plain: plain, reach: reach, render: render, go: go, detail: detail, close: hide, gate: gate, clash: clash, upload: upload, coords: coords, map: function () { return map; }, busy: function () { return busy; } };
  boot();
})(window.SO);
