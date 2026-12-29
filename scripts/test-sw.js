/* Prüft sw.js ohne Browser: Netz zuerst, sonst die gemerkte Datei, nichts Fremdes und kein Anmelde-Link im Speicher. */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), root = path.join(__dirname, "..");
let good = 0, bad = 0; function ok(n, v) { if (v) good++; else { bad++; console.log("FEHLER " + n); } }
const B = "https://windrose.example.org/", on = {}, store = new Map([["windrose-app-0", new Map()], ["fremd", new Map()]]);
let net = async (u) => ({ ok: true, status: 200, type: "basic", redirected: false, body: "neu " + u, clone() { return this; } });
const abs = (x) => new URL(typeof x === "string" ? x : x.url, B).href;
const caches = { open: async (n) => { if (!store.has(n)) store.set(n, new Map()); const m = store.get(n); return { addAll: async (l) => { for (const x of l) m.set(abs(x), { body: "alt " + abs(x) }); }, put: async (k, v) => { m.set(abs(k), v); }, match: async (k) => m.get(abs(k)) }; }, keys: async () => [...store.keys()], delete: async (k) => store.delete(k) };
const self = { addEventListener: (k, f) => { on[k] = f; }, location: new URL(B + "sw.js"), registration: { scope: B }, skipWaiting: async () => {}, clients: { claim: async () => {} } };
class Request { constructor(u) { this.url = abs(u); } }
vm.runInNewContext(fs.readFileSync(path.join(root, "sw.js"), "utf8"), { self, caches, Request, URL, AbortController, setTimeout, clearTimeout, fetch: (r) => net(abs(r)) });
async function life(k) { let p; on[k]({ waitUntil: (x) => { p = x; } }); await p; }
async function get(url, o) { let p = null; const w = []; on.fetch({ request: Object.assign({ url, method: "GET", mode: "cors" }, o), respondWith: (x) => { p = x; }, waitUntil: (x) => w.push(x) }); const r = p && await p; await Promise.all(w); return r; }
(async function () {
  await life("install"); await life("activate"); const m = store.get("windrose-app-1");
  ok("alte Fassung weg, Fremdes bleibt", !store.has("windrose-app-0") && store.has("fremd"));
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8"), need = [...html.matchAll(/<(?:script src|link rel="(?:stylesheet|preload|manifest|icon|apple-touch-icon)" href)="([^"]+)"/g)].map((x) => x[1]);
  ok("alles aus index.html ist gemerkt: " + need.filter((f) => !m.has(B + f)), need.length > 9 && need.every((f) => m.has(B + f)));
  ok("jede gemerkte Datei gibt es", [...m.keys()].every((k) => fs.existsSync(path.join(root, k.slice(B.length) || "index.html"))));
  ok("mit Netz: neue Fassung", (await get(B + "app.js")).body.startsWith("neu") && m.get(B + "app.js").body.startsWith("neu"));
  ok("fremder Server: nicht angefasst", (await get("https://nirgends.example.org/rest/v1/entries")) === null); ok("Schreiben: nicht angefasst", (await get(B + "x", { method: "POST" })) === null);
  await get(B + "?code=geheim", { mode: "navigate" }); ok("kein Anmelde-Link im Speicher", ![...m.keys()].some((k) => /geheim/.test(k)) && m.has(B));
  net = async () => { throw new TypeError("Failed to fetch"); };
  ok("ohne Netz: gemerkte Datei", (await get(B + "app.js")).body.startsWith("neu")); ok("ohne Netz: Start mit Anmelde-Link", !!(await get(B + "?code=x", { mode: "navigate" }))); ok("ohne Netz: index.html", !!(await get(B + "index.html", { mode: "navigate" })));
  let e = null; try { await get(B + "gibtsnicht.js"); } catch (x) { e = x; } ok("ohne Netz, unbekannt: Fehler", !!e);
  net = async () => ({ ok: false, status: 503, type: "basic" }); ok("Server kaputt: gemerkte Datei", !!(await get(B + "app.js")).body); net = async () => ({ ok: false, status: 404, type: "basic" }); ok("404 bleibt 404", (await get(B + "app.js")).status === 404 && m.get(B + "app.js").body);
  console.log("Start ohne Netz: " + good + " gut, " + bad + " schlecht"); process.exit(bad ? 1 : 0);
})();
