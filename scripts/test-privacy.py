#!/usr/bin/env python3
"""Das Repository ist öffentlich: hier darf keine echte Mailadresse, Telefonnummer oder Kontaktperson stehen.
Prüft jede Datei in git. Erfunden ist: Mail bei example.org, Telefon mit vier Nullen am Stück."""
import re, subprocess, sys
from pathlib import Path
root = Path(__file__).resolve().parent.parent
MAIL = re.compile(r"[\w.+%-]+(?:@|\s?[\[(](?:at|ät)[\])]\s?)[\w-]+(?:\.[\w-]+)*\.[A-Za-z]{2,}", re.I)
PHONE = re.compile(r"(?<![\w.,/=:\-])(?:\+|00)\d[\d ()/.\-]{7,20}\d(?!\w)|(?<![\w.,/=:\-])0\d{1,4}[ /][\d /\-]{5,12}\d(?!\w)|tel:\+?\d{6,}")
# In seed.js steht im Kontaktfeld höchstens der Weg, nie ein Mensch.
WAY = re.compile(r"(Bewerbungsformular|Open-Call-Formular|Aussteller-Kontaktformular|Ausstellerberatung über das Kontaktformular)[^@\d]*")

def found(text):
    mails = [m for m in MAIL.findall(text) if not re.search(r"@example\.(org|com)$", m, re.I)]
    phones = [p for p in PHONE.findall(text) if "0000" not in re.sub(r"\D", "", p)]
    return mails + phones

def main():
    # Erst die Prüfung selbst: erkennt sie, was sie erkennen soll? (hier zusammengesetzt, damit sie sich nicht selbst meldet)
    at = "@"
    for text, want in (("a.b" + at + "markt.ch", 1), ("info (" + "at) markt.ch", 1), ("+41" + " 31 340 11 22", 1), ("031" + " 340 11 22", 1), ("0911" + " 231-2649", 1), ("wer@example.org +41 00 000 01 02", 0), ("2027-03-12, 47.3769, 8.5417", 0)):
        if len(found(text)) != want: print("FEHLER die Prüfung erkennt nicht richtig:", len(found(text)), "statt", want); return 1
    bad = 0; files = subprocess.run(["git", "ls-files", "-co", "--exclude-standard"], cwd=root, capture_output=True, text=True, check=True).stdout.split("\n")
    for f in filter(None, files):
        if not (root / f).is_file(): continue
        try: text = (root / f).read_text(encoding="utf-8")
        except UnicodeDecodeError: continue
        n = len([x for x in found(text) if "@" in x or not f.startswith("vendor/")])  # in fremdem Code sind lange Zahlen keine Telefonnummern
        if n: bad = 1; print("FEHLER %s: %d echte Mailadressen oder Telefonnummern" % (f, n))
    for c in re.findall(r'contact: "((?:[^"\\]|\\.)*)"', (root / "seed.js").read_text(encoding="utf-8")):
        if c and not WAY.fullmatch(c): bad = 1; print("FEHLER seed.js: im Kontaktfeld steht mehr als der Weg")
    if any(re.findall(r"contact:'((?:[^'\\]|\\.)*)'", (root / "studio_arno_vertrieb-7.html").read_text(encoding="utf-8"))): bad = 1; print("FEHLER studio_arno_vertrieb-7.html: Kontaktfeld nicht leer")
    # In der SQL-Datei folgt der Kontakt auf Status und Link: '...', 'offen', <Link>, <Kontakt>,
    rows = re.findall(r"'offen', (?:null|'(?:[^']|'')*'), (null|'(?:[^']|'')*'),", (root / "db/suggestions.sql").read_text(encoding="utf-8"))
    if len(rows) < 200 or any(c not in ("null", "''") for c in rows): bad = 1; print("FEHLER db/suggestions.sql: Kontaktfeld nicht leer")
    print("Kontakte: " + ("schlecht" if bad else "gut")); return bad
sys.exit(main())
