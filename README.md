# Rosetta

**Deutsch** · [English](#english)

Rosetta ist eine Desktop-App für Abteilungen: Jede wiederkehrende Aufgabe wird ein geführter Ablauf durch die
richtigen Tools, mit den Regeln des Unternehmens. Alles läuft lokal, nichts geht ohne Freigabe in die Cloud,
und ein verkettetes Freigabe-Protokoll zeigt, wer wann was freigegeben hat. Oberfläche auf Deutsch und Englisch.

**Download:** fertige Installer für Windows, Linux und macOS unter [Releases](../../releases).
Ohne Installation: `web/rosetta.html` im Browser öffnen.

Rosetta bringt Ordnung in das Tool-Chaos im Unternehmen: Für jede wiederkehrende Aufgabe gibt es einen
**Ablauf**, der Schritt für Schritt durch die richtigen Tools führt und die hinterlegten **Standards und Regeln**
automatisch einhält. Abläufe bauen Laien per Klick zusammen, eine KI kann sie über MCP entwerfen.
Alles läuft lokal, Daten liegen als lesbare Dateien in `daten/`. Rosetta ist der Ausbau von „Cockpit“:
Vorlagen, Prompts, Aufgaben, Protokolle und Vertretungen sind unverändert enthalten.

Konzept: [`docs/ROSETTA-KONZEPT.md`](docs/ROSETTA-KONZEPT.md) · KI-Anbindung: [`docs/KI-ANBINDUNG.md`](docs/KI-ANBINDUNG.md) · Claude-Abo: [`docs/CLAUDE-DESKTOP-ABO.md`](docs/CLAUDE-DESKTOP-ABO.md)

## Die drei Bausteine

1. **Tools mit Standards:** Je Tool stehen Zweck, Zuständigkeit, Stichworte und Regeln (Pflicht oder Hinweis).
   Pflicht-Regeln erscheinen in Abläufen als Haken, die man nicht überspringen kann.
2. **Abläufe (Ketten):** Felder einmal ausfüllen, dann Schritte der Reihe nach: Text oder Vorlage erzeugen,
   kopieren, Tool öffnen, E-Mail vorbereiten, Dateinamen bilden, Checkliste, Aufgabe anlegen, Protokoll speichern.
   Deterministisch: gleiche Eingaben ergeben immer dieselben Ergebnisse. Feldregeln (Pflicht, E-Mail, Datum,
   Auswahl, eigenes Muster) prüfen die Eingaben vor dem Start.
3. **Wegweiser:** „Was möchtest du tun?“ findet den passenden Ablauf und das zuständige Tool.

Abläufe senden selbst nichts: Sie bereiten Texte vor und öffnen Seiten, die man selbst bedient.
Direkte API-Schritte sind als späteres, abschaltbares Zusatzmodul vorgesehen.

## KI über MCP

`mcp/rosetta_mcp.py` ist ein lokaler MCP-Server (stdio, nur Python-Standardbibliothek). Die KI kann Tools,
Vorlagen und Abläufe lesen, den Wegweiser fragen, Abläufe prüfen und probelaufen lassen, **Entwürfe** anlegen
und Starts vorbereiten. Entwürfe laufen erst nach „Freigeben“ durch einen Menschen; vorbereitete Starts
erscheinen in Rosetta als Banner und werden dort vom Menschen ausgeführt. Meine Angaben liest die KI nie.

```bash
python3 mcp/rosetta_mcp.py --daten /pfad/zu/daten
```

## Neu in dieser Version

- **Start-Seite** mit einer Frage („Was möchtest du tun?“), Einrichtung mit fünf Fragen beim ersten Start und
  **Startpakete** je Bereich (Vertrieb, Marketing, Personal, Buchhaltung, Projekte, Service, Leitung, „KI sicher nutzen“).
- **Team-Standard:** Eine Person gestaltet und veröffentlicht in einen Ordner, den die Firma schon teilt (OneDrive,
  SharePoint, Google Drive, Netzlaufwerk). Alle anderen treten per Code bei und sehen eine einfache Ansicht.
  Jede Version ist unterschrieben (ECDSA); persönliche Daten bleiben lokal. Ohne geteilten Ordner geht es per Team-Datei.
- **Eigene Windows-App** (WebView2, .NET Framework 4.8) mit Tabs, Anhängen, KI und Chat wie auf Mac und Linux.
- **Installer:** `Rosetta-Setup.exe` (Windows), `.deb` (Ubuntu, Pop!_OS), `Rosetta.dmg` (Mac). Noch ohne Signatur;
  Signieren ist vorbereitet (`ROSETTA_WIN_SIGN`, `ROSETTA_SIGN_ID`, `ROSETTA_NOTARY_PROFILE`).
- **Landingpage** in `landing/` (Ein-Klick-Download mit Systemerkennung, ohne Fremd-Inhalte).

- Tools und Websites öffnen auf Mac und Linux **als Tab in Rosetta** (eine Website, ein Tab; Anmeldungen bleiben).
  Unter Windows öffnet jedes Tool sein eigenes Browserfenster. Umschalten unter Einstellungen.
- **Anhänge:** PDFs und andere Dateien an Tools, Abläufen, Vorlagen, Prompts und Protokollen (Ordner `anhaenge/`).
- **Verknüpfungen:** Aufgaben und Protokolle gehören zu einem Ablauf; Protokoll-Vorlagen als Ablauf-Schritt.
- Neues Design in den AI-Gambit-Farben; Taste `/` öffnet „Was möchtest du tun?“.
- Ausblick (KI, Multimodal, API oder Abo): siehe `docs/ROSETTA-KONZEPT.md`, Abschnitt „Horizont“.

## Einrichten

- **Linux und Windows:** `python3 pakete/bauen.py` baut `build/Rosetta-Linux(.zip)` und `build/Rosetta-Windows(.zip)`
  mit grafischem Installer; der Installer richtet auch die MCP-Konfiguration ein.
- **Mac:** `bash app/build.sh` (legt `~/Applications/Rosetta.app` an), `bash app/paket.sh` baut `build/Rosetta.dmg` zum Verteilen.
- **Windows-App und Linux-Paket:** baut `pakete/bauen.py` mit, wenn `dotnet` (SDK 8) und `makensis` bzw. `dpkg-deb` da sind
  (geht auch unter Linux). Ergebnis: `build/Rosetta-Setup.exe`, `build/rosetta_<version>_all.deb`.
- **Landingpage:** `python3 landing/bauen.py` legt `build/landing/` mit `index.html` und `download/` an (statischer Webspace genügt).

## Ordner

| Ordner | Inhalt | Format |
|---|---|---|
| `daten/ablaeufe/` | ein Ablauf je Datei | `.json` |
| `daten/auftraege/` | von der KI vorbereitete Starts (verschwinden nach dem Start) | `.json` |
| `daten/vorschlaege/` | Vorschläge der KI für Vorlagen, Prompts, Tools, Aufgaben und Protokolle (verschwinden nach Übernehmen oder Verwerfen) | `.json` |
| `daten/tools/` | ein Tool je Datei, mit Zweck, Zuständigkeit und Regeln | `.json` (maßgeblich) und `.md` (zum Lesen) |
| `daten/schnellzugriffe/` | ein Button je Datei | `.json` (maßgeblich) und `.md` (zum Lesen) |
| `daten/vorlagen/` | Texte, E-Mails, Dateinamen | `.md` mit Dateikopf |
| `daten/prompts/` | KI-Prompt-Vorlagen | `.md` mit Dateikopf |
| `daten/tabellen/` | die Tabelle jeder Vorlage (nicht im Repo, siehe unten) | `.csv`, `.json` oder `.xml` |
| `daten/aufgaben/` | Aufgaben je Kalenderwoche, z. B. `2026-KW44.md` (nicht im Repo) | `.md` als Checkliste |
| `daten/protokolle/` | Protokolle, Nachweise, Übergaben und Notizen (nicht im Repo) | `.md` mit Dateikopf |
| `daten/abwesenheiten/` | Abwesenheiten mit Vertretungen (nicht im Repo) | `.json` |
| `daten/anhaenge/` | angehängte Dateien (PDF, Word, Bilder …); Liste in `einstellungen/anhaenge.json` (nicht im Repo) | beliebig |
| `daten/archiv/` | gelöschte Vorlagen und ihre Tabellen, mit Datum | `.md` und Tabellenformat |
| `daten/einstellungen/` | Ausgabeformate, Prompt-Raster; lokal: Meine Angaben, Nutzung, MCP-Protokoll | `.json` |
| `daten/export/` | manuelle JSON-Exporte (nicht im Repo) | `.json` |
| `web/rosetta.html` | die Oberfläche der App (läuft auch im Browser) | |
| `web/quellen/` | Bausteine der Oberfläche und Build-Skript | |
| `mcp/` | MCP-Server für die KI-Anbindung | `.py` |
| `app/` | Quellcode und Build-Skript der Mac-App | |
| `linux/` | Linux-App, Installer und Deinstaller (Python, GTK) | `.py` |
| `windows/` | Windows-Installer (PowerShell) | `.ps1` |
| `pakete/` | Paketbau und Lies-mich-Texte | |
| `docs/` | Konzepte, Datenschutz, KI-Anbindung | `.md` |

## Tabellen je Vorlage

Jede Vorlage hat eine eigene Tabelle (im Ausfüllen-Fenster: „Tabelle“). Die Spalten sind die Felder der Vorlage,
jede Zeile hat eine feste ID, die nie neu vergeben wird, sowie Datum und Uhrzeit ihrer Erstellung
(Spalten „Erstellt am“ und „Erstellt um“). Daraus entstehen mit einem Klick die fertigen Texte.

- Gespeichert wird automatisch in `daten/tabellen/<Vorlage>.csv|json|xml`; das Format wählst du in den Einstellungen.
- Du kannst die Datei auch in Excel oder einem Editor bearbeiten, Rosetta übernimmt die Änderungen.
- Tabellen sind standardmäßig nicht im Repo (`.gitignore`), weil sie oft Personendaten enthalten,
  und sie reisen nie in Vorlagenpaketen mit.

## Aufgaben, Protokolle und Vertretungen

- **Aufgaben:** je Kalenderwoche, abhaken, auf die nächste KW schieben; offene Aufgaben aus Vorwochen
  lassen sich mit einem Klick übernehmen. Die Wochendatei ist eine normale Checkliste (`- [ ] Text`)
  und kann auch im Editor bearbeitet werden.
- **Abwesenheiten:** Zeitraum und Vertretungen (wer ist wofür zuständig, mit Kontakt). Eine anstehende
  Abwesenheit erscheint klein im Kopf von Rosetta.
- **Protokoll-Vorlagen:** Teammeeting, 1:1-Gespräch, Kick-off, Workshop, Telefonnotiz, Kursdurchführung
  und Entscheidung sind fertig enthalten. Sie lassen sich wie Vorlagen ausfüllen (Maske mit Feldern) und werden
  mit „Als Protokoll speichern“ zu einem Protokoll. Eigene Protokoll-Vorlagen: Art „Protokoll“; ein Feld allein
  in einer Zeile wird ein großes Textfeld. Gespeichert als `.md` in `daten/vorlagen/` (Typ `protokoll`).
- **Übergabe erstellen:** baut aus Zeitraum, Vertretungen und den offenen Aufgaben der Kalenderwochen
  im Abwesenheitszeitraum ein Übergabeprotokoll, das kopiert, gemailt oder als .md gespeichert werden kann.
- **Protokolle, Notizen und Übergaben sind ausfüllbar wie Vorlagen:** `{{Feld}}` im Text wird ein Eingabefeld
  („Felder ausfüllen“), die Vorschau zeigt den fertigen Text. Die Werte bleiben gespeichert und lassen sich
  jederzeit ändern (in der Datei im Dateikopf unter `werte`).

## Unterseiten von Tools

Ein Tool kann neben der Hauptadresse **Unterseiten** haben (z. B. HubSpot: Kontakte, Deals). Eine Vorlage
lässt sich auf eine Unterseite legen; „Kopieren und öffnen“ führt dann direkt dorthin. Unterseiten stehen
in der Tool-Datei unter `unterseiten`, die Seite einer Vorlage im Dateikopf unter `seite`.

## Arbeiten mit den Dateien

- Jede Änderung in Rosetta wird sofort als Datei gespeichert.
- Dateien lassen sich auch direkt bearbeiten (Texteditor, `git pull`); die App übernimmt Änderungen nach etwa zwei Sekunden.
- Eine neue `.md`-Datei in `vorlagen/` oder `prompts/` wird automatisch zur Vorlage. Fehlt der Dateikopf, ergänzt ihn die App;
  der Dateiname richtet sich danach nach dem Titel.
- Wiederherstellen aus dem Archiv: Datei aus `daten/archiv/` zurück nach `daten/vorlagen/` bzw. `daten/prompts/` verschieben.
- Nicht lesbare Dateien (z. B. fehlerhaftes JSON) lässt die App unverändert liegen und meldet sie.
- JSON-Export von Hand: Speichern und Einstellungen → „Alles als JSON exportieren“.

Beispiel einer Prompt-Datei:

```markdown
---
id: "mx1abc"
titel: "Quiz Grundlagen"
tool: "Claude"
typ: prompt
ausgabeformat: "Quiz"
---
Erstelle {{Anzahl=5}} Multiple-Choice-Fragen zu {{Thema}} für {{Zielgruppe|Einsteiger,Fortgeschrittene}}.
```

Felder: `{{Name}}` Freitext, `{{Ort|Online,Vor Ort}}` Auswahl, `{{Anrede=Hallo}}` Standardwert,
`{{Datum:JJJJ-MM-TT}}` Datum im gewünschten Format, `\{{` schreibt echte Klammern.

## Linux (Pop!_OS, Ubuntu)

`linux/` enthält die Linux-App: dieselbe Rosetta-Oberfläche in einem eigenen Fenster (WebKitGTK), mit denselben Ordnern,
derselben Netzwerksperre und demselben Linkschutz wie die Mac-App, dazu einen grafischen Installer und
Deinstaller. Ein bestimmter Browser ist nicht nötig. Für Nutzer gibt es das Paket `Rosetta-Linux.zip`.

## Windows und Chrome ohne App

`web/rosetta.html` kann in Edge oder Chrome denselben Ordner `daten/` direkt lesen und schreiben
(Speichern und Einstellungen → „Datenordner verbinden“). Für Windows gibt es ein eigenes Paket
mit grafischem Installer (`Rosetta-Windows.zip`), das genau diese Variante einrichtet.
Mac und Windows nutzen dasselbe Datenformat.

## Bestehende Daten übernehmen

Im bisherigen Cockpit (oder einer anderen Rosetta-Installation) unter „Speichern und Einstellungen“ auf „Sicherung kopieren“ klicken,
in der App unter „Sicherung einfügen“ einfügen. Vorlagenpakete und `.md`-Dateien gehen über Speichern und Einstellungen → „Vorlagen teilen oder importieren“ (oder einfach `.md`-Dateien in `daten/vorlagen/` kopieren).

## Datenschutz: alles bleibt lokal

Ausführlich mit Prüfbericht, TOM und Vorlage für das Verarbeitungsverzeichnis:
[`docs/DATENSCHUTZ-UND-SICHERHEIT.md`](docs/DATENSCHUTZ-UND-SICHERHEIT.md)


- Die App sendet nichts von selbst: kein Tracking, keine Online-Schriften, keine Nachlade-Bibliotheken. Einzige Ausnahme ist ein Schritt „KI fragen“, den du selbst abschickst: an ein lokales Modell oder, nur mit Freigabe je Ablauf, an Anthropic (aus ab Werk).
- Die Oberfläche nutzt die Systemschrift; der QR-Code-Generator ist in die Datei eingebaut.
- Doppelte Sperre: `web/rosetta.html` verbietet per Content Security Policy jeden Netzwerkzugriff,
  und die App blockiert zusätzlich alle Internet-Anfragen ihrer Oberfläche.
- Nur was du selbst anklickst (ein Tool, ein Link, „In Mail öffnen“), öffnet macOS im Browser bzw. Mailprogramm.

## KI-Anbindung

Umgesetzt in `mcp/rosetta_mcp.py` (siehe oben und [`docs/KI-ANBINDUNG.md`](docs/KI-ANBINDUNG.md)).
Die Sicherheitsvorgaben stehen in [`docs/MCP-Konzept.md`](docs/MCP-Konzept.md): nur lokal über stdio,
feste Ordner, schreiben nur Entwürfe und vorbereitete Starts, Protokoll ohne Inhalte.

## Hinweise

- Meine Angaben (Name, Telefon …) und Nutzungsdaten bleiben lokal und werden nicht ins Repo übernommen.
- Die Oberfläche enthält den QR-Code-Generator „qrcode-generator“ von Kazuhiko Arase (MIT-Lizenz, siehe `LICENSES/THIRD-PARTY.md`).


---

## English

Rosetta is a desktop app for departments: every recurring task becomes a guided workflow through the right
tools, following the company's rules. Everything runs locally, nothing goes to the cloud without approval, and a
chained approval log shows who approved what and when. The interface is available in German and English
(chosen at first start, changeable in the settings).

**Download:** ready-made installers for Windows, Linux and macOS under [Releases](../../releases).
Without installing: open `web/rosetta.html` in a browser.

- Workflows with mandatory rules that cannot be skipped
- Team standard shared through a folder the company already uses (OneDrive, SharePoint, Google Drive, network drive), signed with ECDSA P-256
- AI steps with a local model or Anthropic, cloud only after approval per workflow, pseudonymization before sending
- Approval log with SHA-256 chain, PDF and CSV export, retention, description for the data protection officer
- Management overview with compliance figures

License: Apache 2.0 (see `LICENSE`), third-party notices in `LICENSES/THIRD-PARTY.md`.
