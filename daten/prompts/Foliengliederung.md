---
id: "tpl-p-folien"
titel: "Foliengliederung"
tool: "Claude"
tool_id: "claude"
typ: prompt
ausgabeformat: "Folienstruktur"
format_id: "folien"
felder: "Thema, Zielgruppe, Dauer, Anzahl, Inhalt"
---
Erstelle eine Foliengliederung zu {{Thema}}.

Zielgruppe: {{Zielgruppe|Einsteiger,Fortgeschrittene,Fachpublikum}}
Dauer: {{Dauer=30}} Minuten
Anzahl Folien: {{Anzahl=8}}

Grundlage:
{{Inhalt}}
