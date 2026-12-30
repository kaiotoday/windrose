/* Zwei Personen zugleich und schlechtes Netz, im Browser mit echten Klicks: nichts Getipptes geht verloren, nichts wird
   doppelt gespeichert, nichts Fremdes still überschrieben. Attrappe der Datenbank: /app/?test=saves&db=new */
setTimeout(async function () {
  var out = [], bad = 0, q = new URLSearchParams(location.search), W = SO.app, st = SO.store, srv = window.wrServer, phone = innerWidth < 900;
  function $(s) { return document.querySelector(s); } function all(s) { return [].slice.call(document.querySelectorAll(s)); }
  function ok(n, v) { if (!v) { bad++; out.push("FAIL " + n); } else out.push("ok " + n); }
  function wait(ms) { return new Promise(function (r) { var t = performance.now() + (ms || 30), c = new MessageChannel(); c.port1.onmessage = function () { if (performance.now() >= t) r(); else c.port2.postMessage(0); }; c.port2.postMessage(0); }); }
  async function until(f) { for (var i = 0; i < 300 && !f(); i++) await wait(10); return f(); }
  async function idle() { await wait(20); await until(function () { return !W.busy(); }); await wait(20); }
  function click(s) { var n = $(s); if (!n) { bad++; out.push("FAIL missing " + s); return false; } n.click(); return true; }
  function set(s, v) { var n = $(s); if (!n) { bad++; out.push("FAIL missing " + s); return; } n.value = v; n.dispatchEvent(new Event("input", { bubbles: true })); }
  function val(s) { var n = $(s); return n ? n.value : null; }
  function row(id) { return srv.rows.find(function (x) { return x.id === id; }); }
  function theirs(id, p) { Object.assign(row(id), p, { updated_at: "t" + ++srv.stamp }); }
  function named(n) { return srv.rows.filter(function (r) { return r.name === n; }).length; }
  function toast() { var n = $("#toasts"); return n ? n.textContent : ""; }
  /* Jeder Fall beginnt sauber und bricht nur sich selbst ab. */
  async function part(name, f) { try { srv.lag = {}; srv.lost = {}; srv.hook = null; srv.down = false; await idle(); W.close(); await st.refetch(); await f(); } catch (x) { bad++; out.push("FAIL " + name + " stopped: " + x.message + " " + (x.stack || "").slice(0, 160)); } }
  function blank(id) { theirs(id, { note: "", visit_start: null, visit_end: null, status: "offen" }); }
  async function open(id) { blank(id); await st.refetch(); W.detail(id); await wait(); }
  await until(function () { return st.online && $("#app") && !$("#app").hidden; });

  await part("note, live", async function () {
    await open("demo-01"); set("#note", "Meine Notiz"); theirs("demo-01", { note: "Notiz der anderen" }); await st.refetch(); await wait(); ok("note: my text stays when the other note arrives", val("#note") === "Meine Notiz");
    if ($('[data-a="note"]')) click('[data-a="note"]'); await idle(); ok("note: the other one is not overwritten without a question", row("demo-01").note === "Notiz der anderen"); ok("note: the question stands instead of the button", !$('[data-a="note"]')); ok("note: both are shown", val("#note") === "Meine Notiz" && !!$("#detail .clash") && /Notiz der anderen/.test($("#detail .clash").textContent));
    click('#detail .clash [data-a="both"]'); await idle(); ok("note: keep both", /Notiz der anderen[\s\S]*Meine Notiz/.test(row("demo-01").note) && !$("#detail .clash") && val("#note") === row("demo-01").note);
  });
  await part("note, not live", async function () {
    await open("demo-01"); set("#note", "Meine Notiz"); theirs("demo-01", { note: "Andere, noch nicht da" }); click('[data-a="note"]'); await idle(); ok("note: my text survives the conflict", val("#note") === "Meine Notiz" && row("demo-01").note === "Andere, noch nicht da" && !!$("#detail .clash")); ok("note: the question is said, seen and has the focus", /Beide Fassungen/.test(toast()) && $("#detail .clash").contains(document.activeElement) && $("#detail .clash").getBoundingClientRect().top >= 0 && $("#detail .clash").getBoundingClientRect().top < innerHeight);
    click('#detail .clash [data-a="mine"]'); await idle(); ok("note: mine on purpose", row("demo-01").note === "Meine Notiz" && !$("#detail .clash"));
    set("#note", "Noch eine"); theirs("demo-01", { note: "Dritte" }); await st.refetch(); await wait(); click('#detail .clash [data-a="theirs"]'); await wait(); ok("note: theirs on purpose", val("#note") === "Dritte" && row("demo-01").note === "Dritte" && !$("#detail .clash"));
  });
  await part("note, other field", async function () { await open("demo-01"); set("#note", "Nur die Notiz"); theirs("demo-01", { city: "Neustadt" }); click('[data-a="note"]'); await idle(); ok("note: a change elsewhere is no conflict", row("demo-01").note === "Nur die Notiz" && row("demo-01").city === "Neustadt" && !$("#detail .clash")); });
  await part("visit", async function () {
    await open("demo-01"); set("#v1", "2027-05-01"); set("#v2", "2027-05-02"); theirs("demo-01", { visit_start: "2027-06-01", visit_end: "2027-06-03" }); await st.refetch(); await wait(); if ($('[data-a="visit"]')) click('[data-a="visit"]'); await idle();
    ok("visit: not overwritten without a question", row("demo-01").visit_start === "2027-06-01" && val("#v1") === "2027-05-01" && /1\. bis 3\. Juni/.test(($("#detail .clash") || {}).textContent)); click('#detail .clash [data-a="mine"]'); await idle(); ok("visit: mine on purpose", row("demo-01").visit_start === "2027-05-01" && row("demo-01").visit_end === "2027-05-02");
  });
  await part("typing while saving", async function () {
    await open("demo-01"); srv.lag["entries.update"] = 150; set("#note", "Anfang"); click('[data-a="note"]'); await wait(40); set("#note", "Anfang und mehr"); await idle(); await wait(60);
    ok("note: typed while saving stays", row("demo-01").note === "Anfang" && val("#note") === "Anfang und mehr"); ok("note: my own save is not somebody else", !$("#detail .clash")); click('[data-a="note"]'); await idle(); ok("note: then it saves too", row("demo-01").note === "Anfang und mehr");
    srv.lag = {}; await open("demo-02"); srv.lag["entries.update"] = 150; click('#detail [data-a="edit"]'); await wait(); set("#f-city", "Erste Stadt"); click("#form .btn.main"); await wait(40); set("#f-note", "noch schnell"); await idle(); await wait(60);
    ok("form: typed while saving stays", W.S.sheet === "form" && val("#f-note") === "noch schnell" && row("demo-02").city === "Erste Stadt" && W.S.dirty); click("#form .btn.main"); await idle(); ok("form: then it saves too", row("demo-02").note === "noch schnell" && W.S.sheet === "detail");
  });
  await part("lost answer, note", async function () {
    await open("demo-01"); srv.lost["entries.update"] = 1; srv.hook = function (k) { if (k === "entries.update") srv.down = true; }; set("#note", "Unterwegs"); click('[data-a="note"]'); await idle(); ok("lost answer: text stays, said plainly", val("#note") === "Unterwegs" && /unklar/.test(toast()));
    srv.hook = null; srv.down = false; set("#note", "Unterwegs, weiter"); click('[data-a="note"]'); await idle(); ok("lost answer: no false conflict", row("demo-01").note === "Unterwegs, weiter" && !$("#detail .clash"));
  });
  async function fresh(name) { W.close(); click(phone ? ".tabnew" : ".acct [data-new]"); await wait(60); set("#f-name", name); $("#form details").open = true; set("#f-lat", "47.1"); set("#f-lng", "8.1"); }
  await part("new, reload fails", async function () {
    await fresh("Markt Eins"); srv.fail["entries.select"] = Array(3).fill({ error: { message: "TypeError: Failed to fetch" }, status: 0, data: null }); click("#form .btn.main"); await idle(); ok("new: saved is saved, form closes", named("Markt Eins") === 1 && W.S.sheet === "detail" && /Markt Eins/.test($("#detail").textContent)); srv.fail = {};
  });
  await part("new, slow list", async function () { await fresh("Markt Zwei"); srv.lag["entries.select"] = 500; srv.hook = function (k) { if (k === "entries.insert") setTimeout(srv.live, 5); }; click("#form .btn.main"); await idle(); await wait(60); ok("new: slow line, form closes at once", W.S.sheet === "detail" && named("Markt Zwei") === 1); await wait(700); });
  await part("new, lost answer", async function () {
    await fresh("Markt Drei"); srv.lost["entries.insert"] = 1; srv.hook = function (k) { if (k === "entries.insert") srv.down = true; }; click("#form .btn.main"); await idle(); ok("new: unclear is said, the form keeps everything", W.S.sheet === "form" && /unklar/.test($("#form .err").textContent) && val("#f-name") === "Markt Drei");
    srv.hook = null; srv.down = false; set("#f-note", "zweiter Versuch"); click("#form .btn.main"); await idle(); ok("new: second press, still one entry", named("Markt Drei") === 1 && W.S.sheet === "detail"); ok("new: with the last text", srv.rows.find(function (r) { return r.name === "Markt Drei"; }).note === "zweiter Versuch");
  });
  await part("new, lost answer, changed meanwhile", async function () {
    await fresh("Markt Zwilling"); set("#f-city", "Altstadt"); set("#f-deadline", "2027-03-01"); srv.lost["entries.insert"] = 1; srv.hook = function (k) { if (k === "entries.insert") srv.down = true; }; click("#form .btn.main"); await idle(); srv.hook = null; srv.down = false;
    var r = srv.rows.find(function (x) { return x.name === "Markt Zwilling"; }); theirs(r.id, { city: "Neustadt", deadline: "2027-04-04" }); set("#f-deadline", "2027-05-05"); click("#form .btn.main"); await idle(); ok("new, changed meanwhile: asked, not doubled", named("Markt Zwilling") === 1 && !!$("#form .clash") && row(r.id).deadline === "2027-04-04");
    click('#form [data-a="force"]'); await idle(); ok("new, changed meanwhile: mine only where I changed it again", named("Markt Zwilling") === 1 && row(r.id).deadline === "2027-05-05" && row(r.id).city === "Neustadt" && W.S.sheet === "detail");
  });
  await part("new, typing while saving", async function () { await fresh("Markt Vier"); srv.lag["entries.insert"] = 150; click("#form .btn.main"); await wait(40); set("#f-note", "nachgereicht"); await idle(); await wait(60); ok("new: typed while saving stays", W.S.sheet === "form" && val("#f-note") === "nachgereicht"); click("#form .btn.main"); await idle(); ok("new: becomes a change, not a second entry", named("Markt Vier") === 1 && srv.rows.find(function (r) { return r.name === "Markt Vier"; }).note === "nachgereicht"); });
  await part("form, both", async function () {
    await open("demo-02"); click('#detail [data-a="edit"]'); await wait(); set("#f-city", "Meine Stadt"); theirs("demo-02", { contact_phone: "+41 00 000 12 34" }); click("#form .btn.main"); await idle(); ok("form: different fields, both stay", row("demo-02").city === "Meine Stadt" && row("demo-02").contact_phone === "+41 00 000 12 34" && W.S.sheet === "detail");
    click('#detail [data-a="edit"]'); await wait(); set("#f-city", "Zweite von mir"); set("#f-note", "auch von mir"); theirs("demo-02", { city: "Zweite von dort", contact_role: "Leitung" }); click("#form .btn.main"); await idle();
    ok("form: same field, both shown", !!$("#form .clash") && /Zweite von mir/.test($("#form .clash").textContent) && /Zweite von dort/.test($("#form .clash").textContent) && row("demo-02").city === "Zweite von dort"); click('#form [data-a="reload"]'); await wait(); ok("form: take theirs, my other text stays", val("#f-city") === "Zweite von dort" && val("#f-note") === "auch von mir" && val("#f-contact_role") === "Leitung" && !$("#form .clash") && W.S.dirty);
    click("#form .btn.main"); await idle(); ok("form: and saves", row("demo-02").note === "auch von mir" && row("demo-02").city === "Zweite von dort");
    click('#detail [data-a="edit"]'); await wait(); set("#f-city", "Dritte von mir"); theirs("demo-02", { city: "Dritte von dort", contact_role: "Büro" }); click("#form .btn.main"); await idle(); click('#form [data-a="force"]'); await idle(); ok("form: mine on purpose, only that field", row("demo-02").city === "Dritte von mir" && row("demo-02").contact_role === "Büro");
  });
  await part("form, deleted", async function () {
    await fresh("Markt Fünf"); click("#form .btn.main"); await idle(); click('#detail [data-a="edit"]'); await wait(); set("#f-note", "viel Text"); srv.rows = srv.rows.filter(function (r) { return r.name !== "Markt Fünf"; }); click("#form .btn.main"); await idle(); ok("form: entry deleted, my text stays", W.S.sheet === "form" && val("#f-note") === "viel Text" && /gelöscht/.test($("#form").textContent));
    click("#form .btn.main"); await idle(); ok("form: saving makes it again", named("Markt Fünf") === 1 && srv.rows.find(function (r) { return r.name === "Markt Fünf"; }).note === "viel Text");
  });
  function gone(id) { srv.rows = srv.rows.filter(function (r) { return r.id !== id; }); }
  async function made(name, p) { await fresh(name); click("#form .btn.main"); await idle(); var r = srv.rows.find(function (x) { return x.name === name; }); if (p) { theirs(r.id, p); await st.refetch(); W.detail(r.id); await wait(); } return r.id; }
  await part("note, deleted", async function () {
    var id = await made("Markt Weg"); set("#note", "Lange Notiz"); gone(id); click('[data-a="note"]'); await idle(); ok("deleted while saving: my note is still there to copy", /Lange Notiz/.test(toast()) && /kopieren/.test(toast())); W.detail("demo-03"); click('#detail [data-st="beworben"]'); await idle(); ok("deleted: another message does not take it away", /Lange Notiz/.test(toast())); click("#toasts [data-drop]"); ok("deleted: thrown away on purpose", !/Lange Notiz/.test(toast()));
    id = await made("Markt Weg Zwei"); set("#note", "Andere Notiz"); W.close(); gone(id); await st.refetch(); await wait(); ok("deleted after closing: said too", /Andere Notiz/.test(toast())); click("#toasts [data-drop]"); id = await made("Markt Weg Drei"); set("#note", "egal"); click('[data-a="del"]'); click('[data-a="del"]'); await idle(); ok("deleted by me: no fuss", named("Markt Weg Drei") === 0 && !/egal/.test(toast()));
  });
  await part("picking", async function () {
    await fresh("Markt beim Tippen"); set("#f-note", "alles noch da"); click('[data-a="pick"]'); await wait(60); click(phone ? ".tabnew" : ".acct [data-new]"); await wait(60); ok("picking: new entry does not throw the form away", W.S.sheet === "form" && val("#f-name") === "Markt beim Tippen" && val("#f-note") === "alles noch da");
    if (!phone) { click('[data-a="pick"]'); await wait(60); click("#list .rows .row"); await wait(60); ok("picking: a line leads back to the form", W.S.sheet === "form" && val("#f-note") === "alles noch da"); }
  });
  await part("queued click", async function () { await open("demo-03"); srv.lag["entries.update"] = 150; W.detail("demo-05"); await wait(); click('#detail [data-st="' + (row("demo-05").status === "beworben" ? "wartet" : "beworben") + '"]'); W.detail("demo-03"); await wait(); click('#detail [data-st="beworben"]'); theirs("demo-03", { status: "zugesagt" }); var r = st.refetch(); await wait(60); await r; await idle(); await wait(200); await idle(); ok("queued: a change that came in between stays", row("demo-03").status === "zugesagt"); });
  await part("form, third version", async function () {
    await open("demo-02"); click('#detail [data-a="edit"]'); await wait(); set("#f-city", "Meine"); theirs("demo-02", { city: "V1" }); click("#form .btn.main"); await idle(); theirs("demo-02", { city: "V2" }); await st.refetch(); click('#form [data-a="force"]'); await idle(); ok("form: a version I never saw is asked again", row("demo-02").city === "V2" && /V2/.test(($("#form .clash") || {}).textContent)); click('#form [data-a="force"]'); await idle(); ok("form: then mine", row("demo-02").city === "Meine");
  });
  await part("form beside two versions", async function () { await open("demo-01"); set("#note", "Meine Fassung"); theirs("demo-01", { note: "Andere Fassung" }); await st.refetch(); await wait(); click('#detail .foot [data-a="edit"]'); await wait(); set("#f-note", "Andere Fassung, ergänzt"); click("#form .btn.main"); await idle(); ok("two versions: mine survives the form", val("#note") === "Meine Fassung" && !!$("#detail .clash") && row("demo-01").note === "Andere Fassung, ergänzt"); click('#detail [data-a="theirs"]'); await wait(); });
  await part("form, field gone", async function () {
    var id = await made("Markt Alt", { contact: "alter Text", city: "Alt" }); click('#detail [data-a="edit"]'); await wait(); set("#f-contact", ""); set("#f-note", "bleibt da"); set("#f-city", "Von mir"); theirs(id, { contact: "", city: "Von dort" }); click("#form .btn.main"); await idle(); click('#form [data-a="reload"]'); await wait(); ok("form: a field that no longer exists stops nothing", val("#f-note") === "bleibt da" && val("#f-city") === "Von dort" && W.S.dirty);
  });
  await part("form, costs", async function () { var id = await made("Markt Teuer", { cost_items: [["Stand", 100]] }); click('#detail [data-a="edit"]'); await wait(); all("#form .crow input")[1].value = "1.250"; theirs(id, { cost_items: [["Stand", 200]] }); click("#form .btn.main"); await idle(); ok("form: my costs are shown as they will be saved", /1\u2019250/.test(($("#form .clash") || {}).textContent) && /200/.test($("#form .clash").textContent)); });
  await part("undo", async function () {
    await open("demo-03"); click('#detail [data-st="beworben"]'); await idle(); theirs("demo-03", { status: "zugesagt" }); await st.refetch(); click(".toast button"); await idle(); ok("undo: a newer change of the other person stays", row("demo-03").status === "zugesagt" && /seither/.test(toast()));
    blank("demo-03"); await st.refetch(); click('#detail [data-st="beworben"]'); await idle(); theirs("demo-03", { status: "wartet" }); click(".toast button"); await idle(); ok("undo: also when it has not arrived yet", row("demo-03").status === "wartet");
    blank("demo-03"); await st.refetch(); click('#detail [data-st="beworben"]'); await idle(); theirs("demo-03", { city: "Woanders" }); click(".toast button"); await idle(); ok("undo: works beside a change elsewhere", row("demo-03").status === "offen" && row("demo-03").city === "Woanders");
  });
  await part("two quick clicks", async function () { await open("demo-03"); srv.lag["entries.update"] = 80; click('#detail [data-st="beworben"]'); click('#detail [data-st="wartet"]'); await idle(); await until(function () { return row("demo-03").status === "wartet"; }); await idle(); ok("status: the second click counts, no false conflict " + toast(), row("demo-03").status === "wartet" && !/anderen Person/.test(toast())); });
  await part("closing", async function () {
    await open("demo-01"); set("#note", "Halb fertig"); W.detail("demo-03"); await wait(); W.detail("demo-01"); await wait(); ok("closing: the started note is there again", val("#note") === "Halb fertig"); click("#detail [data-close]"); ok("closing: it is said", /[Nn]icht gespeichert/.test(toast())); var ev = new Event("beforeunload", { cancelable: true }); dispatchEvent(ev); ok("closing: the browser asks before leaving", ev.defaultPrevented);
    click(".toast button"); await wait(); ok("closing: one tap back", W.S.sheet === "detail" && val("#note") === "Halb fertig"); click('[data-a="note"]'); await idle(); click("#detail [data-close]"); ok("closing: saved is quiet", row("demo-01").note === "Halb fertig" && !/nicht gespeichert/.test(toast())); ev = new Event("beforeunload", { cancelable: true }); dispatchEvent(ev); ok("closing: nothing open, no question", !ev.defaultPrevented);
    await open("demo-01"); set("#note", "Ins Formular"); click('#detail [data-a="edit"]'); await wait(); ok("closing: the form takes the started note along", val("#f-note") === "Ins Formular"); click("#form .btn.main"); await idle(); ok("closing: saved from there", row("demo-01").note === "Ins Formular" && val("#note") === "Ins Formular");
  });
  await part("caret", async function () { await open("demo-01"); set("#note", "Anfang Ende"); $("#note").focus(); $("#note").setSelectionRange(6, 6); theirs("demo-05", { city: "Ganz woanders" }); await st.refetch(); await wait(); ok("caret: another entry changes, the cursor stays", document.activeElement === $("#note") && $("#note").selectionStart === 6); theirs("demo-01", { city: "Hier" }); await st.refetch(); await wait(); ok("caret: this entry changes, the cursor stays", document.activeElement.id === "note" && $("#note").selectionStart === 6 && val("#note") === "Anfang Ende"); });
  await part("dates", async function () {
    theirs("demo-04", { dates_text: "20. bis 22. November", event_start: "2027-11-20", event_end: "2027-11-22" }); await st.refetch(); W.detail("demo-04"); await wait(); click('#detail [data-a="edit"]'); await wait(); set("#f-event_start", "2027-12-04"); set("#f-event_end", "2027-12-05"); click("#form .btn.main"); await idle();
    ok("dates: the new ones show " + $("#detail .where").textContent, /4\. bis 5\. Dez/.test($("#detail .where").textContent) && !/November/.test($("#detail").textContent)); click('#detail [data-a="edit"]'); await wait(); set("#f-event_start", "2027-12-11"); set("#f-event_end", "2027-12-12"); set("#f-dates_text", "zweites Adventswochenende"); click("#form .btn.main"); await idle(); ok("dates: a new text of mine stays", row("demo-04").dates_text === "zweites Adventswochenende");
    click('#detail [data-a="edit"]'); await wait(); set("#f-event_start", "2027-12-18"); set("#f-event_start", "2027-12-11"); ok("dates: back to the old date, the text is back", val("#f-dates_text") === "zweites Adventswochenende");
  });
  await part("amount", async function () {
    await open("demo-04"); click('#detail [data-a="edit"]'); await wait(); var i = all("#form .crow input"); i[1].value = "1.250"; i[1].dispatchEvent(new Event("input", { bubbles: true })); ok("amount: 1.250 is a thousand, seen while typing", /1\u2019250/.test($("#form .csum").textContent)); click("#form .btn.main"); await idle(); ok("amount: saved so", row("demo-04").cost_items && row("demo-04").cost_items[0][1] === 1250);
    theirs("demo-04", { cost_items: [["Stand", 1.125]] }); await st.refetch(); W.detail("demo-04"); await wait(); click('#detail [data-a="edit"]'); await wait(); set("#f-city", "Betragstadt"); click("#form .btn.main"); await idle(); ok("amount: untouched stays as it is", row("demo-04").cost_items[0][1] === 1.125);
  });
  await part("map", async function () {
    theirs("demo-01", { name: "Alter Name" }); await st.refetch(); click((phone ? ".tabs" : ".views") + ' [data-go="map"]'); await wait(400); W.detail("demo-01"); await wait(400); function pin() { var n = $('.pin[data-id="demo-01"]'); return n ? n.getAttribute("aria-label") + "|" + n.textContent : ""; }
    ok("map: the pin has its name " + pin(), /Alter Name/.test(pin())); theirs("demo-01", { name: "Neuer Name" }); await st.refetch(); await wait(400); ok("map: a new name shows at once " + pin(), /Neuer Name/.test(pin()) && !/Alter Name/.test(pin()));
  });
  await part("person", async function () {
    theirs("demo-05", { contact_name: "Alex Muster", contact_email: "erste@example.org", contact_phone: "" }); theirs("demo-06", { contact_name: "Alex Muster", contact_email: "zweite@example.org", contact_phone: "" }); await st.refetch(); W.detail("demo-06"); await wait(); click('#detail [data-a="edit"]'); await wait();
    set("#f-contact_name", "Alex"); set("#f-contact_name", "Alex Muster"); ok("person: the own mail comes back, not the one of a namesake", val("#f-contact_email") === "zweite@example.org"); W.close(); await fresh("Markt Sechs"); set("#f-contact_email", "selbst@example.org"); set("#f-contact_name", "Alex Muster"); ok("person: what I typed is not replaced", val("#f-contact_email") === "selbst@example.org"); W.close();
  });
  if (!phone) await part("start beside an entry", async function () { click('.views [data-go="start"]'); W.detail("demo-01"); await wait(60); var g = $("#start .go").getBoundingClientRect(), b = $("#start .back").getBoundingClientRect(), last = all("#start .go .dep").pop().getBoundingClientRect(); ok("start: beside an open entry nothing lies on top of each other " + [g.bottom, last.bottom, b.top].map(Math.round), b.top >= g.bottom - 1 && b.top >= last.bottom); });
  await part("sign out", async function () {
    await open("demo-01"); set("#note", "geheim"); srv.lag["entries.select"] = 200; var late = st.refetch(); click("[data-acct]"); click("[data-logout]"); await wait(); ok("sign out: asks while something is unsaved", !!st.user && /[Nn]icht gespeichert/.test(toast())); click(".toast button"); await late; await wait(400);
    ok("sign out: a late answer brings nothing back", !st.list().length && !localStorage.getItem("windrose-last") && $("#app").hidden && !/Mira Seefeld/.test($("#start").textContent + $("#detail").textContent + $(".rows").textContent));
  });
  if (/[\u2013\u2014]/.test(document.body.innerText)) { bad++; out.push("FAIL dash in text"); }
  navigator.sendBeacon("/log?run=" + encodeURIComponent(q.get("run") || "x"), "TEST zu zweit " + innerWidth + ": " + out.filter(function (x) { return x[0] === "o"; }).length + " ok, " + bad + " bad " + out.filter(function (x) { return x[0] === "F"; }).join(" | "));
}, 300);
