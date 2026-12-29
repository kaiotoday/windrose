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
  // Nur wer auf diesem Gerät noch angemeldet ist, sieht den letzten Stand.
  function readLast() {
    try {
      var signedIn = Object.keys(localStorage).some(function (k) { return /^sb-.+-auth-token(\.0)?$/.test(k); });
      var l = signedIn && JSON.parse(localStorage.getItem(LAST_KEY)); return l && Array.isArray(l.entries) ? l : null;
    } catch (e) { return null; }
  }

  // ---------- Fehler ----------
  function failure(kind, text, original) { var e = new Error(text); e.kind = kind; e.original = original; return e; }
  function configError() { return failure("config", "Die Konfiguration ist unvollständig: config.js prüfen."); }
  function connectionError(o) { return failure("connection", "Der Server antwortet nicht.", o); }
  function netFail(r) { var s = r && typeof r.status === "number" ? r.status : 0; return s === 0 || s >= 500; }
  function conflictError() { var e = new Error("Von der anderen Person geändert."); e.conflict = true; return e; }
  function sbFail(res, text) {
    var err = res.error || {}, msg = err.message || "";
    if (err.code === "23514" && /status/.test(msg)) return new Error("Die Datenbank kennt «Warteliste» noch nicht. Kaio kann das freischalten.");
    if (/row-level security|not allowed|permission/i.test(msg)) return new Error("Kein Zugriff: diese E-Mail ist nicht freigeschaltet.");
    if (typeof res.status === "number" && netFail(res) || /failed to fetch|load failed|networkerror/i.test(msg)) return failure("connection", "Keine Verbindung. " + text, err);
    return new Error(text + (msg ? " (" + msg + ")" : ""));
  }
  function mayWrite() { if (!store.online) throw failure("connection", "Keine Verbindung: ändern geht erst wieder online."); }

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
    var last = readLast();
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
  store._forget = function () { dropLast(); entries = []; this.at = null; this.online = false; emit(onChange); };

  store._afterLogin = async function () {
    if (!(await this._checkAllowed())) {
      this.notAllowed = true; try { await this.supabase.auth.signOut(); } catch (e) { /* trotzdem abmelden */ }
      this.user = null; this._forget(); emit(onAuth); return;
    }
    this.notAllowed = false; await this.refetch(); this._live(); emit(onAuth);
  };
  // «Konnte nicht prüfen» ist etwas anderes als «nicht freigeschaltet»: sonst flöge bei schlechtem Netz jemand raus.
  store._checkAllowed = async function () {
    var r = await this.supabase.rpc("is_allowed"); if (!r.error) return !!r.data; if (netFail(r)) throw connectionError(r.error);
    var q = await this.supabase.from("allowed_users").select("email").limit(1); if (!q.error) return !!q.data && q.data.length > 0;
    if (netFail(q)) throw connectionError(q.error); return false;
  };

  var seq = 0, timer = null;
  store.refetch = async function () {
    if (this.mode !== "supabase") { emit(onChange); return; }
    // Supabase gibt je Anfrage höchstens 1000 Zeilen heraus, ohne etwas zu sagen: darum in Teilen, bis alle da sind.
    var my = ++seq, r, all = [], ids = {}, got;
    do { r = await this.supabase.from("entries").select("*", { count: "exact" }).order("id").range(all.length, all.length + 999); if (r.error || my !== seq) break; got = (r.data || []).filter(function (e) { return !ids[e.id] && (ids[e.id] = true); }); all = all.concat(got); } while (got.length && all.length < r.count);
    if (r.error) { var f = sbFail(r, "Die Einträge konnten nicht geladen werden."); if (f.kind === "connection" && my === seq) { this.online = false; emit(onChange); } throw f; }
    if (my !== seq) return; // eine neuere Anfrage läuft schon
    var rows = all, known = rows.length ? "website" in rows[0] : !(await this.supabase.from("entries").select("website").limit(1)).error;
    entries = rows; this.fields = known; this.online = true; this.at = new Date().toISOString(); saveLast(); emit(onChange);
  };
  store.refetchSoon = function () { var self = this; clearTimeout(timer); timer = setTimeout(function () { self.refetch().catch(function () { /* der Hinweis steht oben in der App */ }); }, 250); };
  store._live = function () {
    if (this._channel) return; var self = this;
    try { this._channel = this.supabase.channel("entries-realtime").on("postgres_changes", { event: "*", schema: "public", table: "entries" }, function () { self.refetchSoon(); }).subscribe(); }
    catch (e) { /* ohne Live-Verbindung: neu geladen wird auch beim Zurückkommen */ }
  };

  // ============================================================================
  //  Schreiben. Jede Änderung nennt den Stand, den sie gesehen hat (updated_at): so überschreibt niemand Fremdes.
  // ============================================================================
  store.create = async function (input) {
    var p = clean(input, this.fields);
    if (this.isDemo()) {
      var t = new Date().toISOString(), row = Object.assign({ id: uid(), status: "offen", archived: false, is_suggestion: false, created_at: t, updated_at: t }, p);
      demoSave(entries.concat(row)); return row;
    }
    mayWrite(); var r = await this.supabase.from("entries").insert(p).select().single();
    if (r.error) throw sbFail(r, "Der Eintrag wurde nicht gespeichert."); await this.refetch(); return r.data;
  };
  store.update = async function (id, patch, seen) {
    var p = clean(patch, this.fields);
    if (this.isDemo()) {
      var e = this.getById(id); if (!e) return null; var n = Object.assign({}, e, p, { updated_at: new Date().toISOString() });
      demoSave(entries.map(function (x) { return x === e ? n : x; })); return n;
    }
    mayWrite(); if (!seen) throw new Error("Interner Fehler: Änderung ohne Stand abgelehnt.");
    var r = await this.supabase.from("entries").update(p).eq("id", id).eq("updated_at", seen).select();
    if (r.error) throw sbFail(r, "Die Änderung wurde nicht gespeichert."); if (!r.data || !r.data.length) throw conflictError();
    await this.refetch(); return r.data[0];
  };
  store.remove = async function (id, seen) {
    if (this.isDemo()) { demoSave(entries.filter(function (e) { return e.id !== id; })); return {}; }
    mayWrite(); if (!seen) throw new Error("Interner Fehler: Löschen ohne Stand abgelehnt.");
    // Erst die Zeile (die Anhänge verschwinden mit), dann die Dateien: so zeigt nie ein Anhang ins Leere.
    var l = await this.supabase.from("attachments").select("path").eq("entry_id", id); if (l.error) throw sbFail(l, "Der Eintrag wurde nicht gelöscht.");
    var paths = (l.data || []).map(function (a) { return a.path; }), r = await this.supabase.from("entries").delete().eq("id", id).eq("updated_at", seen).select("id");
    if (r.error) throw sbFail(r, "Der Eintrag wurde nicht gelöscht."); if (!r.data || !r.data.length) throw conflictError();
    var warning = ""; if (paths.length) { try { var rm = await this.supabase.storage.from("attachments").remove(paths); if (rm.error) throw rm.error; } catch (e) { warning = "Die angehängten Dateien blieben im Speicher."; } }
    await this.refetch(); return { warning: warning };
  };

  // ============================================================================
  //  Anmeldung
  // ============================================================================
  store.sendOtp = async function (email) {
    var r = await this.supabase.auth.signInWithOtp({ email: email, options: { shouldCreateUser: (window.STANDORT_CONFIG || {}).shouldCreateUser !== false, emailRedirectTo: location.origin + location.pathname } });
    if (r.error) throw sbFail({ error: r.error }, "Der Link wurde nicht gesendet.");
  };
  store.verifyOtp = async function (email, token) {
    var r = await this.supabase.auth.verifyOtp({ email: email, token: token, type: "email" }); if (r.error) throw sbFail({ error: r.error }, "Der Code ist falsch oder abgelaufen.");
  };
  store.signOut = async function () {
    if (this.mode !== "supabase") return; var r = await this.supabase.auth.signOut(); if (r && r.error) throw sbFail({ error: r.error }, "Abmelden ging nicht."); this.user = null; this._forget();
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
    mayWrite(); var box = this.supabase.storage.from("attachments"), path = id + "/" + Date.now() + "-" + file.name.replace(/[^\w.\-]+/g, "_");
    var up = await box.upload(path, file, { cacheControl: "3600", upsert: false, contentType: file.type || undefined }); if (up.error) throw sbFail({ error: up.error }, "Die Datei wurde nicht hochgeladen.");
    var ins = await this.supabase.from("attachments").insert({ entry_id: id, path: path, filename: file.name }).select().single(); if (!ins.error) return;
    var left = true; try { left = !!(await box.remove([path])).error; } catch (e) { /* bleibt liegen */ }
    throw sbFail(ins, "Der Anhang wurde nicht gespeichert." + (left ? " Übrig blieb im Speicher: " + path : ""));
  };
  store.removeFile = async function (id, file) {
    if (this.isDemo()) { URL.revokeObjectURL(file.url); demoFiles[id] = (demoFiles[id] || []).filter(function (f) { return f.id !== file.id; }); return; }
    mayWrite(); var r = await this.supabase.storage.from("attachments").remove([file.path]); if (r.error) throw sbFail({ error: r.error }, "Die Datei wurde nicht gelöscht.");
    var d = await this.supabase.from("attachments").delete().eq("id", file.id); if (d.error) throw sbFail(d, "Der Anhang wurde nicht gelöscht.");
  };
})(window.SO);
