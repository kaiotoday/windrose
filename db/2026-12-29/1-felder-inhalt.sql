-- Windrose, nach einem Rückweg und erneutem 1-felder.sql: holt Kontaktperson, Kosten und Termine aus der Kopie zurück.
-- Nimmt je Eintrag die jüngste Kopie mit Inhalt und füllt nur Einträge, bei denen alle 14 Felder leer sind:
-- was seither eingetragen wurde, bleibt. Die Kopien bleiben liegen. Mehrfach ausführbar.
begin;
update public.entries e set
  organiser = s.organiser,
  contact_name = s.contact_name,
  contact_role = s.contact_role,
  contact_email = s.contact_email,
  contact_phone = s.contact_phone,
  contact_lang = s.contact_lang,
  contact_note = s.contact_note,
  last_contact = s.last_contact,
  website = s.website,
  answer_by = s.answer_by,
  pay_by = s.pay_by,
  setup_at = s.setup_at,
  cost_items = s.cost_items,
  currency = s.currency
from (
  select distinct on (id) * from sicherung.entries_felder
  where concat(organiser, contact_name, contact_role, contact_email, contact_phone, contact_lang, contact_note,
    last_contact, website, answer_by, pay_by, setup_at, cost_items, currency) <> ''
  order by id, gesichert_am desc
) s
where s.id = e.id
  and concat(e.organiser, e.contact_name, e.contact_role, e.contact_email, e.contact_phone, e.contact_lang, e.contact_note,
    e.last_contact, e.website, e.answer_by, e.pay_by, e.setup_at, e.cost_items, e.currency) = '';
commit;

-- Kontrolle: so viele Einträge haben jetzt Inhalt in den neuen Feldern
select count(*) as mit_inhalt from public.entries where concat(organiser, contact_name, contact_role, contact_email, contact_phone, contact_lang, contact_note,
    last_contact, website, answer_by, pay_by, setup_at, cost_items, currency) <> '';
