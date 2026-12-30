/* Nichts, was jemand eintippt, darf verloren gehen oder doppelt gespeichert werden: die Datenschicht bei schlechtem Netz,
   bei zwei Personen zugleich und nach dem Abmelden. Der Server ist eine Attrappe. Aufruf: node scripts/test-saves.js */
"use strict";
const { ok, fails, wait, memory, load, fake, CFG, TOKEN, token, row, end } = require("./test-kit.js");
const NEW = { name: "Neuer Markt", lat: 47, lng: 8, deadline: "2027-03-01", cost_items: [["Stand", 180]] };
async function app(o, mem) { const f = fake(Object.assign({ rows: [row()] }, o)), m = mem || memory(TOKEN), w = load(CFG, m, f), st = w.SO.store; await st.init(); return { f, m, st, w }; }
const names = (f) => f.rows.filter((r) => r.name === "Neuer Markt").length;
/* Jeder Fall für sich: einer, der abbricht, hält die anderen nicht auf. */
const cases = {
  "Neu: gespeichert, aber das Nachladen scheitert": async () => {
    const { f, st } = await app(); f.fail["entries.select"] = Array(20).fill({ error: { message: "TypeError: Failed to fetch" }, status: 0, data: null });
    const r = await st.create(NEW, "f1"); ok("Neu: gilt als gespeichert", !!r && r.name === "Neuer Markt"); ok("Neu: sofort in der Liste, einmal in der Datenbank", !!st.getById(r.id) && names(f) === 1);
  },
  "Neu: Antwort verloren, Netz gleich wieder da": async () => { const { f, st } = await app(); f.lost["entries.insert"] = 1; const r = await st.create(NEW, "f1"); ok("Neu: der gespeicherte Eintrag wird gefunden", !!r && names(f) === 1 && !!st.getById(r.id)); },
  "Neu: Antwort verloren, Netz bleibt weg, nochmals drücken": async () => {
    const { f, st } = await app(); f.lost["entries.insert"] = 1; f.hook = (k) => { if (k === "entries.insert") f.down = true; };
    const e = await fails("Neu: unklar wird gesagt", () => st.create(NEW, "f1"), /unklar/); ok("Neu: Verbindungsfehler", e && e.kind === "connection");
    f.hook = null; f.down = false; const r = await st.create(Object.assign({}, NEW, { note: "noch dazu" }), "f1"); await wait(300); // sofort, ohne Nachladen von Hand
    ok("Neu: zweiter Druck macht keinen zweiten Eintrag", names(f) === 1); ok("Neu: was seither dazukam, ist drin", r.note === "noch dazu" && f.rows.find((x) => x.id === r.id).note === "noch dazu");
  },
  "Neu: Antwort verloren, die andere Person ändert den Eintrag schon": async () => {
    async function lost() { const a = await app(); a.f.lost["entries.insert"] = 1; a.f.hook = (k) => { if (k === "entries.insert") a.f.down = true; }; await a.st.create(NEW, "f1").catch(() => {}); a.f.hook = null; a.f.down = false; const r = a.f.rows.find((x) => x.name === "Neuer Markt"); Object.assign(r, { deadline: "2027-04-04", updated_at: "t90" }); return a; }
    let { f, st } = await lost(), r = await st.create(NEW, "f1"); ok("schon geändert: kein zweiter Eintrag, die Änderung bleibt", names(f) === 1 && r.deadline === "2027-04-04");
    ({ f, st } = await lost()); r = await st.create(Object.assign({}, NEW, { note: "dazu" }), "f1"); ok("schon geändert: Eigenes in einem anderen Feld kommt dazu", names(f) === 1 && r.deadline === "2027-04-04" && r.note === "dazu");
    ({ f, st } = await lost()); const e = await fails("schon geändert: dasselbe Feld wird gefragt", () => st.create(Object.assign({}, NEW, { deadline: "2027-05-05" }), "f1"), /anderen Person/); ok("schon geändert: Felder genannt", e && e.conflict && e.keys.join() === "deadline" && !!e.row && names(f) === 1);
    ({ f, st } = await app()); f.fail["entries.insert"] = [{ error: { message: "TypeError: Failed to fetch" }, status: 0, data: null }]; f.hook = (k) => { if (k === "entries.insert") f.down = true; }; await st.create(NEW, "f1").catch(() => {}); f.hook = null; f.down = false; f.rows.push(row({ id: "z", name: "Neuer Markt", lat: 47, lng: 8, created_by: "andere@example.org" }));
    await st.create(NEW, "f1"); ok("gleicher Name von der anderen Person ist nicht mein Eintrag", names(f) === 2);
  },
  "Neu: Antwort zweimal verloren": async () => {
    const { f, st } = await app(), P = Object.assign({}, NEW, { note: "dazu" }); f.lost["entries.insert"] = 1; f.hook = (k) => { if (k === "entries.insert") f.down = true; }; await st.create(NEW, "f1").catch(() => {}); f.down = false;
    f.lost["entries.update"] = 1; f.hook = (k) => { if (k === "entries.update") f.down = true; }; await fails("zweimal verloren: unklar", () => st.create(P, "f1"), /unklar/); f.hook = null; f.down = false; const r = await st.create(P, "f1"); ok("zweimal verloren: trotzdem ein Eintrag, mit allem", names(f) === 1 && r.note === "dazu");
  },
  "Neu: ein anderes Formular nach einem unklaren Speichern": async () => {
    const { f, st } = await app(); f.lost["entries.insert"] = 1; f.hook = (k) => { if (k === "entries.insert") f.down = true; }; await st.create(NEW, "f1").catch(() => {}); f.hook = null; f.down = false; await st.refetch();
    await st.create(Object.assign({}, NEW, { name: "Ganz anderer" }), "f2"); ok("Neu: das andere Formular überschreibt den ersten nicht", names(f) === 1 && f.rows.some((r) => r.name === "Ganz anderer"));
  },
  "Neu: Server lehnt ab": async () => { const { f, st } = await app(); f.fail["entries.insert"] = [{ error: { code: "23514", message: "violates check constraint" }, status: 400, data: null }]; await fails("Neu: Ablehnung ist nicht unklar", () => st.create(NEW, "f1"), /nicht gespeichert/); await st.create(NEW, "f1"); ok("Neu: danach geht es, einmal", names(f) === 1); },
  "Langsame Liste": async () => {
    const { f, st } = await app(); f.lag["entries.select"] = 600; f.hook = (k) => { if (/insert|update/.test(k) && f.live) setTimeout(f.live, 5); };
    const t = Date.now(), r = await st.create(NEW, "f1"); ok("Langsam: neuer Eintrag ist sofort da", !!st.getById(r.id)); ok("Langsam: Speichern wartet nicht auf die Liste", Date.now() - t < 400);
    const a = await st.update("a", { status: "beworben" }, "t1"); ok("Langsam: Änderung ist sofort da", st.getById("a").status === "beworben" && st.getById("a").updated_at === a.updated_at);
    let e = null; try { await st.update("a", { status: "wartet" }, st.getById("a").updated_at); } catch (x) { e = x; } ok("Langsam: zwei schnelle Klicks sind kein Konflikt", !e && f.rows[0].status === "wartet");
    await wait(1000); ok("Langsam: am Ende stimmt alles", st.getById("a").status === "wartet" && !!st.getById(r.id));
  },
  "Alte Antwort nach dem Speichern": async () => {
    const { f, st } = await app(); let gone = 0; f.lag["entries.select"] = 200; const old = st.refetch(); await wait(10); f.lag["entries.select"] = 0; const r = await st.create(NEW, "f1");
    st.subscribeChange(() => { if (!st.getById(r.id)) gone++; }); await old; await wait(350); ok("Alte Antwort nimmt den neuen Eintrag nicht weg", gone === 0 && !!st.getById(r.id));
  },
  "Ändern: Antwort verloren": async () => {
    let { f, st } = await app(); f.lost["entries.update"] = 1; let r = null; try { r = await st.update("a", { note: "meine" }, "t1"); } catch (x) { /* unten */ } ok("Ändern: gespeichert ist gespeichert", !!r && f.rows[0].note === "meine" && st.getById("a").note === "meine");
    ({ f, st } = await app()); f.lost["entries.update"] = 1; f.hook = (k) => { if (k === "entries.update") f.down = true; }; await fails("Ändern: unklar wird gesagt", () => st.update("a", { note: "meine" }, "t1"), /unklar/);
    f.hook = null; f.down = false; await st.refetch(); r = null; try { r = await st.update("a", { note: "meine" }, "t1"); } catch (x) { /* unten */ } ok("Ändern: der eigene Stand ist kein Konflikt", !!r && r.note === "meine");
    ({ f, st } = await app()); Object.assign(f.rows[0], { note: "von der anderen Person", updated_at: "t9" }); const e = await fails("Ändern: echter Konflikt bleibt einer", () => st.update("a", { note: "meine" }, "t1"), /anderen Person/); ok("Ändern: nichts überschrieben", e.conflict && f.rows[0].note === "von der anderen Person");
  },
  "Löschen: Antwort verloren": async () => { const { f, st } = await app(); f.lost["entries.delete"] = 1; let e = null; try { await st.remove("a", "t1"); } catch (x) { e = x; } ok("Löschen: weg ist weg " + (e && e.message), !e && !f.rows.length && !st.getById("a")); },
  "Nachladen holt sich selbst wieder ein": async () => { const { f, st } = await app(); st.retryAfter = 40; f.down = true; await st.refetch().catch(() => {}); ok("Netz weg: gemerkt", !st.online); f.down = false; await wait(400); ok("Netz wieder da: ohne Zutun online", st.online); },
  "Abmelden mit einer späten Antwort": async () => {
    let { f, m, st } = await app(); f.lag["entries.select"] = 120; const p = st.refetch().catch(() => {}); await wait(10); await st.signOut(); await p; await wait(200);
    ok("Abgemeldet: die späte Liste kommt nicht zurück", !st.user && !st.list().length && !st.online && !m.getItem("windrose-last"));
    ({ f, m, st } = await app()); f.lag["entries.insert"] = 120; const c = st.create(NEW, "f1").catch(() => {}); await wait(10); await st.signOut(); await c; await wait(350); ok("Abgemeldet: das späte Speichern bringt nichts zurück", !st.list().length && !m.getItem("windrose-last"));
    ({ f, m, st } = await app()); st.refetchSoon(); await st.signOut(); f.live(); await wait(600); ok("Abgemeldet: kein geplantes Nachladen mehr", !st.list().length && !m.getItem("windrose-last") && !st.online);
    f = fake({ rows: [row()] }); m = memory(TOKEN); st = load(CFG, m, f).SO.store; f.lag.rpc = 100; const i = st.init(); await wait(20); await st.supabase.auth.signOut(); await i; await wait(150); ok("Abgemeldet während der Prüfung: nichts geladen", !st.list().length && !m.getItem("windrose-last"));
  },
  "Abmelden ohne Netz": async () => {
    const { m, st } = await app(), A = st.supabase.auth; A.signOut = async () => ({ error: { message: "Failed to fetch" } }); A.getSession = async () => ({ data: { session: null }, error: { message: "Failed to fetch" } });
    await fails("Schlüssel noch da: nicht als abgemeldet melden", () => st.signOut(), /Abmelden ging nicht/); ok("Schlüssel noch da: weiter angemeldet", !!st.user && st.list().length === 1); m.removeItem("sb-nirgends-auth-token"); await st.signOut(); ok("Schlüssel weg: abgemeldet", !st.user && !st.list().length);
  },
  "Letzter Stand nur für die Person, der er gehört": async () => {
    const last = (o) => ({ "windrose-last": JSON.stringify(Object.assign({ at: new Date().toISOString(), fields: true, mail: "wer@example.org", entries: [row()] }, o)) });
    async function early(m) { const f = fake({ rows: [row()], down: true }), st = load(CFG, m, f).SO.store; let n = 0; await st.init(() => n++).catch(() => {}); return n + st.list().length; }
    ok("eigener Stand: sofort da", (await early(memory(Object.assign(last(), TOKEN)))) === 2);
    ok("andere Person angemeldet: nichts gezeigt", (await early(memory(Object.assign(last(), token("andere@example.org"))))) === 0); ok("Anmeldung ohne Person: nichts gezeigt", (await early(memory(Object.assign(last(), { "sb-nirgends-auth-token": "{}" })))) === 0);
    ok("Anmeldung eines anderen Projekts: nichts gezeigt", (await early(memory(Object.assign(last(), { "sb-fremd-auth-token": TOKEN["sb-nirgends-auth-token"] })))) === 0);
    ok("älter als 30 Tage: nichts gezeigt", (await early(memory(Object.assign(last({ at: new Date(Date.now() - 31 * 864e5).toISOString() }), TOKEN)))) === 0); ok("29 Tage alt: gezeigt", (await early(memory(Object.assign(last({ at: new Date(Date.now() - 29 * 864e5).toISOString() }), TOKEN)))) === 2);
  },
  "Zugriff nicht prüfbar": async () => {
    const busy = () => ({ error: { message: "Too many requests" }, status: 429, data: null }), f = fake({ rows: [row()] }); f.fail.rpc = [busy()]; f.fail["allowed_users.select"] = [busy()]; const m = memory(TOKEN), st = load(CFG, m, f).SO.store;
    const e = await fails("nicht prüfbar heisst nicht: gesperrt", () => st.init(), /antwortet nicht/); ok("nicht prüfbar: weiter angemeldet", e && e.kind === "connection" && !st.notAllowed && !!f.session);
  },
  "Anhang: Antwort verloren": async () => {
    const pdf = { name: "Plan.pdf", type: "application/pdf" }, no = { error: { code: "42501", message: "x" }, status: 400, data: null }; let { f, st } = await app(); f.lost["attachments.insert"] = 1; let e = null; try { await st.addFile("a", pdf); } catch (x) { e = x; }
    ok("Anhang: Zeile da, Datei da, kein Fehler", !e && f.att.length === 1 && f.att[0].path in f.box); ok("Anhang: lässt sich öffnen", !!(await st.files("a"))[0].url);
    ({ f, st } = await app()); f.lost["attachments.insert"] = 1; f.hook = (k) => { if (k === "attachments.insert") f.down = true; }; await fails("Anhang: unklar wird gesagt", () => st.addFile("a", pdf), /unklar/); ok("Anhang: die Datei bleibt, solange es unklar ist", f.att[0].path in f.box);
    ({ f, st } = await app()); f.fail["attachments.insert"] = [no]; await fails("Anhang: abgelehnt", () => st.addFile("a", pdf), /nicht gespeichert/); ok("Anhang: abgelehnt lässt nichts liegen", !f.att.length && !Object.keys(f.box).length);
  },
  "Anhang löschen": async () => {
    const pdf = { name: "Plan.pdf", type: "application/pdf" }, no = { error: { message: "x" }, status: 500, data: null }; let { f, st } = await app(); await st.addFile("a", pdf); let l = await st.files("a"); f.fail["attachments.delete"] = [no]; await fails("Anhang löschen: Fehler wird gesagt", () => st.removeFile("a", l[0]), /nicht gelöscht/);
    ok("Anhang löschen: nie eine Zeile ohne Datei", f.att.length === 1 && f.att[0].path in f.box); f.fail["files.remove"] = [no]; const r = await st.removeFile("a", l[0]).catch((x) => ({ error: x })); ok("Anhang löschen: Zeile weg, übrige Datei gemeldet", !f.att.length && r && /Speicher/.test(r.warning)); ok("Anhang löschen: Liste leer", !(await st.files("a")).length);
  },
  "Liste in Teilen, währenddessen wird gelöscht": async () => {
    const f = fake({ max: 2, rows: ["a", "b", "c", "d"].map((id) => row({ id, name: id })) }), st = load(CFG, memory(TOKEN), f).SO.store; f.hook = (k) => { if (k === "entries.select") { f.hook = null; f.rows = f.rows.filter((r) => r.id !== "a"); } };
    await st.init(); ok("in Teilen: keiner fehlt " + st.list().map((e) => e.id), ["b", "c", "d"].every((id) => st.getById(id)));
  },
  "Beträge": async () => {
    const S = load(CFG, memory()).SO, soll = { "1.250": 1250, "1.250,50": 1250.5, "12.50": 12.5, "12,5": 12.5, "1250": 1250, "1,250": 1250, "1,250.50": 1250.5, "12.345.678": 12345678, "1\u2019250.50": 1250.5, "1'250": 1250, "1 250,50": 1250.5, "0.250": 0.25, "0,5": 0.5, "180.-": 180, "1.250,-": 1250, "-50": -50, "1250.500": 1250.5 };
    Object.keys(soll).forEach((k) => ok("Betrag " + k + " ist " + soll[k] + ", nicht " + S.amount(k), S.amount(k) === soll[k])); ["", "abc", "1.25.0", "1,2,3", "1.250,50,1", "12.50 Euro", "1.2500,5", "."].forEach((k) => ok("kein Betrag: " + k, isNaN(S.amount(k))));
    ok("gespeicherter Betrag kommt gleich zurück", [1250, 12.5, 0.25, 1250.5, 99.99, 1000000].every((n) => S.amount(S.amountText(n)) === n)); ok("nie drei Stellen, die wie Tausender aussehen", S.amount(S.amountText(1.125)) === 1.13);
  },
  "Karten-Links": async () => {
    const S = load(CFG, memory()).SO, G = "https://www.google.com/maps/"; function is(n, t, a, b) { const m = S.coords(t); ok("Karte, " + n + ": " + (m && m.slice(1, 3)), a === null ? !m : !!m && +m[1] === a && +m[2] === b); }
    is("Nadel vor Bildmitte", G + "place/Markt/@47.0,8.0,10z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d47.3769!4d8.5417!16s", 47.3769, 8.5417); is("mehrere Orte: der letzte", G + "place/B/@47.0,8.0,10z/data=!4m9!3m1!3d46.1!4d7.1!3m5!8m2!3d47.2!4d8.2", 47.2, 8.2);
    is("Suche mit Nadel", G + "search/?api=1&query=47.5952%2C-122.3316", 47.5952, -122.3316); is("q vor Bildmitte", G + "@47.0,8.0,10z?q=47.3769,8.5417", 47.3769, 8.5417); is("nur Bildmitte", G + "@47.3769,8.5417,12z", 47.3769, 8.5417);
    is("Apple", "https://maps.apple.com/?ll=48.2082,16.3738&q=Markt", 48.2082, 16.3738); is("Apple, neu", "https://maps.apple.com/place?coordinate=48.2082,16.3738&name=Markt", 48.2082, 16.3738); is("Zahlenpaar", "47.3769, 8.5417", 47.3769, 8.5417); is("ausserhalb der Erde", G + "@97.0,8.0,10z", null); is("kein Ort", "Zürich", null);
  },
  "Anmelden legt keine Konten an": async () => {
    const { f, st, w } = await app(); await st.sendOtp("wer@example.org"); ok("ohne Angabe: kein neues Konto", f.mail.options.shouldCreateUser === false); w.STANDORT_CONFIG.shouldCreateUser = true; await st.sendOtp("wer@example.org"); ok("nur auf ausdrücklichen Wunsch", f.mail.options.shouldCreateUser === true);
    f.otp = { error: { code: "otp_disabled", message: "Signups not allowed for otp", status: 422 } }; await fails("unbekannte Adresse: verständlich", () => st.sendOtp("fremd@example.org"), /noch kein Konto.*Kaio/);
    const src = require("fs").readFileSync(require("path").join(__dirname, "../config.js"), "utf8"), win = {}; new Function("window", src)(win); ok("config.js: keine neuen Konten", win.STANDORT_CONFIG.shouldCreateUser === false);
  }
};
(async function () {
  for (const k of Object.keys(cases)) { try { await cases[k](); } catch (e) { ok(k + ": abgebrochen, " + e.message, false); } }
  end("Speichern");
})();
