/* Attrappe der Datenbank für die Prüfungen, im Speicher, mit erfundenen Einträgen. Es geht nie eine Anfrage hinaus.
   In node: require("./fake-server.js"). Im Browser: window.wrFake. */
(function (out) {
"use strict";
/* Attrappe: kann nur, was data.js braucht. fields: gibt es die neuen Spalten schon? */
function fake(o) {
  const s = Object.assign({ rows: [], fields: true, waitlist: true, allowed: true, session: { user: { email: "wer@example.org" } }, down: false, calls: [], stamp: 1 }, o);
  const NEW = ["organiser", "contact_name", "contact_role", "contact_email", "contact_phone", "contact_lang", "contact_note", "last_contact", "website", "answer_by", "pay_by", "setup_at", "cost_items", "currency"];
  const net = (f) => (s.down ? { error: { message: "TypeError: Failed to fetch" }, status: 0, data: null } : f());
  const err = (code, message, status) => ({ error: { code, message }, status: status || 400, data: null });
  function check(p) { const k = Object.keys(p).find((x) => !s.fields && NEW.includes(x)); if (k) return err("PGRST204", "Could not find the '" + k + "' column"); if (p.status === "warteliste" && !s.waitlist) return err("23514", 'violates check constraint "entries_status_check"'); }
  function from(table) {
    const q = { op: "select", eq_: [], eq(k, v) { q.eq_.push([k, v]); return q; }, select(c) { if (q.op === "select") q.cols = c; return q; }, order() { return q; }, limit() { return q; }, single() { q.one = true; return q; }, range(a, b) { q.part = [a, b]; return q; },
      insert(p) { q.op = "insert"; q.p = p; return q; }, update(p) { q.op = "update"; q.p = p; return q; }, delete() { q.op = "delete"; return q; },
      then(yes, no) { return Promise.resolve(net(run)).then(yes, no); } };
    function run() {
      s.calls.push(table + "." + q.op); if (table !== "entries") return { data: [], error: null, status: 200 };
      const hit = s.rows.filter((r) => q.eq_.every((x) => r[x[0]] === x[1]));
      if (q.op === "select") return q.cols === "website" && !s.fields ? err("42703", "column entries.website does not exist") : { data: hit.map((r) => Object.assign({}, r)).slice(q.part ? q.part[0] : 0, q.part ? q.part[1] + 1 : undefined).slice(0, s.max || 1000), count: hit.length, error: null, status: 200 };
      if (q.op === "delete") { s.rows = s.rows.filter((r) => !hit.includes(r)); return { data: hit, error: null, status: 200 }; }
      const e = check(q.p); if (e) return e; s.sent = q.p;
      if (q.op === "insert") { const r = Object.assign({ id: "neu" + s.stamp, updated_at: "t" + ++s.stamp }, s.fields ? Object.fromEntries(NEW.map((k) => [k, null])) : {}, q.p); s.rows.push(r); return { data: r, error: null, status: 201 }; }
      hit.forEach((r) => Object.assign(r, q.p, { updated_at: "t" + ++s.stamp })); return { data: hit, error: null, status: 200 };
    }
    return q;
  }
  s.client = { from, rpc: async () => net(() => ({ data: s.allowed, error: null, status: 200 })), channel: () => ({ on() { return this; }, subscribe() { return this; } }), storage: { from: () => ({}) },
    auth: { getSession: async () => ({ data: { session: s.session }, error: null }), onAuthStateChange: (f) => { s.auth = f; }, signOut: async () => { s.session = null; if (s.auth) s.auth("SIGNED_OUT", null); return {}; } } };
  return s;
}
out.wrFake = fake; if (typeof module === "object") module.exports = fake;
})(typeof window === "object" ? window : {});
