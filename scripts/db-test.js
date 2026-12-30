/* Prüft die App gegen die Attrappe der Datenbank (scripts/fake-server.js): Anmeldung, neue und alte Felder,
   gleichzeitige Änderung, kein Netz. Läuft über scripts/pictures-server.py: /app/?test=db&db=new|old|out|off */
setTimeout(async function () {
  var out = [], bad = 0, q = new URLSearchParams(location.search), db = q.get("db"), W = SO.app, st = SO.store, srv = window.wrServer, phone = innerWidth < 900;
  function $(s) { return document.querySelector(s); } function all(s) { return [].slice.call(document.querySelectorAll(s)); }
  function ok(n, v) { if (!v) { bad++; out.push("FAIL " + n); } else out.push("ok " + n); }
  function wait(ms) { return new Promise(function (r) { var t = performance.now() + (ms || 30), c = new MessageChannel(); c.port1.onmessage = function () { if (performance.now() >= t) r(); else c.port2.postMessage(0); }; c.port2.postMessage(0); }); }
  async function until(f) { for (var i = 0; i < 300 && !f(); i++) await wait(10); return f(); }
  async function idle() { await wait(20); await until(function () { return !W.busy(); }); await wait(10); }
  function click(s) { var n = $(s); if (!n) { bad++; out.push("FAIL missing " + s); return; } n.click(); }
  function set(s, v) { var n = $(s); n.value = v; n.dispatchEvent(new Event("input", { bubbles: true })); }
  function shown(s) { var n = $(s); return !!n && !n.hidden && n.offsetWidth > 0; }
  function theirs(id, p) { var r = srv.rows.find(function (x) { return x.id === id; }); Object.assign(r, p, { updated_at: "t" + ++srv.stamp }); }
  try {
    if (db === "out") {
      ok("signed out: sign-in, no entries", await until(function () { return shown("#g-mail"); }) && !shown("#app") && !st.list().length); ok("loading screen gone", !$("#load"));
      if (q.get("link")) { ok("old sign-in link is explained", /gilt nicht mehr/.test($("#gate .err").textContent)); ok("key gone from the address", !location.hash); }
      set("#g-mail", "Wer@Example.org "); click("#gate .btn.main"); await until(function () { return /Postfach/.test($("#gate").textContent); }); ok("link sent to the address in small letters", srv.mail.email === "wer@example.org" && srv.mail.options.shouldCreateUser === false); ok("no code field, the mail has none", !$("#g-code"));
      srv.session = { user: { email: "wer@example.org" } }; srv.auth("SIGNED_IN", srv.session); ok("signed in: app with entries", await until(function () { return shown("#app"); }) && all("#start [data-id]").length > 10 && $("#gate").hidden);
      click("[data-acct]"); ok("account shows the mail", /wer@example\.org/.test($(".amenu").textContent)); click("[data-logout]"); ok("signed out again", await until(function () { return shown("#g-mail"); }) && !st.list().length && !localStorage.getItem("windrose-last"));
      srv.allowed = false; srv.session = { user: { email: "wer@example.org" } }; srv.auth("SIGNED_IN", srv.session); ok("not on the list", await until(function () { return /nicht freigeschaltet/.test($("#gate").textContent); }) && !shown("#app"));
    } else if (db === "off") {
      ok("no net: last state is shown", await until(function () { return shown("#app"); }) && all("#start [data-id]").length > 10); await until(function () { return /Keine Verbindung/.test($(".offline").textContent); }); ok("no net: line with the time", shown(".offline") && /Stand .*Uhr/.test($(".offline").textContent));
      W.detail("demo-01"); await wait(); click('[data-st="beworben"]'); await idle(); ok("no net: change refused in words", /Keine Verbindung/.test($(".toast").textContent) && W.get("demo-01").status === "offen" && $('[data-st="offen"]').getAttribute("aria-pressed") === "true");
      $("#note").value = "Angefangen"; srv.down = false; click("[data-retry]"); ok("back online", await until(function () { return st.online; }) && $(".offline").hidden); ok("started note survives", $("#note").value === "Angefangen"); click('[data-a="note"]'); await idle(); ok("then it saves", srv.rows[0].note === "Angefangen");
    } else {
      ok("entries are there", await until(function () { return shown("#app"); }) && st.online && $(".offline").hidden && all("#start [data-id]").length > 10); ok("sign-in key read, then gone from the address", !location.hash && (!q.get("link") || srv.sawHash)); ok("fields known: " + st.fields, st.fields === (db === "new"));
      W.detail("demo-01"); await wait(60); ok("old contact text readable", /Mira Seefeld, stand@example\.org/.test($(".who").textContent) && !!$('.who a[href="mailto:stand@example.org"]') && !!$('.who a[href^="tel:+4930"]')); ok("old cost text readable", /180 Euro/.test($("#detail").textContent));
      if (db === "old") {
        ok("no waiting list yet", !$('[data-st="warteliste"]')); click('.who [data-a="who"]'); await wait(60); ok("only fields the database knows", !$("#f-contact_name") && !$("#f-pay_by") && !!$("#f-contact") && !!$("#f-cost") && document.activeElement.id === "f-contact");
        set("#f-contact", "Neue Person, neu@example.org"); click("#form .btn.main"); await idle(); ok("saved in the old field", srv.rows[0].contact === "Neue Person, neu@example.org" && !("contact_name" in srv.sent));
      } else {
        ok("waiting list", !!$('[data-st="warteliste"]')); click('.who [data-a="who"]'); await wait(60); ok("old text stays in the form", $("#f-contact").value.indexOf("Mira") === 0 && $("#f-cost").value.indexOf("180") === 0); click("#form [data-close]");
        W.detail("demo-01"); await wait();
        theirs("demo-01", { note: "von der anderen Person" }); click('[data-st="beworben"]'); await idle(); ok("status beside a changed note: both stay", srv.rows[0].note === "von der anderen Person" && srv.rows[0].status === "beworben"); ok("sheet is fresh", $("#note").value === "von der anderen Person");
        theirs("demo-01", { status: "zugesagt" }); click('[data-st="wartet"]'); await idle(); ok("conflict: same field refused, new state shown", /anderen Person/.test($(".toast").textContent) && srv.rows[0].status === "zugesagt" && W.get("demo-01").status === "zugesagt"); click('[data-st="beworben"]'); await idle(); ok("second try goes through", srv.rows[0].status === "beworben");
        click('[data-a="edit"]'); await wait(); set("#f-city", "Meine Stadt"); theirs("demo-01", { city: "Andere Stadt" }); click("#form .btn.main"); await idle(); ok("form conflict", shown(".clash") && $("#f-city").value === "Meine Stadt"); click('[data-a="force"]'); await idle(); ok("overwrite on purpose", srv.rows[0].city === "Meine Stadt");
        click('[data-a="edit"]'); await wait(); set("#f-city", "Noch eine"); theirs("demo-01", { city: "Dritte Stadt" }); click("#form .btn.main"); await idle(); click('[data-a="reload"]'); await wait(); ok("or take theirs", $("#f-city").value === "Dritte Stadt" && !$(".clash")); click("#form [data-close]");
        W.detail("demo-02"); await wait(); $("#note").value = "Entwurf"; $("#note").focus(); theirs("demo-02", { status: "wartet" }); await st.refetch(); ok("live change: my note and focus stay", $("#note").value === "Entwurf" && document.activeElement.id === "note" && $('[data-st="wartet"]').getAttribute("aria-pressed") === "true");
        srv.rows = srv.rows.filter(function (r) { return r.id !== "demo-02"; }); await st.refetch(); ok("deleted by the other person", !W.S.sheet && /gelöscht/.test($(".toast").textContent) && /Entwurf/.test($(".toast.stick blockquote").textContent)); click("[data-drop]");
        srv.down = true; W.detail("demo-03"); await wait(); click('[data-st="beworben"]'); await idle(); ok("net gone while open", /Keine Verbindung/.test($(".toast").textContent) && W.get("demo-03").status === "offen"); srv.down = false; await st.refetch(); ok("online line gone", $(".offline").hidden);
      }
    }
    ok("no sideways scroll", document.documentElement.scrollWidth <= innerWidth);
  } catch (x) { bad++; out.push("FAIL stopped: " + x.message + " " + (x.stack || "").slice(0, 200)); }
  if (/[\u2013\u2014]/.test(document.body.innerText)) { bad++; out.push("FAIL dash in text"); }
  navigator.sendBeacon("/log?run=" + encodeURIComponent(q.get("run") || "x"), "TEST db=" + db + " " + innerWidth + ": " + out.filter(function (x) { return x[0] === "o"; }).length + " ok, " + bad + " bad " + out.filter(function (x) { return x[0] === "F"; }).join(" | "));
}, 300);
