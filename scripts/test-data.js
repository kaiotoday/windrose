/* Prüft die Datenschicht ohne Browser: Demo, Datenbank mit und ohne neue Felder, Konflikt, kein Netz.
   Der Server ist hier eine Attrappe im Speicher, es geht nie eine Anfrage hinaus. Aufruf: node scripts/test-data.js */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), root = path.join(__dirname, "..");
let good = 0, bad = 0;
function ok(name, v) { if (v) good++; else { bad++; console.log("FEHLER " + name); } }
async function fails(name, f, re) { try { await f(); ok(name + " (ging durch)", false); } catch (e) { ok(name + ": " + e.message, re.test(e.message)); return e; } }
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function memory(init) { const m = Object.assign({}, init); return new Proxy({ getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; } }, { ownKeys: () => Object.keys(m), getOwnPropertyDescriptor: (t, k) => (k in m ? { value: m[k], enumerable: true, configurable: true } : undefined), get: (t, k) => (k in t ? t[k] : m[k]) }); }
function load(cfg, storage, server) {
  const w = { STANDORT_CONFIG: cfg, supabase: server && { createClient: () => server.client }, crypto };
  const ctx = vm.createContext(Object.assign(w, { window: w, localStorage: storage, console, URL, setTimeout, clearTimeout, AbortController, location: { origin: "https://example.org", pathname: "/" }, fetch: async () => { if (!server || server.down) throw new TypeError("Failed to fetch"); return { status: 200 }; } }));
  for (const f of ["demo/seed-demo.js", "data.js"]) vm.runInContext(fs.readFileSync(path.join(root, f), "utf8"), ctx, { filename: f });
  return w;
}
const fake = require("./fake-server.js");
const CFG = { supabaseUrl: "https://nirgends.example.org", supabaseAnonKey: "nur-attrappe" }, TOKEN = { "sb-x-auth-token": "{}" };
const row = (o) => Object.assign({ id: "a", name: "Markt A", category: "markt", status: "offen", deadline: null, contact: "alter Text", cost: "180", updated_at: "t1" }, o);

(async function () {
  // Demo
  let mem = memory(), w = load({ supabaseUrl: "", supabaseAnonKey: "" }, mem), S = w.SO, st = S.store;
  await st.init(); ok("Demo: 34 Märkte", st.isDemo() && st.list().length === 34); ok("Demo: ohne Änderung nichts gespeichert", !mem.getItem("windrose-demo-2"));
  await st.update("demo-01", { status: "beworben" }); ok("Demo: Änderung gespeichert", JSON.parse(mem.getItem("windrose-demo-2"))[0].status === "beworben");
  const n = await st.create({ name: "<b>x</b>", lat: 1, lng: 2, link: "javascript:alert(1)", website: "https://example.org", status: "frei", category: "x", event_start: "2027-02-31", id: "böse", cost_items: [["Stand", 10], "kaputt", ["Strom", "abc"]] });
  ok("Demo: fremde Werte abgefangen", n.link === null && n.website === "https://example.org/" && n.status === "offen" && n.category === "sonstiges" && n.event_start === null && n.id !== "böse" && n.cost_items.length === 1);
  await st.remove(n.id); ok("Demo: gelöscht", st.list().length === 34); st.demoReset(); ok("Demo: zurückgesetzt", st.getById("demo-01").status === "offen");
  const text = JSON.stringify(st.list()); ok("Demo: nur erfundene Adressen", !(text.match(/[\w.]+@[\w.]+/g) || []).some((m) => !/@example\.org$/.test(m)) && !(text.match(/https?:\/\/[^/"]+/g) || []).some((m) => m !== "https://example.org"));
  ok("Status: verpasst", S.status({ status: "offen", deadline: "2020-01-01" }) === "verpasst" && S.status({ status: "beworben", deadline: "2020-01-01" }) === "beworben" && S.status({ status: "constructor" }) === "offen");
  ok("Datum: ungültig ist leer", S.pd("2027-02-30") === null && S.pd("") === null && S.days(null) === null); ok("Kosten als Text", S.costs({ cost_items: '[["a",1]]' })[0][1] === 1 && S.costs({ cost_items: "x" }).length === 0);
  // Konfiguration
  for (const c of [undefined, { supabaseUrl: "", supabaseAnonKey: "x" }, { supabaseUrl: "http://x.example.org", supabaseAnonKey: "x" }]) { const e = await fails("Konfiguration kaputt", () => load(c, memory(), fake()).SO.store.init(), /config\.js/); ok("nie still die Demo", e && e.kind === "config"); }
  // Datenbank ohne die neuen Felder
  let f = fake({ rows: [row()], fields: false, waitlist: false }); mem = memory(TOKEN); st = load(CFG, mem, f).SO.store; await st.init();
  ok("ohne Felder: erkannt", st.fields === false && st.online && st.list().length === 1); await st.update("a", { status: "beworben", contact_name: "Mira", website: "https://example.org" }, "t1"); ok("ohne Felder: nur Altes gesendet", !("contact_name" in f.sent) && f.rows[0].status === "beworben" && f.rows[0].contact === "alter Text");
  await fails("Warteliste nicht erlaubt", () => st.update("a", { status: "warteliste" }, f.rows[0].updated_at), /Warteliste/); const c = await st.create({ name: "B", lat: 1, lng: 1, pay_by: "2027-01-01" }); ok("ohne Felder: neu anlegen", c.name === "B");
  f = fake({ rows: [], fields: false }); st = load(CFG, memory(TOKEN), f).SO.store; await st.init(); ok("ohne Felder, leer: erkannt", st.fields === false); f = fake({ rows: [] }); st = load(CFG, memory(TOKEN), f).SO.store; await st.init(); ok("mit Feldern, leer: erkannt", st.fields === true);
  // Mit den neuen Feldern
  f = fake({ rows: [row({ website: null })] }); mem = memory(TOKEN); w = load(CFG, mem, f); st = w.SO.store; await st.init(); await st.update("a", { contact_name: "Mira", cost_items: [["Stand", 180]], pay_by: "" }, "t1"); ok("mit Feldern: gesendet", f.sent.contact_name === "Mira" && f.sent.pay_by === null && st.getById("a").contact === "alter Text");
  const e1 = await fails("Konflikt", () => st.update("a", { note: "x" }, "t1"), /anderen Person/); ok("Konflikt erkannt", e1.conflict && !f.rows[0].note); const e2 = await fails("Konflikt beim Löschen", () => st.remove("a", "t1"), /anderen Person/); ok("nichts gelöscht", e2.conflict && f.rows.length === 1); await fails("ohne Stand abgelehnt", () => st.update("a", { note: "x" }), /ohne Stand/);
  // Netz weg, während die App offen ist
  f.down = true; await fails("speichern ohne Netz", () => st.update("a", { note: "x" }, f.rows[0].updated_at), /Keine Verbindung/); await st.refetch().catch(() => {}); ok("ohne Netz: lesen geht", !st.online && st.list().length === 1); await fails("ohne Netz: schreiben gesperrt", () => st.create({ name: "x" }), /erst wieder online/);
  f.down = false; await st.refetch(); ok("wieder online", st.online);
  // Start ohne Netz: letzter Stand, nur zum Lesen
  f.down = true; let early = 0; st = load(CFG, mem, f).SO.store; await st.init(() => early++); ok("Start ohne Netz: letzter Stand", early === 1 && st.mode === "supabase" && !st.online && st.list().length === 1 && !!st.at);
  const mem2 = memory({ "windrose-last": mem.getItem("windrose-last") }); const e3 = await fails("ohne Anmeldung kein letzter Stand", () => load(CFG, mem2, f).SO.store.init(), /antwortet nicht/); ok("Verbindungsfehler", e3.kind === "connection");
  await fails("ohne Netz und ohne Stand: Fehler", () => load(CFG, memory(TOKEN), f).SO.store.init(), /antwortet nicht/); f.down = false;
  // Mehr als 1000 Einträge: Supabase gibt sie nur in Teilen heraus
  for (const max of [1000, 400]) { f = fake({ max, rows: Array.from({ length: 2300 }, (_, i) => row({ id: "n" + i })) }); st = load(CFG, memory(TOKEN), f).SO.store; await st.init(); ok("2300 Einträge in Teilen zu " + max, st.list().length === 2300 && new Set(st.list().map((e) => e.id)).size === 2300); }
  f = fake({ rows: [row()] }); st = load(CFG, mem, f).SO.store; await st.init();
  // Abmelden, nicht freigeschaltet, spätere Anmeldung
  st = load(CFG, mem, f).SO.store; await st.init(); await st.signOut(); ok("abgemeldet: nichts bleibt auf dem Gerät", st.list().length === 0 && !mem.getItem("windrose-last"));
  mem = memory(Object.assign({ "windrose-last": JSON.stringify({ at: "x", entries: [row()] }) }, TOKEN)); f = fake({ rows: [row()], allowed: false }); st = load(CFG, mem, f).SO.store; await st.init(); ok("nicht freigeschaltet: raus, nichts bleibt", st.notAllowed && !st.user && st.list().length === 0 && !mem.getItem("windrose-last"));
  f = fake({ rows: [row()], session: null }); st = load(CFG, memory(), f).SO.store; await st.init(); ok("ohne Anmeldung: nichts geladen", !st.user && !f.calls.length); f.session = { user: { email: "wer@example.org" } }; f.auth("SIGNED_IN", f.session); await wait(20); ok("nach dem Anmelden: Einträge da", st.list().length === 1 && st.online);
  console.log("Daten: " + good + " gut, " + bad + " schlecht"); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log("FEHLER abgebrochen: " + e.stack); process.exit(1); });
