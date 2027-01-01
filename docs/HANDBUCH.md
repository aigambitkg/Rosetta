# Rosetta-Handbuch

Ausführliche Beschreibung aller Funktionen, Ordner und Dateiformate. Der Überblick steht in der [README](../README.md).

Rosetta bringt Ordnung in das Tool-Chaos im Unternehmen: Für jede wiederkehrende Aufgabe gibt es einen
**Ablauf**, der Schritt für Schritt durch die richtigen Tools führt und die hinterlegten **Standards und Regeln**
automatisch einhält. Abläufe bauen Laien per Klick zusammen, eine KI kann sie über MCP entwerfen.
Alles läuft lokal, Daten liegen als lesbare Dateien in `daten/`. Rosetta ist der Ausbau von „Cockpit“:
Vorlagen, Prompts, Aufgaben, Protokolle und Vertretungen sind unverändert enthalten.

Konzept: [`docs/ROSETTA-KONZEPT.md`](ROSETTA-KONZEPT.md) · KI-Anbindung: [`docs/KI-ANBINDUNG.md`](KI-ANBINDUNG.md) · Claude-Abo: [`docs/CLAUDE-DESKTOP-ABO.md`](CLAUDE-DESKTOP-ABO.md)

## Die drei Bausteine

1. **Tools mit Standards:** Je Tool stehen Zweck, Zuständigkeit, Stichworte und Regeln (Pflicht oder Hinweis).
   Pflicht-Regeln kommen in jeden Ablauf, der das Tool öffnet. Eine Regel kann eine **Prüfung** tragen
   (Feld ausgefüllt, Format, erlaubter Wert, Zahlenbereich, verbotene oder geforderte Wörter): Dann prüft Rosetta
   selbst und sperrt den Start oder den Schritt. Regeln ohne Prüfung erscheinen als Haken, die man nicht überspringen kann.
2. **Abläufe (Ketten):** Felder einmal ausfüllen, dann Schritte der Reihe nach: Text oder Vorlage erzeugen,
   kopieren, Tool öffnen, E-Mail vorbereiten, Dateinamen bilden, Checkliste, Aufgabe anlegen, Protokoll speichern.
   Deterministisch: gleiche Eingaben ergeben immer dieselben Ergebnisse. Feldregeln (Pflicht, E-Mail, Datum,
   Auswahl, eigenes Muster) prüfen die Eingaben vor dem Start.
   Ein Ablauf kann auch mehrere Wege haben, siehe [Abläufe mit Entscheidungen](#abläufe-mit-entscheidungen).
3. **Wegweiser:** „Was möchtest du tun?“ findet den passenden Ablauf und das zuständige Tool.

Abläufe senden selbst nichts: Sie bereiten Texte vor und öffnen Seiten, die man selbst bedient.
Direkte API-Schritte sind als späteres, abschaltbares Zusatzmodul vorgesehen.

## KI über MCP

`mcp/rosetta_mcp.py` ist ein lokaler MCP-Server (stdio, nur Python-Standardbibliothek). Die KI kann Tools,
Vorlagen und Abläufe lesen, den Wegweiser fragen, Abläufe prüfen und probelaufen lassen, **Entwürfe** anlegen
und Starts vorbereiten. Entwürfe laufen erst nach „Freigeben“ durch einen Menschen; vorbereitete Starts
erscheinen in Rosetta als Banner und werden dort vom Menschen ausgeführt. Meine Angaben liest die KI nie.

**Mit Claude verbinden:** Speichern und Einstellungen > *KI-Zugriff*. Ein Klick öffnet die mitgelieferte Erweiterung in Claude
Desktop; Rosetta zeigt danach „Verbunden“ und trennt auf Klick sofort. Du nutzt dein eigenes Claude-Konto, ohne Schlüssel:
[`docs/CLAUDE-DESKTOP-ABO.md`](CLAUDE-DESKTOP-ABO.md). Andere KI-Programme starten den Server selbst:

```bash
python3 mcp/rosetta_mcp.py --daten /pfad/zu/daten
```

## Was ist neu?

Alle Änderungen je Version stehen im [Changelog](../CHANGELOG.md), die Hinweise zum aktuellen Release in
[`docs/releases/`](releases/). Aktuell: **2027V0.35** (technisch 2027.01.01.1, 01.01.2027, Vorversion 2026V0.34). Seit 2026.12.06.1 kann Rosetta neue Versionen
selbst melden und per Klick installieren, wenn du das unter Einstellungen > Updates einschaltest.

Wichtig im Überblick:

- **Neu in 2027V0.35:** Die KI legt vor jeder Wirkung einen **Plan** vor, den du änderst oder freigibst. Die Ansicht
  **KI-Läufe** zeigt jeden Schritt der KI. Abläufe können eine **Person entscheiden** lassen, Schritte an Bedingungen
  knüpfen und im Fehlerfall einen anderen Weg gehen. Feste Regeln prüfen jeden Text vor dem Modell
  (**Eingangsprüfung**), und **Mit Claude verbinden** bindet das eigene Claude-Konto per Knopf an. Einzelheiten in
  [`KI-ANBINDUNG.md`](KI-ANBINDUNG.md) und im [Changelog](../CHANGELOG.md).

- **Lebende Regeln (ab 2026.12.20.1):** Jeder Standard hat einen Steckbrief
  (verantwortliche Person, Version, gültig ab, nächste Prüfung, Status). Unter Standards > „Regel-Monitor“ steht, was
  fällig ist. Im Team trägt der Standard ein Frische-Siegel: Bleibt eure Kopie stehen, zeigt Rosetta Gelb, und Abläufe
  mit Pflicht-Regeln aus dem Team starten nur per Notfall-Weiter mit Grund. Wesentliche Änderungen bestätigt jede
  Person einmal mit „Gelesen und verstanden“. Mehr im Abschnitt „Lebende Regeln“.
- **Inventar und Landkarte (ab 2026.12.20.1).** Jedes Tool bekommt im Tool-Fenster einen freiwilligen
  **Steckbrief** (Art, Anbieter, Speicherort, Bereiche, Datenarten, Schutzbedarf, Auftragsverarbeitung, KI-Risikoklasse,
  Status, nächste Prüfung). Unter Mehr > **Inventar** zeigt die **Landkarte** das Team, seine Bereiche und Tools in vier
  Ansichten (Nutzung, Regeln, Risiko, Lücken); dazu gibt es eine Liste und den Export als Tabelle. Das **KI-Register**
  liest die Steckbriefe der Art „KI-System“ und „Tool mit KI-Funktion“; ältere Register-Notizen übernimmst du mit einem
  Klick. Rosetta zählt lokal und ohne Tracking; Team-Zahlen erscheinen nur zusammengefasst und erst ab 5 Personen.
  Das Inventar ersetzt keine Fachprüfung: Rosetta sammelt und zeigt, eingestuft wird von Menschen. Abschaltbar unter
  Speichern und Einstellungen > „Inventar und Landkarte“.

- **Erster Start:** zuerst eine Vertrauensseite mit drei Zusagen (Daten bleiben auf diesem Rechner, Rosetta sendet
  nichts ohne dein OK, jede Freigabe wird festgehalten) und dem Pfad des Datenordners.
- **Probelauf (ca. 1 Minute):** auf der Vertrauensseite, als Kachel auf der Startseite und über die Suche
  („Probelauf“). Zwei vorbereitete Abläufe mit echten Regeln: „Angebot über 6.000 €“ (Rosetta stoppt 15 % Rabatt,
  die Vier-Augen-Regel muss vor der E-Mail bestätigt werden) und „Datenschutz-Auskunft“ (Rosetta stoppt ein Eingangsdatum
  „letzte Woche“, der Nachweis nennt DSGVO Art. 12 und 15). Am Ende zeigt Rosetta den Eintrag, den ein echter Lauf ins
  Freigabe-Protokoll schreiben würde. Im Probelauf wird nichts gespeichert, angelegt, geöffnet oder gesendet, und es
  entsteht kein Protokolleintrag.
- **Datenordner:** auf Mac und Windows bei neuen Installationen `~/Rosetta/daten` bzw. `%USERPROFILE%\Rosetta\daten`,
  bewusst außerhalb von „Dokumente“. Liegt er in OneDrive, iCloud, Dropbox o. Ä., warnt Rosetta auf der Startseite
  und bietet „In lokalen Ordner umziehen“ an (kopieren, jede Datei prüfen, alten Ordner nur nach Rückfrage löschen).
- **Start-Seite** mit einer Frage („Was möchtest du tun?“), Einrichtung mit fünf Fragen beim ersten Start und
  **Startpakete** je Bereich (Vertrieb, Marketing, Personal, Buchhaltung, Projekte, Service, Leitung, „KI sicher nutzen“).
- **Compliance-Paket „Datenschutz (DSGVO)“** (bei den Startpaketen oder unter Standards > „Abdeckung zeigen“):
  10 Standards mit Verweisen und 7 Abläufe für Verzeichnis (Art. 30), Anfragen Betroffener, Auskunft (Art. 15),
  Löschung (Art. 17), Datenpanne (Art. 33/34), Dienstleister mit AV-Vertrag (Art. 28) und neue Vorhaben.
  Die **Abdeckung** zeigt je Pflicht, ob Regeln hinterlegt sind, ob ein Ablauf daran hängt und wie viele Nachweise
  im Freigabe-Protokoll stehen. Sie ist eine Hilfe zur Umsetzung, keine Rechtsberatung und keine Bestätigung,
  dass die DSGVO eingehalten wird; die Liste der Pflichten ist nicht vollständig.
- **Compliance-Paket „KI-Verordnung (EU AI Act)“** für Unternehmen, die KI einsetzen: 7 Standards und 5 Abläufe für
  KI-Register (Art. 5, 6), KI-Schulung (Art. 4), Kennzeichnung von KI-Inhalten (Art. 50), Hochrisiko-Check vor dem
  Einsatz (Art. 13, 14, 26, 27; Pflicht ab 2. Dezember 2027) und KI-Vorfälle (Art. 73). Das **KI-Register** (Standards >
  „KI-Register“) zeigt je KI-System den jüngsten Eintrag, markiert Hochrisiko und Unklares und lässt sich als Tabelle
  (CSV) speichern. Die Risikoklasse trägt ihr selbst ein; Rosetta stuft nicht ein. Stand Dezember 2026, Hilfe zur
  Umsetzung, keine Rechtsberatung.
- **Team-Standard:** Eine Person gestaltet und veröffentlicht in einen Ordner, den die Firma schon teilt (OneDrive,
  SharePoint, Google Drive, Netzlaufwerk). Alle anderen treten per Code bei und sehen eine einfache Ansicht.
  Jede Version ist unterschrieben (ECDSA); persönliche Daten bleiben lokal. Ohne geteilten Ordner geht es per Team-Datei.
- **Freigabe-Protokoll** (Ordner `freigaben/`, SHA-256-verkettet, je Eintrag mit dem persönlichen Schlüssel signiert,
  Export als PDF und CSV, Aufbewahrung einstellbar). Im Team bestätigt die gestaltende Person je Mitglied einmal den
  Schlüssel-Code (am besten am Telefon oder persönlich vergleichen); Rosetta meldet fehlende Einträge am Ende
  und **Übersicht für die Leitung** ohne Zahlen je Person.
- **KI bedient Tools im Tab, abgesichert:** Im Chat kann die KI ein Tool im Tab lesen, klicken und ausfüllen, aber nur,
  wenn du es im Tool-Fenster unter „KI im Tab“ einschaltest (ab Werk aus) und im Fenster der App bestätigst. Fremde
  Adressen und jeder Klick oder jede Eingabe mit Wirkung brauchen dein Ja in einem Fenster der App: Die App selbst
  prüft und fragt, nicht die Oberfläche. Jede Aktion steht ohne Inhalte im Freigabe-Protokoll, und der bediente Tab
  zeigt einen Rahmen mit *Stopp*. Einzelheiten in [`KI-ANBINDUNG.md`](KI-ANBINDUNG.md).
- **Noch nicht veröffentlicht: Eingangsprüfung vor jedem Modell.** Jeder Text geht durch eine feste Prüfung, bevor er zu
  einer KI kommt: Verbotene Anwendungen, Missbrauch und Schlüssel an ein Cloud-Modell werden nicht gesendet; aus
  Seiten und Dateien nimmt die App Stellen heraus, die wie Anweisungen an die KI aussehen. Hat die KI etwas aus einem
  Tab gelesen, steht im Chat „Stufe: berührt“, und die App fragt ab dann bei jeder Eingabe, jeder selbst gebauten
  Adresse und beim Kopieren. *Neu* beginnt ein sauberes Gespräch.
- **Noch nicht veröffentlicht: KI-Läufe.** Jede Aufgabe an die KI bekommt eine Laufnummer, und die App notiert jeden Schritt,
  bevor er beginnt und mit dem Ergebnis. Du siehst die Schritte live unter dem Chat und danach unter *KI-Läufe* (im Chat, in den
  Einstellungen und im Freigabe-Protokoll) in Klartext, mit Prüfung auf Lücken und Export als PDF und CSV. Den Wortlaut speichert
  Rosetta nur, wenn du dort „Inhalte 30 Tage aufheben“ einschaltest. Lässt sich die Spur nicht schreiben, macht die KI nicht weiter.
- **Noch nicht veröffentlicht: Abläufe mit Entscheidungen.** Ein Ablauf kann eine Person entscheiden lassen, Schritte nur unter
  einer Bedingung ausführen und bei einem Fehler einen anderen Weg nehmen. Siehe [Abläufe mit Entscheidungen](#abläufe-mit-entscheidungen).
- **Noch nicht veröffentlicht: Erst der Plan, dann die Wirkung.** Will die KI im Chat etwas anlegen oder in einem Tab etwas
  auslösen, legt sie vorher einen Plan vor. Reine Fragen laufen wie bisher ohne Plan. Die Karte zeigt je Schritt, wozu er
  dient, was er tut, in welchem Tool und wie oft höchstens, dazu die Pflicht-Regeln.
  - *Ändern:* Du kannst Zweck und Anzahl ändern, Schritte streichen und mit „Vorher anhalten“ einen Haltepunkt setzen.
  - *Freigeben:* Danach lässt die App nur zu, was im Plan steht. Braucht die KI etwas anderes, muss sie einen neuen Plan
    vorlegen, der den Unterschied zeigt. Ein Plan gilt für eine Aufgabe.
  - *Einzelne Bestätigungen bleiben:* Jeder Klick mit Wirkung und jede Eingabe im Tab fragt weiter im Fenster der App.
  - *Texte ändern:* Bei Aufgaben, Notizen und Vorlagen kannst du den Text der KI in der Karte ändern, bevor du ihn erlaubst.
  - *Grenzen:* Nach 40 Anfragen an das Modell, 80 Werkzeugen, 30 Freigaben oder 30 Minuten fragt die App, ob es weitergeht.
  - *Ausschalten:* Einstellungen > KI-Modelle > „Plan vor Wirkung“. Dann gelten die einzelnen Freigaben wie bisher.
- **Eigene Windows-App** (WebView2, .NET Framework 4.8) mit Tabs, Anhängen, KI und Chat wie auf Mac und Linux
  (auf echter Hardware mit Windows 10 getestet, 05.12.2026).
- **Installer:** `Rosetta-Setup.exe` (Windows), `.deb` (Ubuntu, Pop!_OS), `Rosetta.dmg` (Mac). Noch ohne Signatur;
  Signieren ist vorbereitet (`ROSETTA_WIN_SIGN`, `ROSETTA_SIGN_ID`, `ROSETTA_NOTARY_PROFILE`).
- Tools und Websites öffnen in den Apps **als Tab in Rosetta** (eine Website, ein Tab; Anmeldungen bleiben).
  Nur die Browser-Version ohne App öffnet je Tool ein eigenes Browserfenster. Umschalten unter Einstellungen.
- **Ansicht mit 1, 2 oder 4 Tabs** (rechts in der Tab-Leiste, Strg/⌘ + 1, 2, 4): Rosetta und Tools nebeneinander
  oder im Raster. Ein Klick in ein Feld macht es zum Ziel für den nächsten Tab; ein Tab, der schon zu sehen ist, wird
  nur hervorgehoben (goldene Linie); ein neues Tool ersetzt Rosetta nie ungefragt. Die Wahl bleibt gespeichert.
  **Ganze Seiten** (Knopf neben 1/2/4, an ab Werk): Jedes Feld zeigt seine Seite wie im großen Fenster, nur
  verkleinert, damit nichts abgeschnitten ist. Ausschalten zeigt die Seiten wieder in normaler Größe. Jeder Tab außer
  Rosetta lässt sich mit „×“ in der Tab-Leiste oder in der Leiste seines Feldes schließen (oder Strg/⌘ + W).
- **Compliance-Verweise an Standards** (optional): Regelwerk und Artikel, z. B. „DSGVO Art. 30“ oder
  „EU AI Act Art. 4“, per Klick aus Vorschlägen oder als Freitext. Sichtbar am Standard, filterbar nach Regelwerk und
  im Freigabe-Protokoll jedes Laufs, der die Regeln des Standards nutzt (auch im PDF- und CSV-Export).
- **Anhänge** an Tools, Abläufen, Vorlagen, Prompts und Protokollen (Ordner `anhaenge/`); **Verknüpfungen** zwischen
  Abläufen, Aufgaben und Protokollen.
- **Landingpage** in `landing/`, live auf https://rosetta.ing.
- Ausblick: siehe `docs/ROSETTA-KONZEPT.md`. Wie Änderungen geplant und geprüft werden: [`ENTWICKLUNGSPROZESS.md`](ENTWICKLUNGSPROZESS.md).

## Einrichten

- **Linux und Windows:** `python3 pakete/bauen.py` baut `build/Rosetta-Linux(.zip)` und `build/Rosetta-Windows(.zip)`
  mit grafischem Installer; der Installer richtet auch die MCP-Konfiguration ein.
- **Mac:** `bash app/build.sh` (legt `~/Applications/Rosetta.app` an), `bash app/paket.sh` baut `build/Rosetta.dmg` zum Verteilen.
- **Windows-App und Linux-Paket:** baut `pakete/bauen.py` mit, wenn `dotnet` (SDK 8) und `makensis` bzw. `dpkg-deb` da sind
  (geht auch unter Linux). Ergebnis: `build/Rosetta-Setup.exe`, `build/rosetta_<version>_all.deb`.
- **Landingpage:** `python3 landing/bauen.py` legt `build/landing/` an (statischer Webspace genügt). Netlify baut sie bei jedem
  Merge in `main` selbst (`netlify.toml`); die Download-Knöpfe zeigen auf das neueste GitHub-Release.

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
| `daten/wissen/` | die Wissensbasis: ein Eintrag je Datei (nicht im Repo) | `.md` mit Dateikopf |
| `daten/einstellungen/` | Ausgabeformate, Prompt-Raster; lokal: Meine Angaben, Nutzung, MCP-Protokoll | `.json` |
| `daten/export/` | manuelle JSON-Exporte (nicht im Repo) | `.json` |
| `web/rosetta.html` | die Oberfläche der App (läuft auch im Browser) | |
| `web/quellen/` | Bausteine der Oberfläche und Build-Skript | |
| `mcp/` | MCP-Server für die KI-Anbindung und Erweiterung für Claude Desktop | `.py`, `.js` |
| `app/` | Quellcode und Build-Skript der Mac-App | |
| `icons/` | Logo, App-Icons, Wortmarken; `python3 icons/erzeugen.py` leitet alle Größen ab | `.png`, `.ico`, `.icns` |
| `linux/` | Linux-App, Installer und Deinstaller (Python, GTK) | `.py` |
| `windows/` | Windows-App (C#, WebView2) und Setup (NSIS) | `.cs`, `.nsi` |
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

## Aufgaben, Notizen und Vertretungen

- **Aufgaben:** je Kalenderwoche (unter „Mehr“), abhaken, auf die nächste KW schieben; offene Aufgaben aus Vorwochen
  lassen sich mit einem Klick übernehmen. Das Feld **„Meine Aufgaben“** über den Tools zeigt immer die offenen
  Aufgaben dieser und früherer Wochen, zum Abhaken und schnell Anlegen; es lässt sich auf- und zuklappen. Die Wochendatei ist eine normale Checkliste (`- [ ] Text`)
  und kann auch im Editor bearbeitet werden.
- **Abwesenheiten:** Zeitraum und Vertretungen (wer ist wofür zuständig, mit Kontakt). Eine anstehende
  Abwesenheit erscheint klein im Kopf von Rosetta.
- **Vorlagen für Besprechungsnotizen** (früher „Protokoll-Vorlagen“): Teammeeting, 1:1-Gespräch, Kick-off, Workshop, Telefonnotiz, Kursdurchführung
  und Entscheidung sind fertig enthalten. Sie lassen sich wie Vorlagen ausfüllen (Maske mit Feldern) und werden
  mit „Als Notiz speichern“ zu einer Besprechungsnotiz im Bereich „Notizen“. Eigene Vorlagen: Art „Besprechungsnotiz“; ein Feld allein
  in einer Zeile wird ein großes Textfeld. Gespeichert als `.md` in `daten/vorlagen/` (Typ `protokoll`).
- **Übergabe erstellen:** baut aus Zeitraum, Vertretungen und den offenen Aufgaben der Kalenderwochen
  im Abwesenheitszeitraum ein Übergabeprotokoll, das kopiert, gemailt oder als .md gespeichert werden kann.
- **Notizen, Besprechungsnotizen und Übergaben sind ausfüllbar wie Vorlagen:** `{{Feld}}` im Text wird ein Eingabefeld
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
[`docs/DATENSCHUTZ-UND-SICHERHEIT.md`](DATENSCHUTZ-UND-SICHERHEIT.md)


- Die App sendet nichts von selbst: kein Tracking, keine Online-Schriften, keine Nachlade-Bibliotheken. Ausnahmen, die du selbst einschaltest: ein Schritt „KI fragen“, den du abschickst (lokales Modell oder, nur mit Freigabe je Ablauf, Anthropic; aus ab Werk), „Neue Versionen anzeigen“ (siehe unten; aus ab Werk) und „Über Firmenkonto bestätigen“ (nur wenn deine Firma es eingerichtet hat und du klickst).

## Wissen

Unter **Mehr > Wissen** liegt das Wissen eurer Firma: Richtlinien, Handbücher, Preislisten, Antworten auf häufige Fragen.

- **Ein Eintrag ist eine Textdatei** im Ordner `wissen/` des Datenordners. Oben steht der Dateikopf: Titel, Status,
  verantwortliche Person, Stand, nächste Prüfung, Herkunft, Stichworte. Du kannst die Datei auch mit einem Texteditor lesen.
  Eine Textdatei `name.md`, die jemand von Hand in den Ordner legt (Kleinbuchstaben, Ziffern, Bindestrich), erscheint als Entwurf.
- **Status:** *Entwurf* wird gefunden und ist als Entwurf gekennzeichnet. *Gültig* heißt: Eine verantwortliche Person steht
  für den Inhalt ein; ohne Text und ohne verantwortliche Person geht „gültig“ nicht. *Ausgelaufen* erscheint in der Suche
  nur getrennt unter „Ausgelaufen, gilt nicht mehr“. Ist die nächste Prüfung überschritten, steht der Eintrag oben mit
  „Prüfung fällig“.
- **Suchen:** Das Suchfeld sucht mit festen Regeln auf deinem Gerät, ohne KI und ohne Netz. Groß und klein, Umlaute (ä = ae)
  und Akzente spielen keine Rolle. Ab vier Buchstaben zählt auch ein Wortteil: „urlaub“ findet „Resturlaub“. Unter jedem
  Treffer steht der Abschnitt und warum er gefunden wurde. Eine Zeile, die mit `#` beginnt, ist eine Überschrift und teilt
  den Text in Abschnitte.
- **Datei aufnehmen:** PDF, Word, Excel, PowerPoint, OpenDocument und Textdateien (höchstens 25 MB). Rosetta liest den Text
  auf deinem Gerät, auf Mac, Windows und Linux mit demselben eingebauten Leser, und zeigt ihn dir zur Durchsicht. Erst
  „Speichern“ legt den Eintrag an, als Entwurf. Die Datei selbst bleibt, wo sie ist; Rosetta merkt sich ihren Namen und
  einen Prüfwert.
- **Was nicht geht:** Gescannte PDF ohne Textschicht (dafür bräuchte es eine Texterkennung), PDF mit Kennwort zum Öffnen,
  Schriften von rechts nach links und Sprachen ohne Wortabstände nur unvollständig. Rosetta sagt es dir beim Aufnehmen.
- **Die KI liest dieses Wissen noch nicht.** Das kommt mit einer späteren Version, je Eintrag und nur mit deiner Freigabe.
- **Löschen** legt eine Kopie in den Ordner `archiv/`. Aufnehmen, Ändern und Löschen stehen im Freigabe-Protokoll mit Titel
  und Prüfwert, nie mit dem Wortlaut.

## Abläufe mit Entscheidungen

Nicht jeder Fall läuft gleich. Im Ablauf-Editor gibt es dafür drei Bausteine:

- **Person entscheidet:** ein Schritt mit einer Frage und zwei bis vier Antworten. Die Antwort bekommt einen Namen, z. B.
  „Freigabe“. Überspringen geht nicht, und eine KI kann nicht antworten.
- **Nur unter einer Bedingung:** Unter jedem Schritt lassen sich bis zu drei Bedingungen anlegen, z. B. „Freigabe“ ist „Ja“
  oder „Betrag“ ist mindestens „5000“. Der Schritt läuft nur, wenn alle zutreffen. Sonst entfällt er.
- **Wenn es nicht klappt** (KI fragen, Zwischenablage, Tool öffnen, E-Mail, Datei): bis zu dreimal wiederholen, dann den Lauf
  anhalten oder einen anderen Weg nehmen. Beim Ausführen meldest du das mit *Hat nicht geklappt*. Bei einer KI ohne Antwort,
  einer ungültigen Adresse oder einer nicht gespeicherten Datei merkt Rosetta es selbst.

Beispiel: Schritt 1 fragt „Nehmen wir das Angebot an?“. Schritt 2 (Zusage) läuft nur bei „Ja“, Schritt 3 (Absage) nur bei „Nein“.

**Vorher durchspielen:** Im Probelauf wählst du Antworten und nimmst Fehler an. Rosetta zeigt sofort, welche Schritte laufen.
Fehlt etwas auf einem Weg, etwa ein Text, der dort nie entsteht, nennt Rosetta es und lässt den Ablauf nicht starten.

**Nachvollziehen:** Jeder Schritt steht mit seinem Grund unter *KI-Läufe* (Freigabe-Protokoll > KI-Läufe), auch wenn die KI
aus ist. Gespeichert werden nur Nummern, keine Eingaben. Die Entscheidung selbst steht signiert im Freigabe-Protokoll.

**Gut zu wissen:**
- Schließt du das Fenster mitten im Lauf, endet er. Was erledigt ist, bleibt erledigt.
- Pflicht-Regeln der Tools fragt Rosetta auch dann ab, wenn der Schritt mit dem Tool auf diesem Weg entfällt.
- Ohne Klick laufen Abläufe mit Bedingungen auf Felder, aber keine mit Entscheidung oder Fehlerpfad.
- Ältere Versionen von Rosetta zeigen solche Abläufe nicht an und starten sie nicht. Das gilt für den Datenordner und den
  Team-Ordner. Spiele eine Sicherung (JSON) mit solchen Abläufen nicht in eine ältere Version ein, dort fehlt dieser Schutz.
- Ausschalten: Speichern und Einstellungen > *Entscheidungen und Bedingungen*. Dann starten solche Abläufe nicht.

*English: workflows can ask a person to decide, run steps only under conditions and take another way when a step fails. The
reason for every step is under “AI runs”. Older versions neither show nor start such workflows.*

## Lebende Regeln

Regeln veralten. Rosetta sorgt dafür, dass das auffällt, ohne dass jemand daran denken muss.

**Steckbrief je Standard.** Im Standard trägst du ein, wer die Regeln pflegt und wann sie das nächste Mal
durchgesehen werden (Vorschlag: in 12 Monaten). Die Version zählt Rosetta selbst hoch, sobald sich die Regeln ändern.
Status: *Entwurf* gilt noch nicht, *Gültig* gilt, *Ausgelaufen* gilt nicht mehr. Nur gültige Standards greifen in
Abläufen und gehen an eine KI.

**Regel-Monitor.** Unter Standards > „Regel-Monitor“ steht, was fällig ist: Prüfdatum erreicht (ein Klick „Geprüft,
passt weiter“ bestätigt für weitere 12 Monate und steht im Freigabe-Protokoll), Regeln ohne verantwortliche Person
oder Prüfdatum (ein Name für alle auf einmal), und Standards aus einem Paket, die von der aktuellen Paket-Fassung
abweichen. Rosetta ändert deine Regeln nie von selbst: Du übernimmst die Paket-Fassung oder behältst deine.

**Frische-Siegel im Team.** Wer den Team-Standard gestaltet, veröffentlicht ihn mit einem „gültig bis“ (Standard 14
Tage, im Team-Kasten wählbar). Die Rosetta-App dieser Person erneuert das Siegel still bei jedem Start. Alle anderen
sehen eine Ampel:

- **Grün:** Die Kopie ist bestätigt aktuell.
- **Gelb:** Das Siegel ist abgelaufen, zum Beispiel weil OneDrive nicht synchronisiert oder die gestaltende Person
  länger nicht da war. Es gilt weiter die letzte geprüfte Version.
- **Rot, nur bei Pflicht-Regeln aus dem Team:** Der Ablauf startet erst nach „Notfall-Weiter“ mit einem Grund aus
  einer kurzen Auswahl. Das steht im Freigabe-Protokoll. Abläufe „ohne Klick“ mit solchen Regeln warten.

Ist die gestaltende Person länger abwesend, wählt sie vorher eine längere Frist (30 oder 60 Tage). Eine Vertretung,
die ebenfalls erneuern darf, kommt mit den Rollen im Team.

**Kenntnisnahme.** Beim Veröffentlichen kann die gestaltende Person „Wesentliche Änderung“ ankreuzen und in einem Satz
sagen, was sich geändert hat. Jede Person bestätigt dann einmal „Gelesen und verstanden“. Die Übersicht für die
Leitung zeigt nur den Anteil („12 von 14“). Wer noch offen ist, sieht allein die gestaltende Person, und nur zum
Nachfassen. Gibt es einen Betriebsrat, stimmt das vorher mit ihm ab (§ 87 Abs. 1 Nr. 6 BetrVG).

**Im Freigabe-Protokoll** steht bei jedem Lauf, nach welcher Fassung der Regeln geprüft wurde: Regelstand, Version je
Standard, Version des Team-Standards. Ändert sich eine Pflicht-Regel, während ein Ablauf offen ist, fragt Rosetta die
Pflicht-Regeln beim nächsten Schritt neu ab.

*EN: Living rules. Each standard has a profile (responsible person, version, next review, status). The rule monitor
under Standards lists what is due. In a team, the standard carries a freshness seal that the designing person's app
renews on every start. If your copy goes stale you see yellow, and workflows with mandatory team rules need an
emergency continue with a reason. Essential changes are confirmed once as "read and understood"; management sees the
share only.*

## Updates

- **Einschalten:** Nach der Einrichtung fragt Rosetta einmal auf der Startseite. Oder: Speichern und Einstellungen >
  Updates > „Neue Versionen anzeigen“. Ausschalten an derselben Stelle.
- **Was passiert:** Höchstens einmal am Tag fragt die App bei GitHub nach, ob es eine neue Version gibt. GitHub sieht
  dabei nur deine IP-Adresse und die Uhrzeit. Gibt es eine, steht oben ein Hinweis mit den Neuerungen.
- **Installieren:** „Ansehen“, dann „Installieren“ und bestätigen. Rosetta lädt die Datei, prüft Signatur und
  Prüfsumme, notiert das Update im Freigabe-Protokoll, schließt sich und startet neu. Deine Daten bleiben, wie sie sind.
  Windows und Mac brauchen kein Passwort; Linux fragt einmal nach dem Passwort (wie bei jeder Programm-Installation).
- **Für die IT:** abschalten mit `ROSETTA_UPDATES=aus`, unter Windows Richtlinie `HKLM\Software\Policies\Rosetta`
  (Wert `Updates` = `aus`), auf dem Mac `defaults write local.rosetta.app Updates aus` oder per MDM-Profil.
  Vorlagen und zentrale Verteilung: [`docs/VERTEILUNG.md`](VERTEILUNG.md).

## Bestätigung über das Firmenkonto (SSO, optional)

Aus ab Werk und unsichtbar, solange kein Anmeldedienst hinterlegt ist. Rosetta bleibt ohne Konto nutzbar; das hier
ist keine Anmeldung an Rosetta, sondern ein Nachweis für das Freigabe-Protokoll.

- **Wozu:** Dein Name im Freigabe-Protokoll ist sonst selbst eingetragen. Mit der Bestätigung belegt der
  Anmeldedienst deiner Firma (zum Beispiel Microsoft Entra ID oder Google Workspace), dass dein Protokoll-Schlüssel
  zu deinem Firmenkonto gehört.
- **So geht es:** Freigabe-Protokoll öffnen > „Über Firmenkonto bestätigen“. Dein Browser öffnet die Anmeldeseite
  deiner Firma. Nach der Anmeldung steht im Protokoll „Identität über Firmenkonto bestätigt“. Rosetta sieht dein
  Passwort nie und speichert kein Anmelde-Token.
- **Im Team:** Wer das Team gestaltet, kann ein neues Mitglied mit „Beim Anmeldedienst prüfen und bestätigen“
  aufnehmen. Der Vergleich der Schlüssel-Codes geht weiterhin.
- **Einrichten:** Speichern und Einstellungen > Firmenkonto (Adresse des Anmeldedienstes, Client-ID, Firmen-Domain).
  Die Werte kommen von eurer IT. Sie gelten über den Team-Standard für alle oder werden von der IT per Richtlinie
  vorgegeben; dann sind die Felder gesperrt.
- **Abschalten:** Felder leeren. Für alle: Richtlinie `Sso` = `aus` (siehe [`docs/VERTEILUNG.md`](VERTEILUNG.md)).
- **Geht der Anmeldedienst nicht:** Alles andere läuft normal weiter. Es fehlt nur die Bestätigung.
- Schriften und der QR-Code-Generator sind in die Datei eingebaut, nichts wird nachgeladen.
- Doppelte Sperre: `web/rosetta.html` verbietet per Content Security Policy jeden Netzwerkzugriff,
  und die App blockiert zusätzlich alle Internet-Anfragen ihrer Oberfläche.
- Nur was du selbst anklickst (ein Tool, ein Link, „In Mail öffnen“), öffnet macOS im Browser bzw. Mailprogramm.

## KI-Anbindung

Umgesetzt in `mcp/rosetta_mcp.py` (siehe oben und [`docs/KI-ANBINDUNG.md`](KI-ANBINDUNG.md)).
Die Sicherheitsvorgaben stehen in [`docs/MCP-Konzept.md`](MCP-Konzept.md): nur lokal über stdio,
feste Ordner, schreiben nur Entwürfe und vorbereitete Starts, Protokoll ohne Inhalte.

## Hinweise

- Meine Angaben (Name, Telefon …) und Nutzungsdaten bleiben lokal und werden nicht ins Repo übernommen.
- Die Oberfläche enthält den QR-Code-Generator „qrcode-generator“ von Kazuhiko Arase (MIT-Lizenz, siehe `LICENSES/THIRD-PARTY.md`).
