---
id: "tpl-p-quiz"
titel: "Quiz erstellen"
tool: "Claude"
tool_id: "claude"
typ: prompt
ausgabeformat: "Quiz"
format_id: "quiz"
felder: "Anzahl, Thema, Zielgruppe, Schwierigkeit, Inhalt"
---
Erstelle {{Anzahl=5}} Multiple-Choice-Fragen zu {{Thema}} für {{Zielgruppe|Einsteiger,Fortgeschrittene}}.

Schwierigkeit: {{Schwierigkeit|leicht,mittel,anspruchsvoll}}

Grundlage:
{{Inhalt}}
