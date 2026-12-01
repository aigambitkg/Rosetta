---
id: "tpl-confirm"
titel: "Termin bestätigen"
tool: "Google Workspace"
tool_id: "google"
typ: text
betreff: "Terminbestätigung {{Datum}}"
felder: "Datum, Anrede, Name, Uhrzeit, Ort, Mein Name, Telefon"
---
{{Anrede|Hallo,Liebe,Lieber,Guten Tag}} {{Name}},

hiermit bestätige ich unseren Termin am {{Datum}} um {{Uhrzeit}} Uhr ({{Ort|Online,Vor Ort,Telefonisch}}).

Viele Grüße
{{Mein Name}}
{{Telefon}}
