/* Gemeinsames für die Prüfungen ohne Browser: data.js in node laden, gegen die Attrappe, mit einem Speicher im Kopf. */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), root = path.join(__dirname, "..");
const kit = { good: 0, bad: 0, root };
kit.ok = function (name, v) { if (v) kit.good++; else { kit.bad++; console.log("FEHLER " + name); } };
kit.fails = async function (name, f, re) { try { await f(); kit.ok(name + " (ging durch)", false); } catch (e) { kit.ok(name + ": " + e.message, re.test(e.message)); return e; } };
kit.wait = (ms) => new Promise((r) => setTimeout(r, ms));
kit.memory = function (init) { const m = Object.assign({}, init); return new Proxy({ getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; } }, { ownKeys: () => Object.keys(m), getOwnPropertyDescriptor: (t, k) => (k in m ? { value: m[k], enumerable: true, configurable: true } : undefined), get: (t, k) => (k in t ? t[k] : m[k]) }); };
kit.load = function (cfg, storage, server) {
  const w = { STANDORT_CONFIG: cfg, supabase: server && { createClient: () => server.client }, crypto };
  const ctx = vm.createContext(Object.assign(w, { window: w, localStorage: storage, console, URL, setTimeout, clearTimeout, AbortController, location: { origin: "https://example.org", pathname: "/" }, fetch: async () => { if (!server || server.down) throw new TypeError("Failed to fetch"); return { status: 200 }; } }));
  for (const f of ["demo/seed-demo.js", "data.js"]) vm.runInContext(fs.readFileSync(path.join(root, f), "utf8"), ctx, { filename: f });
  return w;
};
kit.fake = require("./fake-server.js");
kit.CFG = { supabaseUrl: "https://nirgends.example.org", supabaseAnonKey: "nur-attrappe" };
/* So legt supabase-js die Anmeldung ab: ein Schlüssel je Projekt, darin die Person. */
kit.token = (mail) => ({ "sb-nirgends-auth-token": JSON.stringify({ access_token: "nur-attrappe", user: { id: "u-" + mail, email: mail } }) });
kit.TOKEN = kit.token("wer@example.org");
kit.row = (o) => Object.assign({ id: "a", name: "Markt A", category: "markt", status: "offen", deadline: null, contact: "alter Text", cost: "180", updated_at: "t1" }, o);
kit.end = function (name) { console.log(name + ": " + kit.good + " gut, " + kit.bad + " schlecht"); process.exit(kit.bad ? 1 : 0); };
module.exports = kit;
