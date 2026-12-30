/* ============================================================================
   Windrose: Datenschicht
   Demo (nur im Browser, erfundene Märkte) ODER Supabase (geteilt, mit Anmeldung).
   Dazu Helfer für Escaping, Datum und Status. Teilt sich window.SO mit map.js und app.js.
   ========================================================================== */
window.SO = window.SO || {};
(function (SO) {
  "use strict";

  // ---------- Feste Listen ----------
  // Art und Status stehen in Klassennamen. Darum gilt nur, was hier steht: alles andere wird beim
  // Lesen auf den Standard gesetzt, auch wenn in der Datenbank etwas Fremdes stünde.
  SO.CATS = { festival: "Festival", markt: "Markt", messe: "Messe", sonstiges: "Sonstiges" };
  SO.ST = { offen: "Offen", beworben: "Beworben", wartet: "Wartet", warteliste: "Warteliste", zugesagt: "Zugesagt", abgesagt: "Abgesagt", verpasst: "Verpasst" };
  var STATUS_SET = { offen: 1, beworben: 1, wartet: 1, warteliste: 1, zugesagt: 1, abgesagt: 1 };
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function normStatus(e) { return e && has(STATUS_SET, e.status) ? e.status : "offen"; }
  function normCat(e) { return e && has(SO.CATS, e.category) ? e.category : "sonstiges"; }
  SO.normStatus = normStatus;
  SO.normCat = normCat;

  var ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  SO.esc = function (s) { return String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, function (c) { return ESC[c]; }); };

  // Nur http und https, sonst null (kein javascript:, data: und so weiter).
  function safeUrl(u) {
    if (!u || !String(u).trim()) return null;
    try { var x = new URL(String(u).trim()); return x.protocol === "http:" || x.protocol === "https:" ? x.href : null; }
    catch (e) { return null; }
  }
  SO.safeUrl = safeUrl;

  // ---------- Datum (ohne Zeitzonenfehler) ----------
  function pd(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ""); if (!m) return null;
    var d = new Date(m[0] + "T00:00:00");
    return d.getFullYear() === +m[1] && d.getMonth() === m[2] - 1 && d.getDate() === +m[3] ? d : null;
  }
  SO.pd = pd;
  SO.iso = function (d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  SO.today = function () { var d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
  SO.diff = function (a, b) { return Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 864e5); };
  SO.days = function (iso) { var d = pd(iso); return d ? SO.diff(SO.today(), d) : null; };
  // Status samt «verpasst»: Frist vorbei und noch nicht beworben.
  SO.status = function (e) { var s = normStatus(e), n = SO.days(e && e.deadline); return s === "offen" && n !== null && n < 0 ? "verpasst" : s; };

  // Kosten in Teilen: [["Standgebühr", 180], ...]. Alles, was nicht so aussieht, zählt nicht.
  SO.costs = function (e) {
    var l = e && e.cost_items; if (typeof l === "string") { try { l = JSON.parse(l); } catch (x) { l = null; } }
    return Array.isArray(l) ? l.filter(function (c) { return Array.isArray(c) && c.length > 1 && isFinite(Number(c[1])); }).map(function (c) { return [String(c[0] || ""), Number(c[1])]; }) : [];
  };

  // Betrag, wie er bei uns geschrieben wird: 1.250 und 1'250 sind tausend, 12.50 und 12,50 sind zwölf. Stehen Punkt und
  // Komma da, ist das letzte Zeichen das Dezimalzeichen. Unklares ist kein Betrag.
  SO.amount = function (s) {
    s = String(s).trim().replace(/[\u2019'\s]/g, "").replace(/[.,]-$/, ""); var m = /^([+-]?)(\d[\d.,]*)$/.exec(s), n = m && m[2], dec = "", a, b; if (!m) return NaN;
    a = n.lastIndexOf("."); b = n.lastIndexOf(","); var one = a < 0 || b < 0, at = Math.max(a, b), c = n[at];
    if (at >= 0 && !(one && (/^[1-9]\d{0,2}([.,]\d{3})+$/.test(n) || n.split(c).length > 2))) { dec = n.slice(at + 1); n = n.slice(0, at); if (!/^\d+$/.test(dec)) return NaN; }
    if (!/^\d+$/.test(n) && !/^\d{1,3}(\.\d{3})+$/.test(n) && !/^\d{1,3}(,\d{3})+$/.test(n)) return NaN;
    return Number(m[1] + n.replace(/[.,]/g, "") + (dec ? "." + dec : ""));
  };
  // So steht ein gespeicherter Betrag im Formular: höchstens zwei Stellen, damit er beim Speichern derselbe bleibt.
  SO.amountText = function (n) { return n === "" || !isFinite(n) ? "" : Number(n) % 1 ? Number(n).toFixed(2) : String(Number(n)); };

  // Koordinaten aus einem Karten-Link oder Zahlenpaar. Zuerst die Nadel (!3d!4d, die letzte ist der gewählte Ort), dann eine
  // gesuchte Stelle, und erst zuletzt @...: das ist nur die Mitte des Kartenausschnitts.
  SO.coords = function (t) {
    t = String(t).trim().replace(/%2C/gi, ","); var all = t.match(/!3d-?\d+\.\d+!4d-?\d+\.\d+/g), N = "(-?\\d+\\.\\d+)", m = all && all[all.length - 1].match(new RegExp("!3d" + N + "!4d" + N)) ||
      t.match(new RegExp("[?&](?:q|query|coordinate|destination)=" + N + ",[\\s+]*" + N, "i")) || t.match(new RegExp("@" + N + "," + N)) || t.match(new RegExp("[?&]ll=" + N + ",[\\s+]*" + N, "i")) || t.match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)$/);
    return m && Math.abs(m[1]) <= 90 && Math.abs(m[2]) <= 180 ? m : null;
  };

  function uid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) { var r = (Math.random() * 16) | 0; return (c === "x" ? r : (r & 3) | 8).toString(16); });
  }

  // ---------- Welche Felder geschrieben werden ----------
  var BASE = ["name", "category", "city", "country", "lat", "lng", "dates_text", "event_start", "event_end", "deadline", "deadline_text",
    "status", "link", "contact", "note", "cost", "visit_start", "visit_end", "archived", "is_suggestion"];
  // Kommen mit db/2026-12-29/1-felder.sql dazu. Vorher werden sie weder gezeigt noch gesendet.
  var EXTRA = ["organiser", "contact_name", "contact_role", "contact_email", "contact_phone", "contact_lang", "contact_note", "last_contact",
    "website", "answer_by", "pay_by", "setup_at", "cost_items", "currency"];
  var DATES = ["event_start", "event_end", "deadline", "visit_start", "visit_end", "last_contact", "answer_by", "pay_by", "setup_at"];
  function clean(obj, extra) {
    var out = {};
    (extra ? BASE.concat(EXTRA) : BASE).forEach(function (k) { if (k in obj) out[k] = obj[k]; });
    DATES.forEach(function (k) { if (k in out) out[k] = pd(out[k]) ? out[k] : null; });
    ["link", "website"].forEach(function (k) { if (k in out) out[k] = safeUrl(out[k]); });
    if ("status" in out) out.status = normStatus(out);
    if ("category" in out) out.category = normCat(out);
    if ("archived" in out) out.archived = !!out.archived;
    if ("is_suggestion" in out) out.is_suggestion = !!out.is_suggestion;
    if ("cost_items" in out) { var c = SO.costs(out); out.cost_items = c.length ? c : null; }
    return out;
  }

  SO.clean = clean;

  // ============================================================================
  //  Store
  // ============================================================================
  var entries = [], onChange = [], onAuth = [], onFatal = [];
  function emit(l, x) { l.forEach(function (f) { try { f(x); } catch (e) { console.error(e); } }); }
  var store = SO.store = {
    mode: "demo", user: null, supabase: null,
    fields: true,     // kennt die Datenbank die neuen Felder?
    online: true,     // darf geschrieben werden?
    at: null,         // von wann ist der gezeigte Stand
    isDemo: function () { return this.mode === "demo"; },
    list: function () { return entries; },
    getById: function (id) { return entries.find(function (e) { return e.id === id; }) || null; },
    subscribeChange: function (f) { onChange.push(f); },
    onAuthChange: function (f) { onAuth.push(f); },
    onFatal: function (f) { onFatal.push(f); }
  };

  // ---------- Demo: erst speichern, wenn jemand etwas ändert, damit die Daten ab heute zählen ----------
  var DEMO_KEY = "windrose-demo-2", demoFiles = {};
  function demoLoad() {
    try { var l = JSON.parse(localStorage.getItem(DEMO_KEY)); if (Array.isArray(l)) { entries = l; return; } } catch (e) { /* unlesbar: neu anfangen */ }
    entries = (window.STANDORT_SEED || []).map(function (e) { return Object.assign({}, e); });
  }
  function demoSave(next) {
    try { localStorage.setItem(DEMO_KEY, JSON.stringify(next)); } catch (e) { throw new Error("Konnte nicht im Browser speichern. Ist der Speicher voll?"); }
    entries = next; emit(onChange);
  }
  store.demoReset = function () { try { localStorage.removeItem(DEMO_KEY); } catch (e) { /* egal */ } demoLoad(); emit(onChange); };

  // ---------- Letzter Stand auf diesem Gerät, zum Lesen ohne Netz ----------
  var LAST_KEY = "windrose-last";
  function saveLast() { try { localStorage.setItem(LAST_KEY, JSON.stringify({ at: store.at, fields: store.fields, mail: store.user && store.user.email, entries: entries })); } catch (e) { /* kein Platz: geht auch ohne */ } }
  function dropLast() { try { localStorage.removeItem(LAST_KEY); } catch (e) { /* egal */ } }
  // Nur die Person, der er gehört, sieht den letzten Stand: angemeldet auf diesem Gerät, in diesem Projekt (so benennt
  // supabase-js seinen Schlüssel), und höchstens 30 Tage lang. Ob sie noch Zugriff hat, sagt danach der Server.
  var LAST_DAYS = 30;
  function low(s) { return String(s || "").trim().toLowerCase(); }
  function tokenKey(url) { return "sb-" + new URL(url).hostname.split(".")[0] + "-auth-token"; }
  function readLast(url) {
    try {
      var who = JSON.parse(localStorage.getItem(tokenKey(url))), mail = low(who && who.user && who.user.email);
      var l = mail && JSON.parse(localStorage.getItem(LAST_KEY)); return l && Array.isArray(l.entries) && low(l.mail) === mail && Date.now() - new Date(l.at) < LAST_DAYS * 864e5 ? l : null;
    } catch (e) { return null; }
  }

  // ---------- Fehler ----------
  function failure(kind, text, original) { var e = new Error(text); e.kind = kind; e.original = original; return e; }
  function configError() { return failure("config", "Die Konfiguration ist unvollständig: config.js prüfen."); }
  function connectionError(o) { return failure("connection", "Der Server antwortet nicht.", o); }
  function netFail(r) { var s = r && typeof r.status === "number" ? r.status : 0; return s === 0 || s >= 500; }
  function conflictError() { var e = new Error("Von der anderen Person geändert."); e.conflict = true; return e; }
  // Die Antwort ging verloren und nachsehen ging auch nicht: vielleicht steht es schon in der Datenbank.
  function unclear(what, o) { return failure("connection", "Keine Verbindung. Ob " + what + " gespeichert ist, ist unklar. Bitte noch einmal speichern, sobald das Netz da ist: doppelt wird nichts.", o); }
  // Steht in dieser Zeile schon alles, was geschrieben werden sollte? Leer ist leer, gleich ob null oder "".
  function same(a, b) { function v(x) { return x === null || x === undefined ? "" : typeof x === "object" ? JSON.stringify(x) : String(x).replace(/\r\n?/g, "\n"); } return v(a) === v(b); }
  function holds(row, p) { return Object.keys(p).every(function (k) { return same(row[k], p[k]); }); }
  SO.same = same;
  function sbFail(res, text) {
    var err = res.error || {}, msg = err.message || "";
    if (err.code === "23514" && /status/.test(msg)) return new Error("Die Datenbank kennt «Warteliste» noch nicht. Kaio kann das freischalten.");
    if (/row-level security|not allowed|permission/i.test(msg)) return new Error("Kein Zugriff: diese E-Mail ist nicht freigeschaltet.");
    if (typeof res.status === "number" && netFail(res) || /failed to fetch|load failed|networkerror/i.test(msg)) return failure("connection", "Keine Verbindung. " + text, err);
    return new Error(text + (msg ? " (" + msg + ")" : ""));
  }
  // War die Verbindung weg, wird sie vor dem Schreiben noch einmal versucht: das Netz ist vielleicht längst wieder da.
  async function mayWrite() {
    if (!store.online) { try { await store.connect(); } catch (e) { /* gleich gesagt */ } }
    if (!store.online) throw failure("connection", "Keine Verbindung: ändern geht erst wieder online.");
  }

  // ============================================================================
  //  Start
  // ============================================================================
  // Ohne gespeicherte Anmeldung merkt sonst niemand, dass der Server weg ist: eine Anfrage, höchstens 5 Sekunden.
  async function healthcheck(url, key) {
    var ctrl = new AbortController(), t = setTimeout(function () { ctrl.abort(); }, 5000);
    try {
      var r = await fetch(url.replace(/\/+$/, "") + "/rest/v1/", { headers: { apikey: key, Authorization: "Bearer " + key }, signal: ctrl.signal });
      if (r.status >= 200 && r.status < 300) return;
      if (r.status >= 400 && r.status < 500) { await r.json(); return; }
      throw new Error("Antwort " + r.status);
    } finally { clearTimeout(t); }
  }
  function within(p, ms) { return Promise.race([p, new Promise(function (_, no) { setTimeout(function () { no(new Error("Zu lange gewartet")); }, ms); })]); }

  // early: wird gerufen, sobald der letzte Stand dieses Geräts gezeigt werden kann (noch vor der Antwort des Servers).
  store.init = async function (early) {
    var cfg = window.STANDORT_CONFIG, u, key;
    // Demo nur, wenn beide Felder wirklich leer sind. Eine kaputte Konfiguration ist ein Fehler, nie still die Demo.
    if (cfg && cfg.supabaseUrl === "" && cfg.supabaseAnonKey === "") { this.mode = "demo"; demoLoad(); return; }
    this.mode = "error";
    if (!cfg || typeof cfg !== "object") throw configError();
    u = typeof cfg.supabaseUrl === "string" ? cfg.supabaseUrl.trim() : ""; key = typeof cfg.supabaseAnonKey === "string" ? cfg.supabaseAnonKey.trim() : "";
    try { if (!key || new URL(u).protocol !== "https:") throw 0; } catch (e) { throw configError(); }
    this.mode = "supabase"; this.fields = false; this.online = false;
    var last = readLast(u);
    if (last) { entries = last.entries; this.at = last.at; this.fields = !!last.fields; this.user = { email: last.mail || "" }; if (early) early(); }
    try { await this.connect(u, key); }
    catch (e) {
      if (last && this.at) { this.online = false; emit(onChange); return; } // lesen geht weiter
      this.mode = "error"; throw e && e.kind ? e : connectionError(e);
    }
  };

  store.connect = async function (u, key) {
    var self = this;
    if (u) { this._u = u; this._key = key; }
    if (!this.supabase) {
      if (!window.supabase || typeof window.supabase.createClient !== "function") throw connectionError(new Error("supabase-js fehlt"));
      this.supabase = window.supabase.createClient(this._u, this._key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
    }
    var res = await within(this.supabase.auth.getSession(), 15000);
    if (res && res.error) throw connectionError(res.error);
    var s = res && res.data ? res.data.session : null; this.user = s && s.user ? { email: s.user.email } : null;
    if (!this._listening) {
      this._listening = true;
      this.supabase.auth.onAuthStateChange(function (event, sess) {
        var was = !!self.user; self.user = sess && sess.user ? { email: sess.user.email } : null;
        if (event === "SIGNED_OUT") self._forget();
        emit(onAuth);
        // Nicht direkt im Aufruf: supabase-js hält währenddessen seine Sperre.
        if (self.user && !was) setTimeout(function () { self._afterLogin().catch(function (e) { emit(onFatal, e && e.kind ? e : connectionError(e)); }); }, 0);
      });
    }
    if (this.user) await within(this._afterLogin(), 20000);
    else { this._forget(); await healthcheck(this._u, this._key); emit(onAuth); }
  };
  // Abgemeldet: auch was noch unterwegs ist, darf danach nichts mehr zurückbringen (login zählt weiter).
  var login = 0;
  store._forget = function () { login++; clearTimeout(timer); doubt = null; dropLast(); entries = []; this.at = null; this.online = false; emit(onChange); };

  store._afterLogin = async function () {
    var my = login, may = await this._checkAllowed(); if (my !== login) return;
    if (!may) {
      this.notAllowed = true; try { await this.supabase.auth.signOut(); } catch (e) { /* trotzdem abmelden */ }
      this.user = null; this._forget(); emit(onAuth); return;
    }
    this.notAllowed = false; await this.refetch(); if (my !== login) return; emit(onAuth);
  };
  // «Konnte nicht prüfen» ist etwas anderes als «nicht freigeschaltet»: sonst flöge bei schlechtem Netz jemand raus.
  // Darum heisst nur eine klare Antwort nein, nie ein Fehler.
  store._checkAllowed = async function () {
    var r = await this.supabase.rpc("is_allowed"); if (!r.error) return !!r.data; if (netFail(r)) throw connectionError(r.error);
    var q = await this.supabase.from("allowed_users").select("email").limit(1); if (!q.error) return !!q.data && q.data.length > 0;
    throw connectionError(q.error);
  };

  // reads zählt die Anfragen, writes die eigenen Änderungen dazwischen: eine Antwort gilt nur, wenn seither beides stillstand.
  var reads = 0, writes = 0, newest = null, timer = null, pause = 0;
  store.refetch = function () { return (newest = this._read()); };
  store._read = async function () {
    if (this.mode !== "supabase") { emit(onChange); return; } if (!this.user) return;
    // Supabase gibt je Anfrage höchstens 1000 Zeilen heraus, ohne etwas zu sagen: darum in Teilen, bis alle da sind.
    // Weiter geht es hinter der letzten Kennung, nicht nach Anzahl: sonst fehlt einer, wenn inzwischen ein anderer gelöscht wird.
    var my = ++reads, w = writes, who = login, all = [], q, r, got;
    do { q = this.supabase.from("entries").select("*", { count: "exact" }).order("id").limit(1000); if (all.length) q = q.gt("id", all[all.length - 1].id); r = await q; got = r.data || []; all = all.concat(got); } while (!r.error && my === reads && who === login && got.length && got.length < r.count);
    var known = r.error || my !== reads || who !== login ? false : all.length ? "website" in all[0] : !(await this.supabase.from("entries").select("website").limit(1)).error;
    if (who !== login) return; if (my !== reads) return newest; // eine neuere Anfrage läuft schon: auf sie warten
    if (r.error) {
      var f = sbFail(r, "Die Einträge konnten nicht geladen werden."); if (f.kind === "connection") { this.online = false; emit(onChange); }
      if (!this.online && this.at) { pause = Math.min(pause * 2 || this.retryAfter, 60000); this.refetchSoon(pause); } throw f;
    }
    if (w !== writes) return this.refetch(); // vor der eigenen Änderung gelesen
    entries = all; this.fields = known; this.online = true; this.at = new Date().toISOString(); pause = 0; saveLast(); this._live(); emit(onChange);
  };
  // Nach einer Lücke im Netz von selbst wieder: erst bald, dann immer seltener, höchstens jede Minute.
  store.retryAfter = 5000;
  store.refetchSoon = function (ms) {
    var self = this; clearTimeout(timer); if (!this.user) return;
    timer = setTimeout(function () { self.refetch().catch(function () { /* der Hinweis steht oben in der App, der nächste Versuch ist geplant */ }); }, ms || 250);
  };
  // Eine Zeile, wie sie die Datenbank eben zurückgab, gilt sofort. Die ganze Liste kommt danach, und scheitert das, bleibt gespeichert gespeichert.
  function put(row) {
    var i = entries.findIndex(function (e) { return e.id === row.id; }), next = entries.slice(); if (i < 0) next.push(row); else next[i] = row;
    writes++; entries = next; saveLast(); emit(onChange); store.refetchSoon(); return row;
  }
  function drop(id) { writes++; entries = entries.filter(function (e) { return e.id !== id; }); saveLast(); emit(onChange); store.refetchSoon(); }
  store._live = function () {
    if (this._channel) return; var self = this;
    try { this._channel = this.supabase.channel("entries-realtime").on("postgres_changes", { event: "*", schema: "public", table: "entries" }, function () { self.refetchSoon(); }).subscribe(); }
    catch (e) { /* ohne Live-Verbindung: neu geladen wird auch beim Zurückkommen */ }
  };

  // ============================================================================
  //  Schreiben. Jede Änderung nennt den Stand, den sie gesehen hat (updated_at): so überschreibt niemand Fremdes.
  // ============================================================================
  // Nach einem Speichern mit verlorener Antwort: welches Formular, was gesendet wurde und welche Einträge es vorher gab.
  var doubt = null;
  // Gefunden ist er auch, wenn die andere Person ihn schon geändert hat: neu, von mir angelegt, gleicher Name oder gleicher Ort.
  function arrived() {
    var d = doubt.p, l = entries.filter(function (e) { return !doubt.ids[e.id]; }), me = low(store.user && store.user.email);
    return l.find(function (e) { return holds(e, d); }) || l.find(function (e) { return me && low(e.created_by) === me && (same(e.name, d.name) || same(e.lat, d.lat) && same(e.lng, d.lng)); });
  }
  // Was seit dem ersten Druck im Formular dazukam, wird geschrieben, ausser die andere Person hat dort inzwischen selbst etwas geändert.
  async function finishDoubt(e, p) {
    var d = doubt.p, mine = {}, l = Object.keys(p).filter(function (k) { return !same(p[k], d[k]) && !same(p[k], e[k]); }), x;
    x = l.filter(function (k) { return !same(e[k], d[k]); }); if (x.length) { x = Object.assign(conflictError(), { keys: x, row: e }); throw x; }
    l.forEach(function (k) { mine[k] = p[k]; }); if (l.length) e = await store.update(e.id, mine, e.updated_at); doubt = null; return e;
  }
  // form: Kennzeichen des Formulars. Ein zweiter Druck im selben Formular legt nichts doppelt an.
  store.create = async function (input, form) {
    var p = clean(input, this.fields), who = login, r, e;
    if (this.isDemo()) {
      var t = new Date().toISOString(), row = Object.assign({ id: uid(), status: "offen", archived: false, is_suggestion: false, created_at: t, updated_at: t }, p);
      demoSave(entries.concat(row)); return row;
    }
    await mayWrite(); if (who !== login) return null;
    if (doubt && doubt.form === form) { await this.refetch(); if (who !== login) return null; e = arrived(); if (e) return finishDoubt(e, p); doubt = null; }
    var ids = {}; entries.forEach(function (x) { ids[x.id] = true; });
    r = await this.supabase.from("entries").insert(p).select().single(); if (who !== login) return null;
    if (!r.error) return put(r.data); if (!netFail(r)) throw sbFail(r, "Der Eintrag wurde nicht gespeichert.");
    doubt = { form: form, p: p, ids: ids }; try { await this.refetch(); } catch (x) { throw Object.assign(unclear("der Eintrag", r.error), { sent: true }); }
    if (who !== login) return null; e = arrived(); if (!e) throw sbFail(r, "Der Eintrag wurde nicht gespeichert."); doubt = null; return e;
  };
  // Ging die Änderung nicht durch, zeigt die Zeile, warum: schon so gespeichert (eigene, verlorene Antwort), geändert oder gelöscht.
  store.update = async function (id, patch, seen) {
    var p = clean(patch, this.fields), who = login;
    if (this.isDemo()) {
      var e = this.getById(id); if (!e) return null; var n = Object.assign({}, e, p, { updated_at: new Date().toISOString() });
      demoSave(entries.map(function (x) { return x === e ? n : x; })); return n;
    }
    if (!seen) throw new Error("Interner Fehler: Änderung ohne Stand abgelehnt."); await mayWrite(); if (who !== login) return null;
    var r = await this.supabase.from("entries").update(p).eq("id", id).eq("updated_at", seen).select(); if (who !== login) return null;
    if (!r.error && r.data && r.data.length) return put(r.data[0]);
    if (r.error && !netFail(r)) throw sbFail(r, "Die Änderung wurde nicht gespeichert.");
    var now = await this.supabase.from("entries").select("*").eq("id", id); if (who !== login) return null;
    if (now.error) throw r.error ? unclear("die Änderung", r.error) : conflictError();
    if (!now.data.length) { drop(id); throw conflictError(); }
    put(now.data[0]); if (holds(now.data[0], p)) return now.data[0];
    if (r.error && now.data[0].updated_at === seen) throw sbFail(r, "Die Änderung wurde nicht gespeichert."); throw conflictError();
  };
  store.remove = async function (id, seen) {
    if (this.isDemo()) { demoSave(entries.filter(function (e) { return e.id !== id; })); return {}; }
    if (!seen) throw new Error("Interner Fehler: Löschen ohne Stand abgelehnt."); await mayWrite();
    // Erst die Zeile (die Anhänge verschwinden mit), dann die Dateien: so zeigt nie ein Anhang ins Leere.
    var who = login, l = await this.supabase.from("attachments").select("path").eq("entry_id", id); if (l.error) throw sbFail(l, "Der Eintrag wurde nicht gelöscht.");
    var paths = (l.data || []).map(function (a) { return a.path; }), r = await this.supabase.from("entries").delete().eq("id", id).eq("updated_at", seen).select("id");
    if (r.error && !netFail(r)) throw sbFail(r, "Der Eintrag wurde nicht gelöscht.");
    if (r.error || !r.data || !r.data.length) { // Antwort verloren oder nichts getroffen: ist der Eintrag weg, ist es gut
      var now = await this.supabase.from("entries").select("id").eq("id", id); if (now.error || now.data.length) throw r.error ? sbFail(r, "Der Eintrag wurde nicht gelöscht.") : conflictError();
    }
    if (who !== login) return {}; drop(id);
    return { warning: paths.length ? await this._dropFiles(paths, "Die angehängten Dateien blieben im Speicher.") : "" };
  };
  store._dropFiles = async function (paths, text) { try { var r = await this.supabase.storage.from("attachments").remove(paths); return r.error ? text : ""; } catch (e) { return text; } };

  // ============================================================================
  //  Anmeldung
  // ============================================================================
  store.sendOtp = async function (email) {
    var r = await this.supabase.auth.signInWithOtp({ email: email, options: { shouldCreateUser: (window.STANDORT_CONFIG || {}).shouldCreateUser === true, emailRedirectTo: location.origin + location.pathname } });
    if (r.error && (r.error.code === "otp_disabled" || /signups not allowed/i.test(r.error.message || ""))) throw new Error("Für diese Adresse gibt es noch kein Konto. Kaio kann sie freischalten.");
    if (r.error) throw sbFail({ error: r.error }, "Der Link wurde nicht gesendet.");
  };
  store.verifyOtp = async function (email, token) {
    var r = await this.supabase.auth.verifyOtp({ email: email, token: token, type: "email" }); if (r.error) throw sbFail({ error: r.error }, "Der Code ist falsch oder abgelaufen.");
  };
  store.signOut = async function () {
    if (this.mode !== "supabase") return; var r = await this.supabase.auth.signOut();
    // Nach einem Fehler gilt nur als abgemeldet, wer es wirklich ist: supabase-js kann «keine Sitzung» sagen und den Schlüssel
    // trotzdem behalten. Dann wäre beim nächsten Öffnen wieder angemeldet, wer sich eben abgemeldet glaubte.
    if (r && r.error) { var s = await this.supabase.auth.getSession(); if (s && s.data && s.data.session || localStorage.getItem(tokenKey(this._u))) throw sbFail({ error: r.error }, "Abmelden ging nicht."); }
    this.user = null; this._forget();
  };

  // ============================================================================
  //  Anhänge: privat gespeichert, Links gelten eine Stunde. In der Demo nur bis zum Neuladen.
  // ============================================================================
  store.files = async function (id) {
    if (this.isDemo()) return demoFiles[id] || [];
    if (!this.online) throw new Error("Anhänge gibt es erst wieder online.");
    var r = await this.supabase.from("attachments").select("*").eq("entry_id", id).order("created_at", { ascending: true });
    if (r.error) throw sbFail(r, "Die Anhänge konnten nicht geladen werden."); var l = r.data || []; if (!l.length) return [];
    var s = await this.supabase.storage.from("attachments").createSignedUrls(l.map(function (a) { return a.path; }), 3600); if (s.error) throw sbFail({ error: s.error }, "Die Anhänge konnten nicht geladen werden.");
    var by = {}; (s.data || []).forEach(function (x) { by[x.path] = x.signedUrl; });
    return l.map(function (a) { return { id: a.id, path: a.path, filename: a.filename || a.path, url: by[a.path] || "" }; });
  };
  store.addFile = async function (id, file) {
    if (this.isDemo()) { (demoFiles[id] = demoFiles[id] || []).push({ id: uid(), filename: file.name, url: URL.createObjectURL(file) }); return; }
    await mayWrite(); var box = this.supabase.storage.from("attachments"), path = id + "/" + Date.now() + "-" + file.name.replace(/[^\w.\-]+/g, "_");
    var up = await box.upload(path, file, { cacheControl: "3600", upsert: false, contentType: file.type || undefined }); if (up.error) throw sbFail({ error: up.error }, "Die Datei wurde nicht hochgeladen.");
    var ins = await this.supabase.from("attachments").insert({ entry_id: id, path: path, filename: file.name }).select().single(); if (!ins.error) return;
    // Antwort verloren: erst nachsehen, ob die Zeile steht. Die Datei darf nur weg, wenn sicher keine auf sie zeigt.
    if (netFail(ins)) { var row = await this.supabase.from("attachments").select("id").eq("path", path); if (row.error) throw failure("connection", "Keine Verbindung. Ob der Anhang gespeichert ist, ist unklar: bitte den Eintrag später noch einmal öffnen.", ins.error); if (row.data.length) return; }
    var left = true; try { left = !!(await box.remove([path])).error; } catch (e) { /* bleibt liegen */ }
    throw sbFail(ins, "Der Anhang wurde nicht gespeichert." + (left ? " Übrig blieb im Speicher: " + path : ""));
  };
  store.removeFile = async function (id, file) {
    if (this.isDemo()) { URL.revokeObjectURL(file.url); demoFiles[id] = (demoFiles[id] || []).filter(function (f) { return f.id !== file.id; }); return; }
    // Erst die Zeile, dann die Datei: bricht es dazwischen ab, liegt höchstens eine Datei zu viel da, nie ein Anhang, der nichts öffnet.
    await mayWrite(); var d = await this.supabase.from("attachments").delete().eq("id", file.id); if (d.error) throw sbFail(d, "Der Anhang wurde nicht gelöscht.");
    return { warning: await this._dropFiles([file.path], "Die Datei selbst blieb im Speicher.") };
  };
})(window.SO);
