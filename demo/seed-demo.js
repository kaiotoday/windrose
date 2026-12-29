/*
 * Windrose: erfundene Demo-Daten (keine echten Veranstaltungen, keine Kontakte).
 * Alle Daten zählen ab heute, damit die Demo nie veraltet.
 * Spalten: Name, Art, Stadt, Land, lat, lng, Start (Tage ab heute), Dauer,
 *          Frist (Tage ab heute oder null), Frist-Notiz, Status, Zusatz
 */
(function () {
  "use strict";
  function iso(days) {
    var d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + days);
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  var CH = "Schweiz", DE = "Deutschland", FR = "Frankreich", IT = "Italien", AT = "Österreich";
  var T = [
    ["Markt der sieben Laternen", "markt", "Konstanz", DE, 47.6603, 9.1758, 52, 3, 9, "", "offen", { cost: "180 € Standgebühr", note: "Fotos vom Stand beilegen, maximal fünf Bilder.", link: "https://example.org/laternen" }],
    ["Fadenlauf", "messe", "Winterthur", CH, 47.4988, 8.7237, 80, 3, 17, "", "offen", { cost: "CHF 420", link: "https://example.org/fadenlauf" }],
    ["Fête des Petites Mains", "markt", "Annecy", FR, 45.8992, 6.1294, 101, 2, 23, "", "offen", { cost: "95 €" }],
    ["Hafenklang und Handwerk", "festival", "Hamburg", DE, 53.5461, 9.9661, 143, 4, 31, "", "offen", { cost: "260 €" }],
    ["Salon Terre et Fil", "messe", "Lyon", FR, 45.764, 4.8357, 122, 4, 38, "", "offen", { contact: "Büro der Messe, vormittags am Telefon" }],
    ["Feira da Maré", "markt", "Porto", "Portugal", 41.1496, -8.611, 160, 9, 46, "", "offen", { note: "Weite Reise, nur zusammen mit Girona sinnvoll." }],
    ["Kreis der Dinge", "messe", "Zürich", CH, 47.3901, 8.5156, 115, 3, 52, "", "offen", { cost: "CHF 650" }],
    ["Kupferhof Kunstmarkt", "markt", "Salzburg", AT, 47.8095, 13.055, 131, 2, 60, "", "offen", {}],
    ["Festival Luna Piena", "festival", "Bologna", IT, 44.4949, 11.3426, 172, 5, 74, "", "offen", {}],
    ["Sommerplatz", "festival", "Zürich", CH, 47.3585, 8.5361, 190, 23, 88, "", "offen", { cost: "CHF 90 pro Tag" }],
    ["Nordlicht Designmesse", "messe", "Kopenhagen", "Dänemark", 55.6761, 12.5683, 205, 3, 95, "", "offen", {}],
    ["Mercat de la Llum", "markt", "Girona", "Spanien", 41.9794, 2.8214, 168, 3, 118, "", "offen", {}],
    ["Zomer aan de Gracht", "festival", "Utrecht", "Niederlande", 52.0907, 5.1214, 214, 10, 137, "", "offen", {}],
    ["Blaue Stunde Festival", "festival", "Freiburg", DE, 47.999, 7.8421, 150, 3, 5, "", "beworben", { cost: "210 €" }],
    ["Alpenglühen Openair", "festival", "Chur", CH, 46.8508, 9.532, 178, 4, -12, "", "beworben", {}],
    ["Marché des Tisserands", "markt", "Strassburg", FR, 48.5734, 7.7521, 110, 2, -20, "", "beworben", {}],
    ["Töpferplatz", "markt", "Thun", CH, 46.758, 7.628, 96, 2, -33, "", "wartet", { note: "Antwort kommt laut Webseite nach vier Wochen." }],
    ["Werkschau Elbufer", "messe", "Dresden", DE, 51.0504, 13.7373, 88, 3, -41, "", "wartet", {}],
    ["Sagra del Filo", "markt", "Como", IT, 45.8081, 9.0852, 125, 3, -28, "", "warteliste", {}],
    ["Frostmarkt Rosengasse", "markt", "Luzern", CH, 47.0502, 8.3093, -25, 34, -96, "", "zugesagt", { visit: [2, 4], cost: "CHF 310", note: "Standplatz 14, Aufbau ab 8 Uhr." }],
    ["Lindenblust Markt", "markt", "Basel", CH, 47.5596, 7.5886, 40, 3, -50, "", "zugesagt", { visit: [40, 42], cost: "CHF 240" }],
    ["Rives en Fête", "festival", "Lausanne", CH, 46.5197, 6.6323, 128, 18, -14, "", "zugesagt", { visit: [130, 133] }],
    ["Design im Depot", "messe", "Zürich", CH, 47.3769, 8.5417, 66, 3, -45, "", "abgesagt", {}],
    ["Kanalfest", "festival", "Berlin", DE, 52.4934, 13.4234, 139, 3, -60, "", "abgesagt", {}],
    ["Mondscheinbazar", "markt", "Wien", AT, 48.2082, 16.3738, 58, 3, -6, "", "offen", {}],
    ["Festival Sous les Tilleuls", "festival", "Genf", CH, 46.2044, 6.1432, 119, 4, -19, "", "offen", {}],
    ["Dienstagsmarkt am Fluss", "markt", "Bern", CH, 46.948, 7.4474, null, 0, null, "laufend", "offen", { cost: "CHF 45 pro Tag" }],
    ["Atelierfest Gerbergasse", "sonstiges", "St. Gallen", CH, 47.4245, 9.3767, 156, 2, null, "ab März", "offen", {}],
    ["Zeltstadt der Künste", "festival", "Graz", AT, 47.0707, 15.4395, 181, 6, 67, "", "offen", { sug: true }],
    ["Mercato Azzurro", "markt", "Genua", IT, 44.4056, 8.9463, 134, 2, 41, "", "offen", { sug: true }],
    ["Tulpenmarkt", "markt", "Leiden", "Niederlande", 52.1601, 4.497, 108, 3, 29, "", "offen", { sug: true }],
    ["Handgemacht am Turm", "markt", "Ulm", DE, 48.4011, 9.9876, 147, 2, 55, "", "offen", { sug: true }],
    ["Herbstzeitlos", "markt", "Aarau", CH, 47.3925, 8.0444, -70, 2, -130, "", "zugesagt", { arch: true }],
    ["Marché d'Octobre", "markt", "Dijon", FR, 47.322, 5.0415, -78, 3, -150, "", "abgesagt", { arch: true }]
  ];
  /* Erfundene Kontaktpersonen; example.org ist für Beispiele reserviert. Eine Person steht bei mehreren Märkten.
     Name, Aufgabe, Veranstalter, Mail, Telefon, Sprache, zuletzt gesprochen (Tage ab heute), abgemacht */
  var P = {
    mira: ["Mira Seefeld", "Standvergabe", "Verein Laternenmarkt", "stand@example.org", "+49 30 0000 0101", "Deutsch", -8, "Fotos als PDF schicken, dann Rückruf."],
    jonas: ["Jonas Tobler", "Leitung", "Dinge und Faden GmbH", "leitung@example.org", "+41 00 000 01 02", "Deutsch, Englisch", -21, "Eckplatz ist möglich, wenn wir früh zusagen."],
    elise: ["Élise Aubert", "Accueil exposants", "Association des Petites Mains", "exposants@example.org", "+33 0 00 00 01 03", "Französisch", -40, ""],
    ruth: ["Ruth Ammann", "Marktbüro", "Marktbüro Rosengasse", "buero@example.org", "+41 00 000 01 04", "Deutsch", -3, "Schlüssel ab 7.30 Uhr am Tor."]
  };
  var WHO = { 1: "mira", 2: "jonas", 7: "jonas", 3: "elise", 16: "elise", 20: "ruth", 21: "ruth" };
  /* Tage ab heute: Antwort bis, Zahlen bis, Aufbau */
  var NEXT = { 1: [30], 2: [45], 15: [26], 16: [9], 17: [12], 18: [-2], 19: [20], 20: [null, -30, -26], 21: [null, 6, 39], 22: [null, 34, 127] };
  var COST = { 1: ["EUR", [["Standgebühr", 180], ["Strom", 25], ["Kaution", 50]]], 2: ["CHF", [["Standgebühr", 420], ["Strom", 60], ["Rückwände", 110]]],
    21: ["CHF", [["Standgebühr", 240], ["Strom", 35], ["Versicherung", 40], ["Anreise", 58]]] };
  function more(e, n) {
    var p = P[WHO[n]] || [], d = NEXT[n] || [], c = COST[n] || [], at = function (i) { return d[i] === undefined || d[i] === null ? null : iso(d[i]); };
    e.contact_name = p[0] || ""; e.contact_role = p[1] || ""; e.organiser = p[2] || ""; e.contact_email = p[3] || ""; e.contact_phone = p[4] || "";
    e.contact_lang = p[5] || ""; e.last_contact = p.length ? iso(p[6]) : null; e.contact_note = p[7] || "";
    e.website = n % 4 === 0 ? null : "https://example.org/" + e.id; if (e.status === "offen" && n % 3 !== 0) e.link = "https://example.org/" + e.id + "/anmeldung";
    e.answer_by = at(0); e.pay_by = at(1); e.setup_at = at(2); e.currency = c[0] || null; e.cost_items = c[1] || null; if (c.length) e.cost = "";
    return e;
  }
  window.STANDORT_SEED = T.map(function (r, i) {
    var x = r[11], id = "demo-" + String(i + 1).padStart(2, "0");
    return more({
      id: id, name: r[0], category: r[1], city: r[2], country: r[3], lat: r[4], lng: r[5],
      dates_text: "", event_start: r[6] === null ? null : iso(r[6]),
      event_end: r[6] === null ? null : iso(r[6] + r[7] - 1),
      deadline: r[8] === null ? null : iso(r[8]), deadline_text: r[9], status: r[10],
      link: x.link || "", contact: x.contact || "", note: x.note || "", cost: x.cost || "",
      visit_start: x.visit ? iso(x.visit[0]) : null, visit_end: x.visit ? iso(x.visit[1]) : null,
      source: x.sug ? "Erfundene Quelle für die Demo" : "",
      archived: !!x.arch, is_suggestion: !!x.sug
    }, i + 1);
  });
})();
