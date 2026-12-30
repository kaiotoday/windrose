/* Attrappe der Datenbank für die Prüfungen, im Speicher, mit erfundenen Einträgen. Es geht nie eine Anfrage hinaus.
   In node: require("./fake-server.js"). Im Browser: window.wrFake. */
(function (out) {
"use strict";
/* Attrappe: kann nur, was data.js braucht. fields: gibt es die neuen Spalten schon?
   Für schlechtes Netz, je Schlüssel wie "entries.insert", "files.remove" oder "rpc":
   lag[k]   so viele Millisekunden später kommt die Antwort (geschrieben und gelesen wird sofort)
   lost[k]  so viele Antworten gehen verloren, obwohl die Datenbank die Arbeit getan hat
   fail[k]  dieser Fehler statt der Arbeit, einmal je Eintrag der Liste
   hook     wird nach jeder Anfrage gerufen: hook(Schlüssel, Attrappe) */
function fake(o) {
  const s = Object.assign({ rows: [], att: [], box: {}, fields: true, waitlist: true, allowed: true, session: { user: { email: "wer@example.org" } }, down: false, calls: [], stamp: 1, lag: {}, lost: {}, fail: {}, hook: null }, o);
  const NEW = ["organiser", "contact_name", "contact_role", "contact_email", "contact_phone", "contact_lang", "contact_note", "last_contact", "website", "answer_by", "pay_by", "setup_at", "cost_items", "currency"];
  const GONE = () => ({ error: { message: "TypeError: Failed to fetch" }, status: 0, data: null });
  const err = (code, message, status) => ({ error: { code, message }, status: status || 400, data: null });
  const copy = (r) => JSON.parse(JSON.stringify(r));
  async function net(key, f) {
    s.calls.push(key); if (s.down) return GONE();
    let r = s.fail[key] && s.fail[key].length ? s.fail[key].shift() : f();
    if (s.lost[key] > 0) { s.lost[key]--; r = GONE(); }
    if (s.hook) s.hook(key, s);
    if (s.lag[key]) await new Promise((ok) => setTimeout(ok, s.lag[key]));
    return r;
  }
  function check(p) { const k = Object.keys(p).find((x) => !s.fields && NEW.includes(x)); if (k) return err("PGRST204", "Could not find the '" + k + "' column"); if (p.status === "warteliste" && !s.waitlist) return err("23514", 'violates check constraint "entries_status_check"'); }
  function from(table) {
    const q = { op: "select", eq_: [], eq(k, v) { q.eq_.push([k, v]); return q; }, gt(k, v) { q.gt_ = [k, v]; return q; }, select(c) { if (q.op === "select") q.cols = c; return q; }, order(k) { q.by = k; return q; }, limit(n) { q.max = n; return q; }, single() { q.one = true; return q; }, range(a, b) { q.part = [a, b]; return q; },
      insert(p) { q.op = "insert"; q.p = p; return q; }, update(p) { q.op = "update"; q.p = p; return q; }, delete() { q.op = "delete"; return q; },
      then(yes, no) { return net(table + "." + q.op, run).then(yes, no); } };
    function run() {
      if (table === "allowed_users") return { data: s.allowed ? [{ email: "wer@example.org" }] : [], error: null, status: 200 };
      const T = table === "attachments" ? "att" : "rows", hit = s[T].filter((r) => q.eq_.every((x) => r[x[0]] === x[1]) && (!q.gt_ || r[q.gt_[0]] > q.gt_[1]));
      if (q.op === "select") {
        if (T === "rows" && q.cols === "website" && !s.fields) return err("42703", "column entries.website does not exist");
        const l = q.by ? hit.slice().sort((a, b) => (a[q.by] < b[q.by] ? -1 : a[q.by] > b[q.by] ? 1 : 0)) : hit;
        return { data: copy(l.slice(q.part ? q.part[0] : 0, q.part ? q.part[1] + 1 : undefined).slice(0, Math.min(q.max || 1000, s.max || 1000))), count: hit.length, error: null, status: 200 };
      }
      if (q.op === "delete") { s[T] = s[T].filter((r) => !hit.includes(r)); if (T === "rows") s.att = s.att.filter((a) => !hit.some((r) => r.id === a.entry_id)); return { data: copy(hit), error: null, status: 200 }; }
      const e = T === "rows" && check(q.p); if (e) return e; s.sent = q.p;
      if (q.op === "insert") { const r = Object.assign({ id: "neu" + s.stamp, updated_at: "t" + ++s.stamp, created_by: s.session && s.session.user.email }, T === "rows" && s.fields ? Object.fromEntries(NEW.map((k) => [k, null])) : {}, q.p); s[T].push(r); return { data: copy(r), error: null, status: 201 }; }
      hit.forEach((r) => Object.assign(r, q.p, { updated_at: "t" + ++s.stamp })); return { data: copy(hit), error: null, status: 200 };
    }
    return q;
  }
  const files = { upload: (p, f) => net("files.upload", () => { s.box[p] = f; return { data: {}, error: null }; }), remove: (l) => net("files.remove", () => { l.forEach((p) => { delete s.box[p]; }); return { data: [], error: null }; }),
    createSignedUrls: (l) => net("files.sign", () => ({ data: l.map((p) => ({ path: p, signedUrl: p in s.box ? "https://nirgends.example.org/" + p : "" })), error: null })) };
  s.client = { from, rpc: () => net("rpc", () => ({ data: s.allowed, error: null, status: 200 })), channel: () => ({ on(a, b, f) { s.live = f; return this; }, subscribe() { return this; } }), storage: { from: () => files },
    auth: { getSession: async () => ({ data: { session: s.session }, error: null }), onAuthStateChange: (f) => { s.auth = f; }, signInWithOtp: async (o) => { s.mail = o; return s.otp || {}; }, signOut: async () => { s.session = null; if (s.auth) s.auth("SIGNED_OUT", null); return {}; } } };
  return s;
}
out.wrFake = fake; if (typeof module === "object") module.exports = fake;
})(typeof window === "object" ? window : {});
