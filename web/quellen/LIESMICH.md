# Quellen der Oberfläche

`rosetta.html` wird aus diesen Teilen gebaut:

- `head.html`: Kopf der Seite
- `style.css`: Gestaltung
- `body.html`: Aufbau
- `app.js`: Logik (inklusive Vorlagen-Kern und QR-Bibliothek)
- `ablauf-kern.js`: Abläufe, Feldregeln, deterministischer Auflöser, Wegweiser (eingesetzt an `/*@@ABLAUF_KERN@@*/`)
- `ablauf-ui.js`: Ablauf-Tab, Start-Dialog, Editor, Tool-Standards (eingesetzt an `/*@@ABLAUF_UI@@*/`)
- `standards.js`, `inventar.js`: Standards mit Abdeckung und KI-Register; Inventar mit Steckbrief und Landkarte (eingesetzt an `/*@@STANDARDS@@*/`)
- `ablauf.css`: Gestaltung der Ablauf-Teile
- `claude.js`: Verbindung mit Claude Desktop (Knopf, Aufklärung, Anzeige); die Erweiterung selbst liegt unter `mcp/`
- `lesen.js`: eingebauter Leser für aufgenommene Dateien (PDF auch mit Bearbeitungsschutz, Word, Excel, PowerPoint, OpenDocument, Text); ohne fremde Bibliothek, gleich auf Mac, Windows und Linux; Prüfung `tests/lesen_test.js`
- `wissen.js`: Bereich „Wissen“ (Einträge im Ordner `wissen/`, Suche mit `harness/suche.js`, Datei aufnehmen); Nachricht `wissen` an die App, Antwort `__appWissen`
- `textfeld.js`: mehrzeilige Textfelder wachsen beim Schreiben mit dem Inhalt (höchstens 60 % der Fensterhöhe)
- `csp.txt`: Sicherheitsregel, die jeden Netzwerkzugriff verbietet (nur für die lokale Variante)

Bauen: `python3 build.py` erzeugt `rosetta.html` (Online-Variante) und `rosetta-offline.html`
(lokale Variante mit Netzwerksperre). Für das Repo und die Pakete wird `rosetta-offline.html`
als `web/rosetta.html` verwendet.

Prüfen: `tests/bauen-und-pruefen.sh` (im Repo-Hauptordner) baut und lässt die automatischen Prüfungen für
Freigabe-Protokoll und Regeln im Browser laufen (Playwright, Chromium).

Der Auflöser existiert gleich in Python (`mcp/rosetta_mcp.py`); Änderungen an `ablauf-kern.js` dort nachziehen.
