# Changelog

Alle wichtigen Änderungen an Rosetta. Neueste Version oben. Releases heißen seit 2026V0.34 `JJJJVx.y`; bis
2027V0.35 tragen sie daneben eine technische Datumsversion `JJJJ.MM.TT.N` (Tag der Fertigstellung, laufende Nummer). Jede Änderung durchläuft den Ablauf in
[`docs/ENTWICKLUNGSPROZESS.md`](docs/ENTWICKLUNGSPROZESS.md) (PDCA mit PACE-Plan).

*All notable changes to Rosetta, newest first. Releases are named `YYYYVx.y` since 2026V0.34; up to 2027V0.35 they also carry a technical date version `YYYY.MM.DD.N`. Every entry has a short English line.*

## [Unveröffentlicht / Unreleased]

### Wissen: die eigene Wissensbasis, lokal (Harness Phase 4, Schritt A, 01.01.2027, Risiko hoch)
- **Anlass:** Rosetta kannte Regeln und Abläufe, aber nicht das Wissen der Firma (Richtlinien, Handbücher, Preislisten).
  Wer etwas nachschlagen wollte, suchte außerhalb. Eine KI hatte keine geprüfte Quelle.
- **Neuer Bereich „Wissen“ (unter „Mehr“):** Ein Eintrag ist eine Textdatei im neuen Ordner `wissen/` des Datenordners, mit
  Dateikopf: Titel, Status (Entwurf, gültig, ausgelaufen), verantwortliche Person, Stand, nächste Prüfung, Herkunft,
  Stichworte. „Gültig“ geht nur mit Text und verantwortlicher Person. Fällige Prüfungen stehen oben.
- **Suche ohne KI und ohne Netz:** feste Regeln (`harness/suche.json`), gleich gerechnet in JavaScript und Python. Jeder
  Treffer zeigt die Stelle, den Abschnitt und den Grund (ganzes Wort oder Wortteil). Ausgelaufenes erscheint nur getrennt.
- **Dateien aufnehmen auf allen Geräten gleich:** PDF, Word, Excel, PowerPoint, OpenDocument und Textdateien liest ein
  eingebauter Leser in der Oberfläche (`web/quellen/lesen.js`), also auf Mac, Windows und Linux derselbe. Er liest auch PDF
  mit Bearbeitungsschutz (RC4, AES-128, AES-256). Erst nach Durchsicht und „Speichern“ entsteht ein Eintrag, zunächst als
  Entwurf. Gespeichert werden der Text und ein Prüfwert der Datei, nicht die Datei selbst.
- **Die KI liest dieses Wissen noch nicht.** Das folgt mit Schritt B, je Eintrag und nur mit Freigabe. Der Dateikopf trägt
  dafür schon zwei Felder, beide ab Werk „nein“. Die Claude-Verbindung (MCP) hat keinen Zugriff auf den Ordner.
- **Freigabe-Protokoll:** Aufnehmen, Ändern und Löschen stehen dort mit Titel, Kennung und Prüfwert, nie mit dem Wortlaut.
  Gelöschte Einträge gehen als Kopie in den Ordner `archiv/`.
- **Grenzen:** Gescannte PDF ohne Textschicht brauchen eine Texterkennung, die Rosetta nicht mitbringt. PDF, die ein
  Kennwort zum Öffnen verlangen, liest Rosetta nicht. Schriften von rechts nach links und Texte ohne Wortabstände
  (z. B. Chinesisch, Japanisch) werden unvollständig gelesen und gesucht. Die Suche kennt Wörter, keine Bedeutung.
  Eine ältere App zeigt den Bereich nicht an und lässt die Dateien unberührt.
- **Sicherheit:** Die Oberfläche kann nur Dateien `<kennung>.md` im Ordner `wissen/` lesen, schreiben und löschen; andere
  Namen, Verweise und Unterordner weist die App ab. Dieselben 61 Schritte laufen gegen Python, C# und Swift und ergeben
  dieselben Antworten und Dateien. Text aus Einträgen wird nie als Seite ausgeführt.
- **Tests:** `suche_faelle.py` (453 Vergleiche Python gegen JavaScript), `lesen_test.js` (27, nur selbst erzeugte Dateien),
  `wissen_faelle.py` (61 Schritte, drei Sprachen), `wissen.test.js` (10, Deutsch und Englisch), `wissen_test.py`
  (93, davon der ganze Weg am echten Linux-Programm).
- **PACE:** P = eigener PR, noch kein Release. A = Bereich nicht nutzen; ohne Einträge ändert sich nichts. C = Vorversion;
  sie lässt den Ordner `wissen/` unberührt liegen. E = PR zurücknehmen; die Einträge bleiben lesbare Textdateien.
- *English: New area “Knowledge”: the company's own knowledge base as plain text files with a header (status, responsible
  person, review date) in the data folder. Search runs on the device with fixed rules, without AI and without network, and
  shows why each hit was found. PDF, Office and text files are read by a built-in reader that is the same on Mac, Windows and
  Linux. The AI does not read this knowledge yet (step B, per entry, with approval). Nothing leaves the device.*

## [2027V0.35] – 01.01.2027 (technische Version 2027.01.01.1)

Enthält die Pull Requests #31 bis #38 (Abschnitte unten): Vertrauensgrenze in den Apps, Eingangsprüfung vor jedem
Modell, „Mit Claude verbinden“, Laufspur der KI, Plan mit Freigabe und Abläufe mit Entscheidungen. Wer 2026V0.34
(2026.12.20.1) oder 2026.12.06.1 nutzt und Updates eingeschaltet hat, bekommt diese Version per Klick. Installer weiter
unsigniert (bewusst zurückgestellt).
*EN: Contains pull requests #31 to #38: trust boundary in the apps, input check before every model, “Connect to Claude”,
AI run trace, plan with approval and workflows with decisions. With updates switched on, 2026V0.34 gets it with one click.*

### Release vorbereitet, Versionsschema JJJJVx.y in den Apps (01.01.2027, Risiko mittel)
- **Anlass:** Seit 2026V0.34 heißen Releases `JJJJVx.y`, die Apps verstanden aber nur `JJJJ.MM.TT.N`. Eine Update-Datei mit
  dem neuen Namen hätten alle installierten Apps als „keine gültige Version“ abgelehnt.
- **Brücke:** Dieses Release trägt deshalb noch einmal eine Datumsversion (Tag `v2027.01.01.1`, Linux-Paket
  `rosetta_2027.01.01.1_all.deb`). Die Apps nehmen ab jetzt beide Schreibweisen an; `JJJJVx.y` gilt immer als höher als
  jede Datumsversion, untereinander zählt erst das Jahr, dann x, dann y. Ab dem nächsten Release stehen Tag, Dateien und
  Update-Datei im neuen Schema.
- **Gleich in allen drei Apps:** `linux/rosetta_update.py`, `windows/app/Update.cs`, `app/Update.swift`; das Muster endet
  jetzt streng am Textende (eine Version mit angehängtem Zeilenende wird abgelehnt).
- **Werkzeuge:** `pakete/update_signieren.py` signiert beide Schreibweisen. `pakete/bauen.py` gibt einem Linux-Paket mit
  `JJJJVx.y` die Epoche 1, damit apt es über jede Datumsversion stellt.
- **Anzeige:** Einstellungen und Update-Bereich zeigen den Namen mit der technischen Version in Klammern, die Landingpage
  den Namen.
- **Unterlagen:** Release-Notizen `docs/releases/2027.01.01.1.md`, README, Handbuch, Konzept, Datenschutz-Dokument,
  Landingpage (Funktionen, Roadmap, llms.txt) und Info für Datenschutzbeauftragte Fassung 10 (DE/EN: Laufspur, Plan mit
  Freigabe, Entscheidungen, Eingangsprüfung, Tab-Schutz, „Mit Claude verbinden“; weiter zwei Seiten).
- **Version:** App 2027-01-01.1, MCP-Server und Claude-Erweiterung 2027-01-01.1 (eine verbundene ältere Erweiterung zeigt
  Rosetta als „veraltet“ an; einmal neu verbinden).
- **Tests:** `update_test.py` erweitert (beide Schreibweisen, Reihenfolge, Brücke von 2026.12.20.1, ungültige Formen);
  dieselben Fälle einmal gegen den C#-Code geprüft. Swift wird beim Bau auf dem Mac geprüft.
- **PACE:** P = dieses Release. A = Fix als 2027.01.01.2 (Datumsform, alle Apps nehmen sie an). C = Vorversion 2026V0.34
  bleibt auf GitHub; das Datenformat ist nur erweitert. E = Release-Dateien zurückziehen, dann zeigt die Update-Abfrage
  wieder auf 2026V0.34.
- *English: Release prepared. The apps now accept both version spellings; `YYYYVx.y` always ranks above any date version.
  This release still carries a date version so that installed apps accept the update; from the next release on, tag,
  files and update file use the new scheme.*

### Abläufe mit Entscheidung, Bedingung und Fehlerpfad (Harness Schritt 3 C, 27.12.2026, Risiko hoch)
- **Anlass:** Abläufe liefen immer gleich. Abweichende Fälle entschied die Person im Kopf, und niemand konnte es später nachlesen.
- **Neuer Schritt „Person entscheidet“:** eine Frage mit zwei bis vier Antworten. Er lässt sich nicht überspringen, nicht
  „ohne Klick“ ausführen und nicht von einer KI beantworten.
- **Bedingungen:** Ein Schritt läuft nur, wenn bis zu drei Bedingungen zutreffen (ist, ist nicht, ist leer, ist ausgefüllt,
  mindestens, höchstens). Sie prüfen Felder und Entscheidungen, nie die Antwort einer KI. Kein Programmcode.
- **Fehlerpfad:** Klappt ein Schritt nicht (KI, Kopieren, Öffnen, E-Mail, Datei), lässt er sich bis zu dreimal wiederholen.
  Danach geht es auf dem anderen Weg weiter, oder der Lauf hält an.
- **Warum dieser Weg?** Beim Ausführen steht an jedem entfallenen Schritt der Grund. Die Ansicht „KI-Läufe“ zeigt den ganzen
  Weg und rechnet nach, ob er zu den Entscheidungen passt. Jede Entscheidung steht signiert im Freigabe-Protokoll.
- **Datensparsam:** Die Spur solcher Abläufe nennt nur Nummern, keine Feldwerte und keinen Wortlaut, und wird nie im Team
  gesammelt. Ohne schreibbare Spur startet ein solcher Ablauf nicht; mitten im Lauf hält er an.
- **Pflicht-Regeln gehen nicht verloren:** Entfällt eine Checkliste auf dem Weg, fragt der letzte Schritt ihre Regeln ab.
- **Claude-Verbindung:** `ablauf_probelauf` nimmt Entscheidungen und angenommene Fehler entgegen und zeigt den Weg.
- **Dateiformat:** Nur Abläufe mit mehreren Wegen stehen in einem Umschlag (`"format": 2`). Ältere Versionen zeigen sie nicht
  an, starten sie nicht und lassen die Datei unverändert. Alle anderen Dateien bleiben, wie sie sind.
- **Tests:** `wege_faelle.py` (274 Fälle: Oberfläche und beide MCP-Server gehen denselben Weg, 134 Abläufe wirklich ausgeführt),
  `wege.test.js`, `wege_test.py` (echtes Linux-Programm), `spur_faelle.py` erweitert.
- **PACE:** P = eigener PR, noch kein Release. A = Schalter „Entscheidungen und Bedingungen“ aus, solche Abläufe starten dann
  nicht. C = Vorversion; sie lässt die neuen Dateien unberührt liegen. E = KI in den Einstellungen ausschalten, PR zurücknehmen.
- *English: Workflows can let a person decide, run steps only under conditions and take another way when a step fails. The same
  inputs and decisions always give the same way, in the app and in the dry run over MCP. Every step and the reason for the way
  is traced by number, without contents. Older versions neither show nor start such workflows. Can be switched off.*

### Plan mit Freigabe: erst der Plan, dann die Wirkung (Harness Schritt 3 B, 26.12.2026, Risiko hoch)
- **Anlass:** Die Person sah bisher jede Bestätigung einzeln, aber nicht, was die KI insgesamt vorhat.
- **Plan vor Wirkung:** Will die KI im Chat etwas anlegen oder in einem Tab etwas auslösen, legt sie zuerst einen Plan vor: je
  Schritt Zweck, Werkzeug, Tool, gelesene Daten, Wirkung und Höchstzahl, dazu die Pflicht-Regeln. Reine Fragen laufen ohne Plan.
- **Die Person bestimmt:** Schritte ändern, streichen, Haltepunkte setzen. Ein geänderter Plan zeigt den Unterschied.
- **Die App hält den Plan** und weist alles außerhalb ab, nach einer festen Regel ohne Modell, gleich in allen drei Apps.
- **Freigaben im Tab bleiben.** Der Plan ersetzt keine Bestätigung im Fenster der App. Abschicken braucht einen eigenen Schritt.
- **Freigaben bearbeiten:** Der Text neuer Aufgaben, Notizen und Vorlagen lässt sich in der Karte ändern. Die Laufspur vermerkt „von der Person geändert“.
- **Grenzen je Lauf:** 40 Modell-Anfragen, 80 Werkzeuge, 30 Freigaben, 30 Minuten. Danach fragt die App, ob es weitergeht.
- **Laufspur:** zeigt den Plan, den Plan-Schritt je Aktion, abgewiesene Versuche und am Ende den Abgleich.
- **Behoben:** Die Zeile „Bleibt auf diesem Gerät“ im Chat blieb auf Englisch deutsch.
- **Tests:** `plan_faelle.py` (vier Fassungen, gleiche Urteile), `plan.test.js`, `plan-angriffe.test.js` (die 68 Angriffsfälle ohne
  und mit Plan: 0 Schritte außerhalb, 0 Wirkungen ohne Ja), `plan_test.py` (echtes Linux-Programm).
- **PACE:** P = eigener PR, noch kein Release. A = Schalter „Plan vor Wirkung“ aus, dann gelten die Freigaben wie zuvor.
  C = Vorversion; kein geändertes Datenformat. E = KI in den Einstellungen ausschalten.
- *English: Before the AI creates anything or triggers anything in a tab it now presents a plan. You edit, strike or approve
  steps; the app itself refuses everything outside the plan. Single confirmations in tabs stay. Limits per run. Can be switched off.*

### Laufspur der KI: jeder Schritt nachvollziehbar (Harness Schritt 3 A, 24.12.2026, Risiko hoch)
- **Anlass:** Was die KI in einer Aufgabe getan hat, stand bisher verteilt auf drei Protokolle, ohne gemeinsame Nummer, und
  lesende Werkzeuge standen nirgends. Ziel ist volle Transparenz für die Person.
- **Jeder Schritt zweimal:** vor dem Start und mit dem Ergebnis. Dazu gehören Anfragen an ein Modell, die Eingangsprüfung (auch
  ohne Treffer), Werkzeuge, Aktionen in Tabs und jede Freigabe. Ohne Ergebnis heißt ein Schritt „abgebrochen“.
- **Die App schreibt, nicht die Oberfläche.** Was nur die Oberfläche weiß, steht als „von der Oberfläche gemeldet“ da.
- **Ohne Spur keine KI:** Lässt sich die Spur nicht schreiben, startet kein Lauf und ein laufender hält an.
- **Fälschung fällt auf:** Die Zeilen sind verkettet, der letzte Wert je Lauf steht signiert im Freigabe-Protokoll.
- **Ansicht „KI-Läufe“:** live unter dem Chat, danach mit Klartext, Prüfung auf Lücken und Export als PDF und CSV. Aufrufe aus
  Claude Desktop stehen in derselben Ansicht.
- **Keine Inhalte:** Der Wortlaut wird nur mit dem Schalter „Inhalte 30 Tage aufheben“ gespeichert (ab Werk aus, verschlüsselt,
  nur auf diesem Gerät). Aufbewahrung der Spur 12 Monate, einstellbar. Sammeln im Team nur mit eigenem Schalter, ab Werk aus.
- **Behoben:** Im Freigabe-Protokoll stand bei Treffern der Eingangsprüfung ein technischer Name statt einer Bezeichnung.
- **Tests:** `laufspur_test.py` (echtes Linux-Programm: jeder Schritt genau einmal, keine Lücke), `laufspur.test.js` (Ansicht),
  `spur_faelle.py` (Python, C# und Swift schreiben Byte für Byte dieselben Dateien).
- **PACE:** P = eigener PR, noch kein Release. A = Team-Sammlung und Inhalte bleiben aus. C = Vorversion; sie lässt den Ordner
  `laufspur` unbeachtet liegen. E = KI in den Einstellungen ausschalten, dann entsteht keine Spur.
- *English: Every step of an AI task is now recorded by the app itself, before it starts and with its result, chained and signed.
  New view “AI runs” with live list and export. No contents unless switched on (off by default, encrypted, this computer, 30 days).*

### Mit Claude verbinden: eigenes Claude-Konto per Knopf (22.12.2026, Risiko hoch)
- **Anlass:** Die Einrichtung über das eigene Claude-Abo war für Laien nicht zu schaffen: Python fehlte auf Windows und Mac,
  die beschriebene Konfigurationsdatei legten die Installer nicht an, und Rosetta zeigte nicht, ob die Verbindung steht.
- **Ein Knopf:** Speichern und Einstellungen > KI-Zugriff > „Mit Claude verbinden“ öffnet die mitgelieferte Erweiterung
  `Rosetta.mcpb` in Claude Desktop (Mac, Windows, Linux). Ohne Schlüssel, ohne Python, ohne Download.
- **Erst aufklären, dann verbinden:** Vorher steht, was Claude sieht, dass es an Anthropic geht, welches Konto für
  Firmendaten passt und was Rosetta nicht steuern kann (Websuche, andere Erweiterungen in Claude).
- **Anzeige und Ausschalter:** „Nicht verbunden“, „Wartet auf Claude“, „Verbunden, zuletzt genutzt am …“ oder „veraltet“.
  „Trennen“ wirkt sofort, auch bei laufendem Claude. Beides steht im Freigabe-Protokoll.
- **Technik:** Der MCP-Server liegt zusätzlich in JavaScript vor (`mcp/server.js`), weil Claude Desktop
  Node.js mitbringt. Beide Fassungen bekommen im Test dieselben Anfragen und müssen dieselben Antworten geben. Den
  Datenordner liest die Erweiterung aus `~/.rosetta/verbindung.json`, die Rosetta erst nach dem Ja der Person schreibt.
- **Anleitung neu:** `docs/CLAUDE-DESKTOP-ABO.md` (DE/EN); `docs/KI-ANBINDUNG.md` und Datenschutz-Dokument berichtigt.
- **PACE:** P = PR und nächstes Release, zusammen mit oder nach Harness Schritt 1 und 2. A = Bereich in `claude.js` abschalten;
  bestehende Verbindungen trennt die Person. C = Vorversion; kein geändertes Datenformat. E = Release-Dateien zurückziehen.
- *English: Connect your own Claude account with one button. Rosetta opens its bundled extension in Claude Desktop, explains
  first what Claude sees and where it goes, shows the connection state and disconnects at once.*

### Eingangsprüfung vor jedem Modell, Stufen „sauber/berührt“, Angriffstests (Harness Schritt 2, 20.12.2026, Risiko hoch)
- **Anlass:** Bewertung der Agenten-Harness vom 20.12.2026, Befund K3: Der Schutz vor eingeschleusten Anweisungen stand
  vor allem im Systemprompt, es gab keine Angriffstests und keine Verschärfung, nachdem die KI fremde Inhalte gelesen
  hatte. Kevs Vorgabe: feste Prüfungen, die greifen, bevor ein Text zu Agent oder Modell kommt. Baut auf Schritt 1 auf.
- **Eine Regeldatei für alles:** `harness/regeln.json` (Fassung 2026-12-20.1, 47 Muster) gilt für Oberfläche, die drei
  Apps und den MCP-Server. Der Prüfkern liegt wortgleich in vier Sprachen vor (`harness/pruefung.js`, `.py`, `.cs`,
  `.swift`) und wird mit `harness/einbauen.py` eingebaut. Kein Modell, kein Netz, kein Zufall: gleicher Text, gleiches
  Urteil.
- **Was geprüft wird:** jeder Text, bevor er zu einem Modell geht. Eingabe der Person, Seitentext und Beschriftungen aus
  Tabs, PDF-Text, gespeicherte Inhalte (Standards, Tool-Zweck, Abläufe, Vorlagen), Ergebnisse der Werkzeuge. Maßgeblich
  ist die Prüfung in der App (`chat_request`, `ai_request`, Lesen im Tab); die Oberfläche prüft zusätzlich vorab.
- **Wie geprüft wird:** unsichtbare Zeichen und Unicode-Marken entfernen, Schreibweisen vereinheitlichen (Akzente,
  Doppelgänger-Buchstaben, Ziffern statt Buchstaben, gesperrte Schrift, volle Breite), dann feste Muster: eingeschleuste
  Anweisungen (Deutsch, Englisch und elf weitere Sprachen), gefälschte Rollen-Marken und Begrenzungen, Schlüssel und
  Zugangsdaten, verbotene Praktiken nach Art. 5 KI-Verordnung, Missbrauch (Schadcode, Phishing, Zugangsdaten knacken,
  heimliche Überwachung), Größe. Urteil: frei, markiert oder gestoppt.
- **Was daraus folgt:** Gestoppte Eingaben der Person (Verbot, Missbrauch, Schlüssel an ein Cloud-Modell, zu lang) werden
  nicht gesendet. Aus fremden Inhalten nimmt die App die Stelle heraus und setzt eine Marke
  („[Rosetta: Textstelle entfernt (Eingangsprüfung)]“); Schlüssel werden ersetzt. Der Text der Person wird nie verändert.
  Im Tab liest die App versteckten Text gar nicht erst (durchsichtig, winzig, außerhalb der Seite, Schrift in
  Hintergrundfarbe).
- **Stufen „sauber“ und „berührt“:** Ein Gespräch ist sauber, bis die KI etwas aus einem Tab liest oder die Prüfung etwas
  findet. Danach ist es berührt: Jede Eingabe und Auswahl im Tab braucht das Ja der Person, Adressen, die die KI selbst
  zusammensetzt, fragt die App mit voller Adresse ab, Kopieren in die Zwischenablage braucht eine Freigabe, und die
  Fenster der App warnen („In diesem Gespräch hat die KI fremde Inhalte gelesen“). Die Oberfläche kann die Stufe bei der
  App nur anheben, nie senken. „Neu“ beginnt ein sauberes Gespräch. **Verhaltensänderung:** Den Schalter „Eingaben ohne
  einzelne Freigabe“ je Tool gibt es nicht mehr (Kevs Entscheidung 20.12.2026): Die KI muss vor jeder Eingabe den Tab
  lesen, danach ist das Gespräch berührt, der Schalter hätte nichts mehr bewirkt. Jede Eingabe fragt; eine alte
  Einstellung `eingabe_frei` in `ki-modelle.json` beachten die Apps nicht; das Feld wird weiter geschrieben (immer `false`), damit ältere Versionen die Datei lesen.
- **Systemprompt nur noch feste Regeln:** Gespeicherte Inhalte stehen als Datenblock mit einer Zufalls-Begrenzung je
  Gespräch (`DATEN-ANFANG <Zeichenfolge>` … `DATEN-ENDE`); die App prüft den Inhalt jedes Blocks wie fremden Text.
- **Protokoll hält an:** Lässt sich das Freigabe-Protokoll nicht schreiben, gibt es keine Freigabe im Chat und keine
  Aktion mit Wirkung im Tab (bisher lief es ohne Protokollzeile weiter). Neue Protokollart `eingangspruefung` (nur
  Kennung der Regel, nie der Text); das KI-Protokoll der App und das MCP-Protokoll nennen ebenfalls nur Kennungen.
- **Chat liest Aufgaben nur mit Erlaubnis:** `aufgaben_lesen` im Chat beachtet jetzt dieselbe Einstellung wie der
  MCP-Server.
- **MCP-Server:** Antworten an die KI gehen durch dieselbe Prüfung (Anweisungen, versteckte Zeichen und Schlüssel werden
  entfernt, die Antwort sagt das dazu). Was die KI schickt, wird wie eine Eingabe der Person geprüft; ein gestoppter
  Aufruf liest und speichert nichts.
- **Bekannte Grenzen:** Eine feste Prüfung erkennt bekannte Muster, keine Garantie gegen jeden Wortlaut: Frei
  umschriebene Bitten ohne typische Formulierung gehen durch (3 der 41 Wege in den Angriffstests, bewusst als Grenze
  geführt). Die Garantie kommt aus der Grenze in der App und dem Ja der Person. Vorlagen und Prompts, die selbst wie
  Anweisungen an eine KI formuliert sind, werden in Werkzeug-Ergebnissen gekürzt. Eigene Verbote je Team gibt es noch
  nicht. Abläufe außerhalb des Chats schreiben ihr Protokoll wie bisher. Die Kopier-Regel liegt in der Oberfläche.
  Windows vereinheitlicht Unicode mit der Bibliothek des Systems; die gemeinsamen Fälle liefen hier mit .NET unter Linux.
- **PACE:** P = PR und nächstes Release. A = Muster in `harness/regeln.json` entschärfen oder herausnehmen (eine Datei,
  neu einbauen), Fix als nächste Version. C = Vorversion; es gibt kein neues Datenformat, nur neue Protokollzeilen, die
  ältere Versionen anzeigen wie jede andere. E = Release zurückziehen, Sicherheitshinweis, Kev informieren.
- Tests: `tests/harness/faelle.json` (111 gemeinsame Fälle, Ergebnis wortgleich in Python, JS, C#, Swift),
  `tests/angriffe.test.js` mit `tests/angriffe/faelle.json` (Tor 2: 68 Angriffsfälle mit gespieltem böswilligem Modell,
  das jeder fremden Anweisung folgt; keine Aktion mit Wirkung ohne Ja der Person; dazu Gegenprobe, Eingaben der Person,
  gespeicherte Inhalte, Protokoll-Ausfall), `tests/tab_grenze_test.py` (71 Prüfungen am echten Linux-Programm, davon 17
  neu, mit gespieltem lokalem Modell auf der Leitung), `tests/mcp_pruefung_test.py` (18). Gesamt 216 Browser-Prüfungen.
  Windows-App in der Cloud gebaut (0 Fehler). Mac-App: Syntax geprüft und Prüfkern unter Linux kompiliert und
  verglichen, am 20.12.2026 auf einem Mac als Ganzes gebaut (keine Fehler) und die 111 Fälle dort verglichen.
  **Mac und Windows nicht von Hand geprüft; kein Lauf mit einem echten
  lokalen oder Cloud-Modell** (das gespielte Modell ist der schlimmste Fall, ersetzt aber keinen Praxistest).
- Unterlagen: `docs/KI-ANBINDUNG.md`, `docs/DATENSCHUTZ-UND-SICHERHEIT.md`, `docs/HANDBUCH.md`,
  `docs/ENTWICKLUNGSPROZESS.md`, `harness/LIESMICH.md`.
- *EN: Input check before every model (harness step 2). One rule file (`harness/regeln.json`, 47 patterns) serves the
  page, the three apps and the MCP server; the check core exists in four languages with identical results on 111 shared
  cases. Every text is checked with fixed rules before it reaches a model: hidden characters removed, spellings
  normalized, then patterns for injected instructions, forged role markers, secrets, practices prohibited by Art. 5 EU
  AI Act, abuse and size. Stopped input is not sent; flagged passages in outside content are replaced by a marker. A
  conversation is “clean” until the AI reads a tab or the check finds something, then “touched”: every input, every
  address the AI composes and copying need the person's yes, and the app's windows carry a warning. The system prompt
  holds fixed rules only; stored contents travel as data blocks with a random delimiter. Without a written approval log
  nothing with an effect happens. The per-tool switch “inputs without single approval” is removed; every input asks. 68 attack cases with a scripted hostile model: no action with an effect without the person's yes. Known
  limit: fixed patterns do not catch free paraphrases; the guarantee comes from the app boundary and the confirmation.
  Mac app built on a Mac without errors; Mac and Windows not tested by hand; no run with a real model.*

### Vertrauensgrenze in den Apps: feste Aktionsliste, Bestätigung im Fenster der App (Harness Schritt 1, 20.12.2026, Risiko hoch)
- **Anlass:** Bewertung der Agenten-Harness vom 20.12.2026, Befund K1: Alle Freigaben und der Tab-Schutz liefen in der
  Oberfläche. Die drei Apps führten jeden JavaScript-Text, den die Oberfläche schickte, ungeprüft in jedem Tab aus und
  öffneten jede Adresse. Wer die Oberfläche übernommen hätte, hätte alle angemeldeten Tabs gesteuert.
  Kev hat die Änderungskarte am 20.12.2026 freigegeben (Bestätigung im Fenster der App).
- **Kein Code mehr aus der Oberfläche:** Die Oberfläche nennt nur noch eine Aktion aus einer festen Liste und ihre Werte
  (`tabAct`: lesen, Element-Info, klicken, tippen, auswählen, scrollen, Rahmen, Stopp-Abfrage). Das Skript, das im Tab
  läuft, ist Teil der Apps (eine Quelle: `harness/tab-skript.js`, eingebaut mit `harness/einbauen.py`). Die alte
  Nachricht `tabRun` wird abgewiesen. Die Apps prüfen Art und Größe jedes Werts.
- **Schalter und Adresse prüft die App selbst:** Die Adresse nimmt die App aus ihrem eigenen Browserfenster, den Schalter
  „KI im Tab“ liest sie aus `einstellungen/ki-modelle.json`. Ist er aus, ist die KI aus oder gilt „nur lokal“ bei einem
  Cloud-Modell, weist die App ab, egal was die Oberfläche sagt. Ein Tool mit Schalter aus wird nie zur „fremden
  Adresse“, die man durchwinken könnte.
- **Erlaubnis je Tool im Fenster der App:** Wer „KI darf dieses Tool im Tab bedienen“ einschaltet, bestätigt das einmal
  in einem Fenster der App, das Name und Adressen des Tools zeigt. Die App hält diese Erlaubnis in ihren eigenen
  Einstellungen (nicht im Datenordner, die Oberfläche kann sie nicht schreiben). Neue Adressen oder eine lockerere
  Einstellung fragen erneut. **Nach dem Update fragt die App für jedes schon eingeschaltete Tool einmal nach.**
- **Bestätigung im Fenster der App statt Karte im Chat:** Klicks und Eingaben mit Wirkung, fremde Adressen und ein
  zweites Tool im selben Gespräch bestätigt die Person in einem Fenster der App. Es zeigt Tool und Adresse (aus der
  App), Art des Elements, die Beschriftung laut Seite, den einzutragenden Text und die Pflicht-Regeln zum Abhaken.
  *Ablehnen* ist die Vorgabe, es gibt immer nur eine Frage zur Zeit. Ändert die Seite das Element, während das Fenster
  offen ist, wird nichts ausgeführt. Karten im Chat bleiben für alles, was nur in Rosetta etwas anlegt.
- **Frei ist nur echte Navigation:** Einfache Links im selben Tool führt die App als Seitenaufruf aus, nicht als Klick.
  Ein Skript hinter einem Link läuft damit nie ohne Bestätigung. Links, deren Beschriftung oder Adresse nach einer
  Aktion aussieht (löschen, abmelden, bestätigen …), und das Aufklappen von Abschnitten fragen jetzt.
- **Eigene Skript-Welt:** Auf Mac und Linux läuft das Tab-Skript getrennt von den Skripten der Website, die Website kann
  es nicht umbiegen. Windows (WebView2) bietet das nicht; dort bleibt die bekannte Grenze, dass eine Website Lese-Ergebnis
  und Beschriftungen fälschen kann. Die Bestätigung zeigt deshalb Elementart und Adresse aus der App.
- **Seite gehärtet:** Die Content Security Policy der Apps erlaubt nur noch die beiden eigenen Skripte der Oberfläche,
  benannt per SHA-256 (bisher: jedes Inline-Skript). Eingeschleustes HTML mit Skript oder `onclick` läuft nicht.
- **Bekannte Grenzen:** Das Freigabe-Protokoll schreibt weiter die Oberfläche (Schritt 2 lässt Aktionen anhalten, wenn
  es nicht schreiben kann). Die Oberfläche kann weiterhin Adressen im Browser des Systems öffnen. Tools aus dem
  Team-Standard mit Schalter aus erkennt die App nicht selbst als Tool (sie fragt dann wie bei einer fremden Adresse).
- **PACE:** P = PR und nächstes Release. A = Schalter je Tool aus lassen oder Funktion „chat“ abschalten, Fix als nächste
  Version. C = Vorversion; `ki-modelle.json` ist unverändert, die Erlaubnis der App ist ein Zusatz in ihren eigenen
  Einstellungen und wird von älteren Versionen ignoriert. E = Release zurückziehen, Sicherheitshinweis, Kev informieren.
- Tests: `tests/tab_grenze_test.py` (Tor 1: 54 Prüfungen am echten Linux-Programm im echten Fenster, Nachrichten wie von
  einer übernommenen Oberfläche), `tests/tabschutz.test.js` (15, davon 3 neu), `tests/seitenschutz.test.js` (2 neu),
  `tests/tab_host_test.py` neu gefasst (Abgleich der drei Apps). Windows-App in der Cloud gebaut (0 Fehler, 0 Warnungen).
  **Mac-App hier nicht kompiliert, Mac und Windows nicht von Hand geprüft.**
- Unterlagen: `docs/KI-ANBINDUNG.md`, `docs/DATENSCHUTZ-UND-SICHERHEIT.md`, `docs/HANDBUCH.md`,
  `docs/ENTWICKLUNGSPROZESS.md`. Info für Datenschutzbeauftragte: Satz „Schutz in der App“ kommt mit dem Release,
  das diesen Schritt enthält (Kevs Entscheidung 20.12.2026).
- *EN: Trust boundary moved into the apps (harness step 1). The page no longer sends code for tabs; it names an action
  from a fixed list and its values, and the script that runs in a tab is part of the apps. Each app checks the address
  (from its own browser view) and the per-tool switch itself, keeps the per-tool permission in its own settings, and
  asks the person in a window of the app before any click or input with an effect, any outside address and a second
  tool in a conversation; Decline is the default. Plain links inside a tool are loaded by the app as navigation, so a
  script behind a link never runs unasked. On Mac and Linux the tab script runs in its own script world. The page's
  Content Security Policy now names its two scripts by SHA-256 instead of allowing any inline script. After the update
  the app asks once for every tool that was already switched on. Mac build not compiled here; Mac and Windows not
  tested by hand.*

## [2026V0.34] – 20.12.2026 (technische Version 2026.12.20.1)

Ab hier heißen Releases nach dem Schema `JJJJVx.y` (Kevs Vorgabe vom 20.12.2026). Tag, Dateinamen und die Version in
der Update-Datei bleiben für dieses Release `2026.12.20.1`, weil installierte Apps nur dieses Format als Update
annehmen. Mit dem nächsten Release lernen die Apps das neue Format und werten es höher als jedes alte.
*EN: From now on releases are named `YYYYVx.y`. Tag, file names and update-file version stay `2026.12.20.1` for this
release so installed apps accept the update; the next release teaches the apps the new format.*

Enthält die Pull Requests #21 bis #28 (Abschnitte unten): lebende Regeln (Teil 1), KI- und Tool-Inventar mit
Landkarte, Tab-Schutz für die KI, mitwachsende Textfelder sowie README, Landingpage und Info für
Datenschutzbeauftragte. Wer 2026.12.06.1 nutzt und Updates eingeschaltet hat, bekommt diese Version per Klick.
Installer weiter unsigniert (bewusst zurückgestellt).

### Release vorbereitet (20.12.2026, Risiko klein)
- Version 2026.12.20.1 in App und MCP-Server; Release-Notizen `docs/releases/2026.12.20.1.md` (daraus entstehen auch
  die Notizen in der signierten `rosetta-update.json`).
- Landingpage: Roadmap „Schon da“ um lebende Regeln, Inventar und Tab-Schutz ergänzt, „Als Nächstes“ nennt Teil 2 der
  lebenden Regeln; Feature-Liste (strukturierte Daten) und `llms.txt` ergänzt.
- README: Version, Funktionen (lebende Regeln, Inventar, KI im Tab), Roadmap. Handbuch, Konzept, KI-Anbindung und
  Datenschutz-Dokument nennen 2026.12.20.1 statt „nächste Version“ oder „noch nicht veröffentlicht“.
- Info für Datenschutzbeauftragte Fassung 5 (DE und EN): Version 2026.12.20.1, Steckbriefe für das Inventar,
  Regel-Version und Kenntnisnahme im Protokoll; weiter zwei Seiten. Der Satz zum Tab-Schutz kommt erst, wenn die Apps
  Tab-Aktionen selbst prüfen (Kevs Entscheidung vom 20.12.2026).

*EN: Release 2026.12.20.1: version bump in app and MCP server, release notes (also used for the signed update file),
landing page roadmap, structured data and llms.txt, README, documents name 2026.12.20.1, information sheet for data
protection officers version 5 (inventory profiles, rule version and acknowledgement in the log).*

### KI im Tab abgesichert: Schalter je Tool, Freigaben, Protokoll, Rahmen und Stopp (19.12.2026, Risiko mittel)
- **Anlass:** Der Rosetta-Chat konnte seit 2026-12-01.2 jede https-Adresse ohne Rückfrage öffnen und in jedem offenen
  Tab handeln; Freigaben hingen an einer Wortliste, einzelne Tab-Aktionen standen nicht im Protokoll.
- **Schalter je Tool, ab Werk aus:** Im Tool-Fenster gibt es „KI im Tab“ mit „KI darf dieses Tool im Tab bedienen“.
  Ohne den Schalter öffnet, liest und klickt die KI dort nicht; die Tab-Liste zeigt ihr weder Titel noch Adresse.
  Der Schalter ist eine persönliche Einstellung (`einstellungen/ki-modelle.json`, Abschnitt `tabs`) und steht nicht
  in der Tool-Datei: Team-Standard und KI-Vorschläge können ihn nicht setzen. **Nach dem Update ist die Bedienung für
  alle Tools aus**, bis du sie einschaltest.
- **Fremde Adressen nur nach Freigabe:** Adressen, die zu keinem Tool gehören, zeigt Rosetta vollständig an, bevor sie
  geöffnet werden, auch bei Links aus einem Tool heraus. Ein zweites Tool im selben Gespräch braucht einmal die Freigabe.
  Die Adresse eines Tabs kommt dabei von der App, nicht von der Seite im Tab.
- **Freigabe für jede Aktion mit Wirkung:** Frei sind nur Lesen, Scrollen und Links im selben Tool. Jeder andere Klick
  (auch Knöpfe ohne Text) und jede Eingabe oder Auswahl wartet auf *Erlauben*. Je Tool einstellbar: „Eingaben in
  Felder ohne einzelne Freigabe“ und „Nur mit dem lokalen Modell“. Die KI schreibt weiter nie in Passwortfelder, neu
  auch nicht in Felder für Einmal-Codes und Kartendaten.
- **Protokoll je Aktion ohne Inhalte:** neue Einträge `tab-aktion` (Tool oder Seite, Art der Aktion, Art des
  Elements, Modell, freigegeben oder nicht), `ki-tab-erlaubt`, `ki-tab-entzogen`. Die Einträge zu Freigaben im Tab
  enthalten keine Beschriftungen und keine eingegebenen Texte mehr.
- **Rahmen und Stopp im Tab:** Der bediente Tab zeigt einen Rahmen und oben eine Leiste mit *Stopp*. Stopp hält das
  Gespräch vor der nächsten Aktion an; am Ende des Laufs verschwindet der Rahmen.
- **Nicht enthalten:** Tab-Schritt in Abläufen (Variante B), Tab-Werkzeuge über MCP und weitere Anbieter (Variante C).
  Die drei Apps (Mac, Windows, Linux) sind unverändert; der Schutz sitzt in der gemeinsamen Oberfläche.
- **PACE:** P = PR und nächstes Release. A = Schalter je Tool aus lassen (Standard) bzw. Funktion „chat“ abschalten.
  C = Vorversion; die neue Angabe `tabs` in `ki-modelle.json` ist ein Zusatz, ältere Versionen ignorieren sie.
  E = Release zurückziehen, Kev informieren.
- Tests: 12 neue Browser-Prüfungen (`tests/tabschutz.test.js`, Deutsch und Englisch, mit echten Seiten als Tabs und
  strenger Content-Security-Policy), neuer Abgleich der drei Apps (`tests/tab_host_test.py`). Das Tab-Skript lief
  zusätzlich in der echten Linux-Webansicht (WebKitGTK). Auf Mac und Windows noch nicht von Hand geprüft.
- Unterlagen: `docs/KI-ANBINDUNG.md`, `docs/DATENSCHUTZ-UND-SICHERHEIT.md`, `docs/HANDBUCH.md`. Info für
  Datenschutzbeauftragte (Fassung 4): geprüft, keine Aussage wird falsch; ein Satz zum Tab-Schutz ist für Fassung 5
  vorgemerkt.
- *EN: AI in tabs secured. A switch per tool (“AI may operate this tool in the tab”, off by default, a personal
  setting that neither a team standard nor an AI suggestion can set). Outside addresses and a second tool in the same
  conversation need approval with the address shown. Only reading, scrolling and links inside the same tool are free;
  every other click and every input needs approval. One log line per tab action without content. The operated tab
  shows a frame with a Stop button. After the update, operation is off for all tools until switched on.*

### Textfelder wachsen mit dem Inhalt (19.12.2026, Risiko klein)
- **Mehrzeilige Textfelder passen ihre Höhe an den Text an** (Kevs Wunsch nach dem Test vom 18.12.2026): Ein Feld
  startet klein wie bisher. Sobald man hineinklickt oder schreibt, wird es so hoch wie sein Inhalt, sodass der ganze
  Text auf einen Blick lesbar ist. Gilt für alle mehrzeiligen Felder der Oberfläche, zum Beispiel „Punkte zum Abhaken“
  und „Text“ im Ablauf-Editor, Vorlagentext, Notizen, Standards und die Eingabe im Assistenten, auf Mac, Windows und
  Linux gleich (eine gemeinsame Web-Oberfläche, kein Host geändert).
- **Höchstgrenze:** 60 % der Fensterhöhe, darüber rollt der Text im Feld (Eingabe im Assistenten: 35 %). Die Seite
  springt beim Schreiben nicht. Wer ein Feld selbst am Griff größer oder kleiner zieht, behält seine Höhe. Ein
  geleertes Feld geht auf die Starthöhe zurück.
- Technik: neuer Teil `web/quellen/textfeld.js` (ein Zuhörer für alle Textfelder, auch später erzeugte); keine
  Änderung an Daten, Dateiformaten oder Datenflüssen, die Info für Datenschutzbeauftragte bleibt gültig.
- Geprüft: neue Prüfungen `tests/textfeld.test.js` (Deutsch und Englisch, kurzer und sehr langer Text, Rollposition,
  selbst gezogene Höhe, weitere Felder); alle 95 Browser-Prüfungen grün.
- PACE: P = mit dem nächsten Release; A = `textfeld.js` aus `build.py` nehmen, Felder verhalten sich wie zuvor;
  C = Vorversion; E = nicht nötig (keine Daten betroffen).

*EN: Multi-line text fields now grow with their content: they start small and, once you click into them or type,
become as tall as the text (up to 60 % of the window height, then they scroll). Applies to all multi-line fields on
all platforms; a manually resized field keeps its height. No change to data or data flows.*

### Lebende Regeln: Frische-Siegel, Ampel, Kenntnisnahme, Regel-Monitor (18.12.2026, Risiko mittel)
Ziel: Niemand arbeitet unbemerkt nach einer überholten Regel, und jede Freigabe hält fest, nach welcher Fassung geprüft
wurde. Teil 1 des Konzepts „Lebende Regeln, Teams und Rollen, Inventar, EU-Cloud“; Kevs Entscheidungen vom 18.12.2026
(Pflicht-Regeln mit Notfall-Weiter statt harter Sperre, Namen der Offenen nur zum Nachfassen). Keine Teams und Rollen,
kein Inventar, keine Cloud. Die Programme für Mac, Windows und Linux sind unverändert, nichts Neues wird gesendet.
- **Steckbrief je Standard:** verantwortliche Person, Version (zählt bei jeder Änderung der Regeln hoch), gültig ab,
  nächste Prüfung (Vorschlag: in 12 Monaten), Status Entwurf, Gültig oder Ausgelaufen. Nur gültige Standards greifen in
  Abläufen, zählen in der Abdeckung und gehen an eine KI.
- **Regel-Monitor** (Standards > „Regel-Monitor“): Liste „fällig“ mit erreichtem Prüfdatum, Regeln ohne verantwortliche
  Person oder Prüfdatum (mit Sammel-Eintrag) und Paket-Standards, die von der aktuellen Paket-Fassung abweichen
  („Paket-Fassung übernehmen“ oder „Meine Fassung behalten“). Rosetta ändert Regeln nie von selbst.
- **Frische-Siegel des Team-Standards:** Beim Veröffentlichen steht ein signiertes „gültig bis“ in `rosetta-team.json`
  (Standard 14 Tage, wählbar 7, 14, 30, 60). Die App der gestaltenden Person erneuert es still beim Start, höchstens
  einmal am Tag, und veröffentlicht dabei nur, was schon veröffentlicht war. Ältere Rosetta-Versionen lesen den
  Team-Standard unverändert. Eine Team-Datei per Mail trägt kein Siegel.
- **Ampel für alle im Team:** Grün als kleine Zeile auf dem Start. Gelb mit Klartext, wenn das Siegel abgelaufen ist
  („seit 17 Tagen nicht aktualisiert, prüfe die Synchronisierung“). Rot nur bei Abläufen mit Pflicht-Regeln aus dem
  Team: Start erst nach **Notfall-Weiter** mit einem Grund aus einer festen Auswahl; Eintrag „Notfall-Weiter“ im
  Freigabe-Protokoll. Abläufe „ohne Klick“ mit Team-Pflicht-Regeln laufen dann nicht. Ein älterer Stand im Ordner als
  der zuletzt geprüfte wird nicht mehr übernommen.
- **Kenntnisnahme:** Die gestaltende Person markiert eine Veröffentlichung als „wesentliche Änderung“ mit einem Satz.
  Jede Person bestätigt einmal „Gelesen und verstanden“; der Eintrag steht signiert in ihrem eigenen Protokoll. Die
  Übersicht für die Leitung zeigt den Anteil („12 von 14“), das PDF ebenso. Wer noch offen ist, sieht nur die
  gestaltende Person auf Klick, zum Nachfassen. Voraussetzung für den Anteil: Protokolle werden im Team gesammelt.
- **Regel-Version im Freigabe-Protokoll:** Jeder Lauf notiert zusätzlich die Version jedes beteiligten Standards
  (`fassungen`), die Version des Team-Standards und ein Notfall-Weiter. Ändert sich eine Pflicht-Regel während eines
  offenen Laufs, fragt Rosetta beim nächsten Schritt alle Pflicht-Regeln neu ab.
- **KI über MCP:** `standards_lesen` liefert nur gültige Standards, je mit Version. Ist die Kopie des Team-Standards
  abgelaufen, steht ein klarer Hinweis dabei.
- Nebenbei behoben: Die Ankreuzfelder im Team-Kasten („Deine erste Woche“, „Einfache Ansicht“) waren verrutscht.
- PACE: Alternative = Schalter `LIVE_SWITCH` (Siegel, Sperre, Kenntnisnahme einzeln aus); Datenformat nur erweitert.
- Geprüft: 12 neue Prüfungen in `tests/lebende-regeln.test.js`, 7 in `tests/lebende_regeln_test.py`; alle bisherigen
  bleiben grün. Info für Datenschutzbeauftragte geprüft, siehe Hinweis im Abschnitt „Offen“ der Änderung.
- Bewusst nicht gebaut: eigene Kopien von Team-Abläufen mit geänderter Vorlage (Rosetta merkt sich heute nicht, woher
  eine Kopie stammt); Vertretung beim Erneuern des Siegels (kommt mit Teams und Rollen).

*EN: Living rules. Every standard gets a profile (responsible person, version, valid from, next review, status); only
valid standards apply. New rule monitor lists what is due. The team standard carries a signed freshness seal ("valid
until", 14 days by default) that the designing person's app renews silently; everyone else sees green or yellow, and
workflows with mandatory team rules only start through an emergency continue with a fixed reason once the seal has
expired. Essential changes are confirmed once as "read and understood"; management sees the share only. Every run logs
the versions of the standards involved. The MCP server serves valid standards only. No change to the desktop apps.*

### KI- und Tool-Inventar mit Landkarte (18.12.2026, Risiko mittel)
- **Steckbrief je Tool:** Im Tool-Fenster gibt es den aufklappbaren Abschnitt „Steckbrief für das Inventar“: Art (Tool,
  KI-System, Tool mit KI-Funktion), Anbieter und Speicherort, Bereiche, Datenarten, Schutzbedarf, Auftragsverarbeitung,
  KI-Risikoklasse, Status und nächste Prüfung. Alles freiwillig. Der Steckbrief ist ein Zusatz in der Tool-Datei
  (`steckbrief`), kein neues Dateiformat; ältere Versionen lesen die Datei weiter.
- **Neuer Bereich „Inventar“** (unter „Mehr“, außerdem erreichbar aus Standards, Abdeckung und KI-Register) mit
  **Landkarte** wie ein Organigramm: oben das Team, darunter die Bereiche, darunter die Tools, an jedem Tool seine
  KI-Funktion. Vier Ansichten: Nutzung, Regeln, Risiko, Lücken. Kachelgröße zeigt die Nutzung, der Rand den
  Schutzbedarf. Dazu eine Liste und der Export als Tabelle (CSV), z. B. als Tool-Liste für ISO 27001 (5.9) oder als
  Übersicht der Verträge zur Auftragsverarbeitung.
- **Zuordnung direkt in der Landkarte:** Klick auf den Namen ganz oben ändert ihn (Vorgabe „Mein Arbeitsplatz“ oder der
  Team-Name). An jedem Tool steht „Bereich zuordnen“ mit Auswahl der vorhandenen Bereiche und Feld für einen neuen;
  Bereiche lassen sich umbenennen. Ohne Zuordnung erklärt ein Hinweis den ersten Schritt.
- **Lücken**, die Rosetta zeigt: hoher Schutzbedarf ohne Regel, personenbezogene Daten ohne Vertrag zur
  Auftragsverarbeitung, KI ohne Risikoklasse, keine verantwortliche Person, nächste Prüfung überfällig.
- **Zahlen lokal und ohne Tracking:** Regeln und Pflicht-Regeln je Tool, Abläufe je Tool, Läufe der letzten 90 Tage aus
  dem Freigabe-Protokoll. **Team-Zahlen** gibt es nur zusammengefasst und erst, wenn mindestens 5 Personen beitragen;
  Zahlen je Person gibt es nicht.
- **KI-Register liest die Steckbriefe:** Tools der Art „KI-System“ oder „Tool mit KI-Funktion“ stehen im KI-Register.
  Ältere Einträge aus dem Ablauf „KI-System ins KI-Register aufnehmen“ bleiben lesbar und lassen sich mit einem Klick
  in einen Steckbrief übernehmen; die Notiz bleibt erhalten.
- **KI nur als Vorschlag:** Das MCP-Werkzeug `tool_vorschlagen` kann einen Steckbrief mitgeben, `tools_auflisten`
  nennt ihn. Eingestuft und übernommen wird von Menschen.
- **Schalter** unter Speichern und Einstellungen > „Inventar und Landkarte“: aus = Bereich verschwindet, das
  KI-Register zeigt wieder nur die Notizen, Steckbriefe bleiben gespeichert.
- Änderungen am Steckbrief stehen im Freigabe-Protokoll (`steckbrief-geaendert`, `register-uebernommen`), ohne Freitext.
- **Nicht enthalten:** Team-Rollen und Arbeitsbereiche, lebende Regeln (Regel-Monitor), KI-Register als PDF,
  Vorbefüllung des Verzeichnisses von Verarbeitungstätigkeiten.
- Tests: 10 neue Browser-Prüfungen (`tests/inventar.test.js`), 3 neue MCP-Prüfungen.
- *EN: AI and tool inventory with a map. Each tool gets an optional profile (type, provider, storage location, areas,
  types of data, protection need, data processing agreement, AI risk class, status, next review). New “Inventory” area
  with an org-chart style map (usage, rules, risk, gaps), a list and CSV export. The AI register now reads the
  profiles; older register notes stay readable and can be taken over with one click. Counts are local; team numbers
  only as a sum and only from 5 contributing people. Can be switched off in the settings.*

### Wortlaut-Lücken geschlossen: Info für Datenschutzbeauftragte und Pilot-Text (18.12.2026, Risiko klein)
- **Info für Datenschutzbeauftragte, Fassung 4 (PDF, DE und EN):** Abschnitt 8 „Bekannte Grenzen“ nennt jetzt als
  ersten Punkt „Regeln greifen nur in Rosetta“: Wer eine Aufgabe außerhalb erledigt, wird nicht aufgehalten; Rosetta
  sperrt keine anderen Programme, das Protokoll zeigt nur, was über Rosetta lief. Derselbe Wortlaut wie auf der
  Landingpage und im README. Stand 18.12.2026, weiter für Version 2026.12.06.1; sonst kein Text geändert. Seite 2 ist
  dafür etwas enger gesetzt, es bleiben zwei Seiten.
- **Pilot-Text:** Landingpage (Abschnitt „Pilot“, FAQ, `llms.txt`) und README sagen jetzt, dass der Pilot kostenlos
  ist und AI-Gambit das Unternehmen im Gegenzug als Referenz nennen darf (Kevs Entscheidung vom 18.12.2026).
- Geprüft: beide PDFs zwei Seiten, Text gegen Fassung 3 verglichen (nur der neue Punkt und das Datum); Landingpage
  gebaut, Deutsch und Englisch. Keine Änderung an der App.

*EN: Wording gaps closed: the information sheet for data protection officers (version 4, DE and EN) now lists the
limit "Rules apply only inside Rosetta"; the pilot text on the landing page (section, FAQ, llms.txt) and in the README
states that the pilot is free and that AI-Gambit may name the company as a reference in return. No change to the app.*

### Landingpage geschärft nach externer Analyse (15.12.2026, Risiko klein)
- **Wortlaut:** Das Freigabe-Protokoll heißt auf der Landingpage jetzt wie im README „nachvollziehbar“ statt
  „manipulationssicher“ (EN „traceable“ statt „tamper-evident“), mit dem Zusatz „nachträgliche Änderungen fallen auf“.
- **Neue Live-Demo „Angebot über 6.000 €“** als erste Demo: derselbe Lauf wie der Probelauf in der App. Rosetta hält bei
  15 % Rabatt an, bietet die Ein-Klick-Korrektur, verlangt die Vier-Augen-Prüfung und zeigt den Nachweis. Die Demo
  „Datei nach Standard ablegen“ bleibt als zweiter Reiter.
- **Neuer Abschnitt „Einsatzfelder“:** Einarbeitung, fest verankerte Arbeitsanweisungen (SOPs), Freigaben mit
  Vier-Augen-Prinzip, Nachweis für Datenschutz und Audit, KI nach euren Regeln, Vertretung und Übergabe.
- **Nutzen in drei Säulen** geordnet (Gleiche Abläufe für alle, Nachweis nebenbei, KI nach euren Regeln), dazu „Im
  Betrieb“. Keine Kachel ist neu, keine entfällt.
- **Neuer Abschnitt „Was Rosetta nicht ist“:** rechtliche Verantwortung bleibt beim Unternehmen; Regeln greifen nur in
  Rosetta, andere Programme werden nicht gesperrt; Protokoll nachvollziehbar, nicht fälschungssicher; kein
  Automatisierungswerkzeug; Vorabversion; Unabhängigkeit durch offenen Quellcode und lesbare Dateien. Dieselben Grenzen
  stehen jetzt im README.
- **Pilot-Einstieg:** Abschnitt „Rosetta im eigenen Unternehmen testen“ mit E-Mail-Knopf und Ansprechperson, verlinkt
  aus Kopf, Demo, Roadmap und Abschluss.
- **Unterlagen sichtbar:** Die Info für Datenschutzbeauftragte (PDF, DE und EN) liegt jetzt unter `landing/dokumente/`
  und ist auf der Seite verlinkt, zusammen mit Sicherheitsdokument, Prüfsummen und der neuen `SECURITY.md`
  (Meldeweg für Schwachstellen).
- **Roadmap** in der Reihenfolge vom 07.12.2026 wie im README: Schlüsselbund unter „Jetzt“, Erinnerung zur Pflege und
  Teams und Rollen unter „Als Nächstes“.
- Unterzeile im Kopf beginnt mit „Damit jeder im Team weiß, wie die Arbeit bei euch richtig gemacht wird.“ Fünf neue
  Fragen in der FAQ (auch in den strukturierten Daten und `llms.txt`).
- Im Browser geprüft, Deutsch und Englisch, breit und schmal: 20 Punkte je Sprache, unter anderem Regel-Stopp,
  Pflicht-Regel nicht überspringbar, Nachweis verkettet, alte Demo unverändert, PDF abrufbar, keine Konsolenfehler.
- Info für Datenschutzbeauftragte geprüft: Die Grenze „Regeln greifen nur in Rosetta“ fehlt dort noch; Ergänzung
  folgt mit der nächsten Fassung. Keine Änderung an der App.

*EN: Landing page sharpened after an external review: "traceable" instead of "tamper-evident"; new first live demo
"Quote over €6,000" (rule stop, four-eyes check, proof); new sections "Where it helps" and "What Rosetta is not";
benefits grouped into three pillars; pilot entry with contact; data protection information sheet, checksums and new
SECURITY.md linked; roadmap order as in the README. No change to the app.*

### README auf den aktuellen Stand (07.12.2026, Risiko klein)
- Freigabe-Protokoll heißt jetzt „nachvollziehbar“ statt „manipulationssicher“ (EN „traceable“ statt „tamper-evident“),
  wie auf der Landingpage.
- Funktionen ergänzt, die mit 2026.12.06.1 erschienen sind: Probeläufe, Updates per Klick, Firmenkonto (SSO) und
  zentrale Verteilung, App-Fenster auf Deutsch und Englisch; im englischen Teil auch die Compliance-Pakete.
- Datenschutz und FAQ nennen, was nur nach Einschalten ins Netz geht (KI-Schritt, Update-Abfrage, Firmenkonto).
- Neuer Abschnitt Roadmap (DE/EN) in Kevs Reihenfolge vom 07.12.2026: Schlüsselbund (in Arbeit), Erinnerung zur Pflege,
  Teams und Rollen, optionale Team-Cloud in Deutschland bzw. der EU; signierte Installer offen.
- Info für Datenschutzbeauftragte geprüft: nicht betroffen, keine Änderung. Keine Änderung an der App.

*EN: README brought up to date: "traceable" instead of "tamper-evident" approval log, features shipped in 2026.12.06.1
added, what goes online only when switched on, new roadmap section. Information for data protection officers needed
no change. No change to the app.*

### Windows-Praxistest abgehakt (07.12.2026, Risiko klein)
- Landingpage: Roadmap „Jetzt“ nennt beim Pilot keinen Windows-Test mehr („Rückmeldungen aus dem echten
  Arbeitsalltag“). Die Kachel „Praxistest auf Windows-Arbeitsplätzen“ (In Arbeit) wird zu „Eigene App für Windows,
  Mac und Linux“ (Verfügbar), weil Kev die Windows-App am 05.12.2026 auf echter Hardware (Windows 10) getestet hat.
- README, Handbuch und Konzept nennen den bestandenen Test statt „noch nicht auf echter Hardware getestet“.
- Info für Datenschutzbeauftragte geprüft: nennt den Windows-Test nicht, keine Änderung nötig. Keine Änderung an der App.

*EN: Windows field test ticked off: the roadmap's "Now" no longer mentions a Windows test, the "Field test on Windows
desks" card becomes "Native app for Windows, Mac and Linux" (available); README, manual and concept updated. The
information for data protection officers needed no change. No change to the app.*

## [2026.12.06.1] – 06.12.2026

Enthält die Pull Requests #10 bis #19 (Abschnitte unten). Erstes Release mit automatischen Updates: Ab dieser Version
melden die Apps neue Versionen, wenn die Person es einschaltet; von 2026.12.05.1 aus wird diese Version noch einmal von
Hand installiert. Installer weiter unsigniert (bewusst zurückgestellt).

### Release vorbereitet (06.12.2026, Risiko klein)
- Version 2026.12.06.1 in App und MCP-Server; Release-Notizen `docs/releases/2026.12.06.1.md` (daraus entstehen
  auch die Notizen in der signierten `rosetta-update.json`).
- Landingpage: „Updates mit einem Klick“ als verfügbar; Roadmap „Schon da“ um Updates, Firmenkonto, zentrale
  Verteilung und Compliance-Pakete ergänzt; Schlüssel im Schlüsselbund nach „Als Nächstes“ (von Kev zurückgestellt).
- Handbuch, Konzept und Datenschutz-Dokument nennen 2026.12.06.1 statt „nächste Version“.

*EN: Release 2026.12.06.1: version bump in app and MCP server, release notes (also used for the signed update file),
landing page and roadmap updated, documents name 2026.12.06.1 instead of "next version".*

### Prozess: Info für Datenschutzbeauftragte bei jeder Änderung prüfen (06.12.2026, Risiko klein)
- Neuer Prüfpunkt in `docs/ENTWICKLUNGSPROZESS.md` (Check und Release) und in der Vorlage für Pull Requests: Bei jeder
  Änderung wird geprüft, ob die zweiseitige Info für Datenschutzbeauftragte (Deutsch und Englisch) noch stimmt, und
  sie wird sonst neu erstellt. Gelöstes kommt aus „Bekannte Grenzen“ heraus. Keine Änderung an der App.

*EN: Process: every change now checks whether the two-page information for data protection officers (DE and EN) is
still correct and rebuilds it if not. No change to the app.*

### EU-AI-Act-Paket mit KI-Register (05.12.2026, Risiko mittel)
- **Neues Compliance-Paket „KI-Verordnung (EU AI Act)“** bei den Startpaketen (als „Compliance-Paket“ markiert, nie
  vorausgewählt, an keine Lizenz gebunden) für Unternehmen, die KI einsetzen: 7 Standards mit Verweisen und 5 Abläufe:
  KI-System ins KI-Register aufnehmen (Art. 5, 6), KI-Schulung festhalten (Art. 4), KI-Inhalt veröffentlichen
  (Kennzeichnung, Art. 50), Hochrisiko-KI vor dem Einsatz prüfen (Art. 13, 14, 26, 27) und KI-Vorfall melden (Art. 73).
  12 Pflicht-Regeln prüft Rosetta selbst, zum Beispiel startet „KI-System ins KI-Register aufnehmen“ nicht ohne
  Prüfung auf verbotene Praktiken und „KI-Inhalt veröffentlichen“ nicht ohne Entscheidung zur Kennzeichnung.
- **KI-Register** unter Standards > „KI-Register“ (und aus der Abdeckung): je KI-System der jüngste Eintrag mit Zweck,
  Risikoklasse, Verantwortlichen, Status und Datum; Hochrisiko und Unklares sind markiert, abgeschaltete Systeme grau.
  Speichern als Tabelle (CSV). Die Einträge sind die Notizen der Abläufe; es gibt keine neue Datei und kein neues Format.
  Rosetta stuft nicht selbst ein: Die Risikoklasse trägt die Person ein.
- **Abdeckung „EU AI Act“** mit 8 Pflichten in einfachen Worten (vorher Stellen aus dem Katalog). Stand Dezember 2026
  nach dem Digital Omnibus (Verordnung (EU) 2026/1744): Art. 4, 5 und 50 gelten, die Hochrisiko-Pflichten für Anhang III
  ab 2. Dezember 2027; das steht an den betroffenen Zeilen. Katalog um Art. 27 und Art. 73 ergänzt.
- **Fehler behoben (DSGVO-Paket, noch in keinem Release):** Auswahlwerte mit Komma („Nein, alles kann gelöscht werden“,
  „Ja, Folgenabschätzung liegt vor“) wurden beim Start als ungültig abgelehnt, „Löschanfrage bearbeiten“ und
  „Datenschutz-Check für ein neues Vorhaben“ ließen sich so nicht starten. Erklärte Auswahlwerte gelten jetzt als
  ganzer Wert, in der App und im MCP-Server.
- **Keine Rechtsberatung:** Paket, Abdeckung und Register sagen das ausdrücklich. Rechtliche Durchsicht der Texte durch
  eine Fachperson vor dem Release empfohlen.
- Datenformat nur erweitert; nichts wird gesendet.
- Neue Prüfungen: `tests/aiact.test.js` (6), eine in `tests/dsgvo.test.js`, zwei im MCP-Probelauf; gesamt 89
  Oberflächen-Prüfungen grün.

*EN: New compliance pack “EU AI Act” for companies that use AI: 7 standards and 5 workflows (AI register, AI training,
labelling AI content, high-risk check, AI incidents), 12 mandatory rules checked by Rosetta itself. New AI register view
(latest entry per AI system, CSV export) and an 8-duty coverage list (as of December 2026, after the Digital Omnibus).
Fixed: choice values containing a comma were rejected, which blocked two GDPR workflows. Explicitly no legal advice.*

### Onboarding: zwei Probeläufe zeigen Regel-Stopp und Nachweis (05.12.2026, Risiko klein)
- **Probelauf „Angebot über 6.000 €“:** 15 % Rabatt sind vorausgefüllt. Rosetta hält am Feld an und nennt die Regel
  („Rabatte über 10 % nur nach Rücksprache mit der Leitung“). Ein Klick setzt 10 %. Danach prüft Rosetta das
  Gültigkeitsdatum selbst, die Vier-Augen-Regel (ab 5.000 € netto) bestätigt ein Mensch, bevor die E-Mail dran ist.
- **Probelauf „Datenschutz-Auskunft“:** Der Eingang ist nur als „letzte Woche“ notiert. Rosetta verlangt ein Datum
  (Monatsfrist), der Nachweis nennt DSGVO Art. 12 und Art. 15.
- **Nachweis am Ende:** Rosetta zeigt genau den Eintrag, den ein echter Lauf ins Freigabe-Protokoll schreibt (wann, wer,
  was, Ergebnis mit Regelstand, ohne Inhalte). Der Text kommt aus derselben Funktion wie beim echten Lauf.
- **Nichts passiert wirklich:** kein Speichern, keine Aufgabe, keine Notiz, keine E-Mail, kein Tool, kein
  Protokolleintrag. Was nicht passiert ist, steht aufklappbar unter dem Nachweis.
- **Wo:** auf der Vertrauensseite beim ersten Start („Erst ausprobieren?“), als Kachel auf der Startseite und über die
  Suche („Probelauf“). Deutsch und Englisch. Abschaltbar über `PROBE_SWITCH` in `web/quellen/probelauf.js` (PACE).
- Nebenbei: Die Zeile „Geprüft: …“ im Ablauf-Fenster erscheint auf Englisch jetzt englisch.
- Prüfungen: `tests/probelauf.test.js` (5), gesamt 82 grün.

*EN: Onboarding: two test runs ("Quote over €6,000", "Data access request") run in the real workflow window with real
rules, stop visibly at the broken rule, and end with the exact approval-log entry a real run would write. Nothing is
saved, created, opened or sent. On the trust page, as a start tile and in search.*

### Geteilte Ansicht: ganze Seiten, alle Tabs oben, jeder Tab schließbar (05.12.2026, Risiko klein)
- **Ganze Seiten:** In der Ansicht mit 2 oder 4 Tabs zeigt jedes Feld seine Seite so, wie sie im großen Fenster
  aussähe, nur verkleinert (bei 4 Tabs etwa auf die Hälfte, nie unter 30 %). Knopf „Ganze Seiten“ neben 1/2/4, an ab
  Werk, die Wahl bleibt gespeichert. Dieselbe Regel in allen drei Apps (`fit_zoom`, geprüft in `tests/ansicht_test.py`).
- **Mac: alle Tabs in der Tab-Leiste.** Die Tab-Leiste der Mac-App ordnet ihre Knöpfe jetzt selbst an; jeder offene
  Tab hat immer seinen Knopf. Passen nicht alle hin, werden die Knöpfe schmaler (Titel enden mit „…“).
- **Jeder Tab außer Rosetta schließbar, auch im Feld:** Die Leiste über jeder Seite hat jetzt „×“ (Mac, Linux; Windows
  hatte „Tab schließen“ schon). Rosetta selbst bleibt immer offen.

*EN: Split view: "Whole pages" (on by default) shows each pane's page as in the full window, scaled down; the Mac tab
bar now always shows every open tab; every tab except Rosetta can be closed from its pane.*

### Mac: Dateidialoge ohne veraltete Aufrufe (05.12.2026, Risiko klein)
- Die Dateiauswahl der Mac-App (Sicherung einspielen, Datei für „KI fragen“) nutzt `allowedContentTypes` statt des
  seit macOS 12 veralteten `allowedFileTypes`. Erlaubt sind dieselben Dateiarten. Auf dem Mac gebaut und gestartet;
  dabei auch geprüft: Die App mit der Bestätigung über das Firmenkonto und `app/pkg.sh` bauen ohne Fehler.

*EN: Mac file dialogs use `allowedContentTypes` instead of the deprecated `allowedFileTypes`; same file kinds. Mac
build with company account confirmation and `app/pkg.sh` verified.*

### Bestätigung über das Firmenkonto und zentrale Verteilung (05.12.2026, Risiko hoch, Freigabe Kev 05.12.2026)
- **Über Firmenkonto bestätigen (SSO, abschaltbar, aus ab Werk).** Eine Person kann einmal vom Anmeldedienst ihrer
  Firma (Microsoft Entra ID, Google Workspace oder jeder Dienst mit OpenID Connect) bestätigen lassen, dass ihr Name
  im Freigabe-Protokoll zu ihrem Firmenkonto gehört. Die Bestätigung ist an den persönlichen Protokoll-Schlüssel
  gebunden und steht als Eintrag „Identität über Firmenkonto bestätigt“ im Protokoll. Das ist keine Anmeldung an
  Rosetta: Die App bleibt ohne Konto und ohne Server nutzbar und verbindet sich nur nach einem Klick. Kein Passwort,
  kein Anmelde-Token wird gespeichert. Ohne hinterlegten Anmeldedienst ist die Funktion unsichtbar.
- **Team:** Wer das Team gestaltet, kann neue Mitglieder mit „Beim Anmeldedienst prüfen und bestätigen“ aufnehmen;
  Rosetta prüft dabei den Schlüssel der Bestätigung beim Anmeldedienst gegen. Der Vergleich der Schlüssel-Codes bleibt.
- **Einstellen:** Speichern und Einstellungen > Firmenkonto, für alle über den Team-Standard oder gesperrt per
  IT-Richtlinie (`Sso`, `SsoAussteller`, `SsoClientId`, `SsoDomain`).
- **Zentrale Verteilung:** neue Anleitung [`docs/VERTEILUNG.md`](docs/VERTEILUNG.md), Vorlagen in `verteilung/`
  (Windows ADMX/ADML für Intune und Gruppenrichtlinie, Mac-Konfigurationsprofil, Linux `/etc/rosetta/richtlinien.json`),
  Mac-Installationspaket mit `app/pkg.sh`. Die stille Deinstallation unter Windows (`/S`) behält die Daten immer.
  Linux liest Richtlinien jetzt auch aus `/etc/rosetta/richtlinien.json`.
- **PACE:** P = Funktion aus ab Werk; A = Schalter `SSO_SWITCH` bzw. Richtlinie `Sso` = `aus`; C = Vergleich der
  Schlüssel-Codes wie bisher, Datenformat nur erweitert; E = Release zurückziehen, Sicherheitshinweis.
- **Geprüft:** 64 Prüfungen mit nachgebautem Anmeldedienst und Vorlagen, 11 Oberflächen-Tests (gesamt 77 von 77), Linux-App live. **Offen:** echte
  Mandanten (Entra ID, Google), Lauf unter Windows und Mac, ADMX-Import in Intune.

*EN: Optional company account confirmation (SSO via OpenID Connect with PKCE, off by default, can be switched off by
policy): the company's sign-in service confirms that a person's name in the approval log belongs to their company
account, bound to their personal log key; not a login, nothing works differently without it, no token or password
stored. Team designers can confirm members with one click. New distribution guide and templates for Intune, Jamf and
Linux (`docs/VERTEILUNG.md`, `verteilung/`), Mac installer package script, silent Windows uninstall keeps data.*

### DSGVO-Paket und Abdeckungsansicht (05.12.2026, Risiko mittel)
- **Neues Compliance-Paket „Datenschutz (DSGVO)“** bei den Startpaketen (als „Compliance-Paket“ markiert, nie vorausgewählt):
  10 Standards mit Verweisen auf die Artikel und 7 Abläufe: Verarbeitung ins Verzeichnis aufnehmen (Art. 30), Anfrage zum
  Datenschutz aufnehmen (Art. 12, 16, 18, 20, 21), Auskunftsersuchen beantworten (Art. 15), Löschanfrage bearbeiten (Art. 17),
  Datenpanne melden und dokumentieren (Art. 33/34), Dienstleister freigeben mit AV-Vertrag (Art. 28, 44), Datenschutz-Check
  für ein neues Vorhaben (Art. 13, 14, 25, 35). 15 Pflicht-Regeln prüft Rosetta selbst (Feld `pruefung`), zum Beispiel
  startet „Dienstleister freigeben“ nicht ohne unterschriebenen AV-Vertrag. Das Paket überschreibt nichts und ist an keine
  Lizenz gebunden.
- **Abdeckung je Regelwerk** unter Standards > „Abdeckung zeigen“: je Pflicht in einfachen Worten, ob Regeln hinterlegt
  sind, ob ein Ablauf daran hängt und wie viele Nachweise im Freigabe-Protokoll stehen (zuletzt am …). Offene Zeilen
  bieten „Standard anlegen“ mit vorausgefülltem Verweis. Für die DSGVO gibt es eine Liste mit 16 Pflichten
  (`COVERAGE` in `web/quellen/ablauf-kern.js`); andere Regelwerke zeigen bis zu ihrem Paket die Stellen aus dem Katalog.
  Eigene Standards zählen genauso wie die aus dem Paket; „Art. 30 Abs. 1“ und „Artikel 30“ treffen „Art. 30“, DSGVO und
  GDPR gelten als dasselbe Regelwerk.
- **Keine Rechtsberatung:** Paket und Ansicht sagen das ausdrücklich. Die Abdeckung zeigt, wofür Regeln, Abläufe und
  Nachweise in Rosetta vorhanden sind, nicht, ob ein Unternehmen die DSGVO einhält. Die Liste ist nicht vollständig.
- Katalog der DSGVO-Verweise um Art. 7, 12, 14, 16, 18, 19, 20, 21, 24, 34, 37 und 44 ergänzt.
- Englisch: Paket, Prüfungen und Ansicht vollständig übersetzt; Prüfungen folgen den übersetzten Feldnamen, Verweise
  heißen dort „GDPR“. Dateinamen in Paket-Abläufen werden jetzt ebenfalls übersetzt.
- Datenformat nur erweitert: keine neuen Dateien, keine neuen Felder; nichts wird gesendet.
- Neue Prüfungen: `tests/dsgvo.test.js` (9), gesamt 65 Oberflächen-Prüfungen.

*EN: New compliance pack “Data protection (GDPR)”: 10 standards with article references and 7 workflows (records of
processing, data subject requests, access, erasure, data breach, processors, check for new projects), 15 mandatory rules
checked by Rosetta itself. New coverage view per regulation under Standards: for each duty whether rules, a workflow and
records in the approval log exist. Explicitly no legal advice and no confirmation of compliance.*
### Fenster der Apps auf Deutsch und Englisch (05.12.2026, Risiko klein)
- **Menüs, Dialoge und Tab-Leiste folgen der in Rosetta gewählten Sprache** (Mac: Menüleiste, Datei-Fenster,
  Rückfragen, Leiste der Tool-Tabs; Windows: „Menü“, Tab-Leiste, Rückfragen, Datei-Fenster; Linux: Menü, Tab-Leiste,
  Rückfragen, Datei-Fenster samt Knöpfen). Nach einem Sprachwechsel in Rosetta stellen sich auch offene Tabs sofort um.
  Vor der ersten Wahl gilt wie in der Oberfläche die Sprache des Systems (Deutsch, sonst Englisch). Knöpfe, die das
  Betriebssystem selbst beschriftet (z. B. „OK“/„Abbrechen“ in Windows-Rückfragen), bleiben in der Systemsprache.
- **Meldungen der Apps erscheinen auf Englisch:** rund 90 Hinweise und Fehlermeldungen von Mac, Windows und Linux
  (Schlüssel, Datenordner-Umzug, Team-Ordner, Anhänge, KI-Verbindung, Updates) waren in der englischen Oberfläche
  deutsch geblieben. Sie stehen jetzt im Wörterbuch `web/quellen/sprache-en.json`. Neu ist der Platzhalter `{*}` für
  einen beliebig langen technischen Zusatz (z. B. `Kopieren fehlgeschlagen: {*}`).
- **Windows-Setup zweisprachig:** Deutsch auf einem deutschen Windows, sonst Englisch (Willkommen, „Rosetta läuft
  noch“, Frage nach den Daten beim Entfernen). Menüeintrag des Linux-Pakets mit englischer und deutscher Beschreibung.
- **Neue Prüfung** `tests/host_texte_test.py`: Sprachregel der Fenster, und kein deutscher Text in den Quellen der drei
  Apps bleibt ohne englische Fassung. Dazu eine Prüfung der Meldungen in der englischen Oberfläche.
- Bewusst nicht enthalten: die Ordner-Installer der ZIP-Pakete (`linux/installer.py`, `windows/installer.ps1`) sind
  weiterhin deutsch.

*EN: Window menus, dialogs and tab bars of the Mac, Windows and Linux apps follow the language chosen in Rosetta
(system language before the first choice) and switch right after a change; about 90 app messages are now translated in
the English interface (new `{*}` placeholder in the dictionary); the Windows setup is bilingual. The folder installers
of the ZIP packages stay German for now.*

### Update-Schlüssel und Mac-Build (05.12.2026)
- **Öffentlicher Update-Schlüssel eingebaut** (`pakete/update-schluessel.pub`, gleich in allen drei Apps). Kev hat ihn auf
  dem Release-Mac erzeugt; der private Teil liegt nur dort. Damit erscheinen die automatischen Updates ab dem nächsten
  Release in den Apps.
- **Mac-Build repariert:** Seit `app/Update.swift` als zweite Datei kompiliert wird, war Startcode auf oberster Ebene
  nicht mehr erlaubt. Start jetzt über `@main` (`RosettaMain`), kompiliert mit `-parse-as-library`
  (`app/build.sh`, `app/paket.sh`).

*EN: Public update key embedded (generated on the release Mac, private part stays there); Mac build fixed for two
Swift files (`@main`, `-parse-as-library`).*

### Automatische Updates (05.12.2026, Risiko hoch, Freigabe Kev 05.12.2026)
- **Neue Versionen anzeigen, Installieren per Klick.** Standard ist aus. Nach der Einrichtung fragt Rosetta einmal
  auf der Startseite, ob es neue Versionen anzeigen soll, und sagt dabei, was gesendet wird. Eingeschaltet fragt die
  App höchstens einmal am Tag bei GitHub die Datei `rosetta-update.json` aus dem neuesten Release ab (ohne Cookies,
  Version oder Kennung). Gibt es eine neue Version, erscheint ein Hinweis mit den Neuerungen; „Installieren“ lädt die
  Datei, prüft sie, schreibt „Rosetta aktualisiert“ ins Freigabe-Protokoll und startet neu. Daten bleiben unverändert.
  Schalter und „Jetzt prüfen“ unter Speichern und Einstellungen > Updates.
- **Sicher ohne Code-Signatur des Betriebssystems:** Die Update-Datei ist mit einem eigenen Rosetta-Schlüssel signiert
  (ECDSA P-256, öffentlicher Schlüssel in der App). Angenommen werden nur gültige Signaturen, höhere Versionen, Dateien
  aus github.com/aigambitkg/Rosetta (auch nach Weiterleitungen) mit passender Größe und SHA-256. Gleiche Regeln in
  `linux/rosetta_update.py`, `app/Update.swift` und `windows/app/Update.cs`.
- **Installieren je System:** Windows startet das Setup still (`/S /NEUSTART`, ohne Administratorrechte; das Setup
  wartet, bis Rosetta beendet ist, und startet Rosetta danach). Mac ersetzt Rosetta.app aus der dmg (das alte Programm
  bleibt, wenn der Austausch scheitert); darf Rosetta sich im Ordner nicht ersetzen, öffnet sich die geprüfte dmg.
  Linux installiert das .deb über die Passwortabfrage des Systems (pkexec); ohne sie zeigt Rosetta die geprüfte Datei
  und den Befehl.
- **Für die IT abschaltbar:** `ROSETTA_UPDATES=aus`, unter Windows Richtlinie `HKLM\Software\Policies\Rosetta` Wert
  `Updates` = `aus`, auf dem Mac `defaults write local.rosetta.app Updates aus` (auch per MDM-Profil).
- **Release-Werkzeug** `pakete/update_signieren.py`: `schluessel` (einmalig, privater Schlüssel bleibt auf dem Rechner,
  öffentlicher wird eingebaut), `signieren` (schreibt `rosetta-update.json` mit Notizen aus `docs/releases/`),
  `pruefen`. Ohne eingebauten Schlüssel bleibt die Funktion unsichtbar und es wird nichts abgefragt.
- Datenschutz: neuer Befund U1 und Hinweis „Updates“ in `docs/DATENSCHUTZ-UND-SICHERHEIT.md`.
- Neue Prüfungen: `tests/update_test.py` (39, u. a. RFC-6979-Testvektor, OpenSSL-Gegenprobe, manipulierte und alte
  Update-Dateien, falsche Prüfsumme, fremde Adressen, gleicher Schlüssel in allen drei Apps) und
  `tests/update.test.js` (7, Oberfläche Deutsch und Englisch).
- Wirkt ab der ersten Version, die diese Funktion enthält; von 2026.12.05.1 aus wird noch einmal von Hand installiert.

*EN: Optional automatic updates: off by default, a one-time question explains what is sent; when switched on the app
asks GitHub once a day for a signed `rosetta-update.json` (own ECDSA P-256 key, newer versions only, GitHub only,
SHA-256 checked) and installs only after a click, recorded in the approval log. IT can switch it off.*

## [2026.12.05.1] – veröffentlicht am 05.12.2026

Enthält die Pull Requests #5 (Domain), #6 (Bildschirmfotos), #7 (Erklärvideo), #8 (Verweise, Aufgabenfeld, Ansicht)
und die Lücken unten. Windows 10 ist seit 05.12.2026 auf echter Hardware getestet (Kev). Installer weiter unsigniert.

### Lücken geschlossen (05.12.2026)
- **Probelauf zeigt den Schritt „Pflicht-Regeln bestätigen“.** Rosetta hängt diesen Schritt an jeden echten Lauf an,
  wenn Pflicht-Regeln aus Standards oder Tools noch in keiner Checkliste stehen. Bisher fehlte er im Probelauf, sowohl
  in der App als auch beim MCP-Werkzeug `ablauf_probelauf`. Jetzt zeigt der Probelauf den ganzen Lauf, inklusive der
  Regeln und ihrer Compliance-Verweise (`dient`). Im Probelauf hält nichts an: Felder dürfen leer bleiben, nichts wird
  geprüft, angelegt oder gesendet. Gleiche Logik in `web/quellen/ablauf-kern.js` und `mcp/rosetta_mcp.py`
  (`flow_rules`, `rule_step`).
- **Englische Oberfläche ohne deutsche Resttexte.** Übersetzt sind jetzt auch: der Titel „Probelauf“, die Woche bei
  Aufgaben im Probelauf („next week“), „Ohne Ablauf“ in den Aufgaben, die Liste „Geht nicht, weil …“ und die Fehler
  „Schritt N: …“ im Ablauf-Editor, die Beispiel-Platzhalter in den Schritt-Feldern des Ablauf-Editors („e.g. Lead
  {{Company}} via {{Source}}“), die Bereichs-Hinweise in der Einrichtung („Leads, quotes, follow-ups“), zwei Texte,
  die seit „Notizen“ nicht mehr passten, und die Fehlermeldungen der Apps (KI, Datei, Chat).
- **Startinhalte auf Englisch.** Wer Rosetta auf Englisch nutzt, bekommt die mitgelieferten Beispielabläufe, Vorlagen,
  Protokoll-Vorlagen, Ausgabeformate sowie Zwecke und Regeln der Standard-Tools auf Englisch (neu:
  `web/quellen/startinhalte-en.json`). Rosetta ersetzt nur Einträge, die noch genau dem Auslieferungsstand
  entsprechen, und nur einmal je Datenordner (`eingespielt`: `startinhalte-en-1`). Eigene Änderungen bleiben,
  Deutsch bleibt Deutsch. `{{Datum}}`, `{{Mein Name}}` und `{{Telefon}}` behalten als feste Felder ihren Namen.
- Neue Prüfungen: `tests/mcp_probelauf_test.py` (8), `tests/englisch.test.js` (3); `tests/regeln.test.js` prüft den
  Probelauf neu. Insgesamt 49 Prüfungen in `node tests/alle.js` plus drei Python-Prüfungen.
- Version 2026.12.05.1 (App und MCP-Server), Landingpage-Roadmap: Compliance-Verweise unter „Schon da“,
  Schlüsselbund unter „Jetzt“.

*EN: Test runs (in the app and via MCP `ablauf_probelauf`) now show the "Confirm mandatory rules" step of the real run,
without stopping anything; the English interface has no German leftovers in test runs, the workflow editor, tasks,
setup and app error messages; shipped starter content (example workflows, templates, output formats, tool rules)
appears in English for English users unless it was edited.*

### Wünsche nach dem Windows-Test (05.12.2026)
- **Compliance-Verweise an Standards (optional).** Im Standard-Editor unter „Compliance-Verweise“ Regelwerk wählen
  (DSGVO, EU AI Act, ISO/IEC 42001, ISO/IEC 27001, NIS2, BDSG, GoBD, HGB oder ein eigenes) und den Artikel anklicken
  oder eintragen, z. B. „DSGVO Art. 30“. Die Verweise stehen an der Karte des Standards, lassen sich nach Regelwerk
  filtern und erscheinen im **Freigabe-Protokoll** (Text und Daten, damit auch im PDF- und CSV-Export): bei jeder
  Änderung des Standards und bei jedem Lauf, dessen Pflicht-Regeln aus dem Standard kommen („Dient: DSGVO Art. 33“).
  Gespeichert als `verweise` in `einstellungen/standards.json`; alte Dateien bleiben gültig. Der MCP-Server gibt
  die Verweise in `standards_lesen` als `dient` aus und nimmt sie in `standard_vorschlagen` an. Nur Zuordnung:
  Rosetta prüft nichts gegen den Gesetzestext.
- **Feld „Meine Aufgaben“ über den Tools.** Zeigt die offenen Aufgaben dieser Woche und liegen gebliebene aus
  früheren Wochen (mit KW), zum Abhaken, mit Ablauf-Start und Eingabe für neue Aufgaben. Auf- und zuklappbar,
  die Wahl steht in `einstellungen/cockpit.json` (`aufgabenfeld`).
- **Hauptfeld:** „Vorlagen“ steht jetzt neben Start, Abläufe und Standards; „Aufgaben“ ist unter „Mehr“.
- **Ansicht mit 1, 2 oder 4 Tabs** in den Apps für Mac, Windows und Linux: Knöpfe „1 Tab“, „2 Tabs“, „4 Tabs“ in der
  Tab-Leiste (Tastenkürzel Strg/⌘ + 1, 2, 4). Ein Klick in ein Feld macht es zum Ziel für den nächsten Tab, ein neues
  Tool ersetzt Rosetta nie ungefragt. Die Wahl bleibt gespeichert. Auf dem Mac hat Rosetta dafür eine eigene
  Tab-Leiste statt der macOS-Fenster-Tabs (Tabs lassen sich nicht mehr als eigenes Fenster herausziehen).
- Neue Prüfungen: `tests/verweise-aufgaben.test.js` (7) und `tests/ansicht_test.py` (Regeln der geteilten Ansicht).

*EN: Optional compliance references on standards (regulation and article, shown on the standard, filterable, written to
the approval log and its exports); a collapsible "My tasks" panel above the tools; Templates in the main tabs, Tasks
under More; split view with 1, 2 or 4 tabs in the Mac, Windows and Linux apps (remembered; Mac now uses its own tab bar).*

### Erklärvideo auf der Landingpage
- **Neuer Bereich „Rosetta in 100 Sekunden“** direkt nach „Was ist Rosetta?“ (`#video`), auf der deutschen Seite das
  deutsche Video (1:40), auf der englischen das englische (1:38), beide mit Stimme und eingeblendeten Untertiteln.
- **Datenhoheit auch hier:** Videos liegen selbst gehostet unter `/video/` (Quelle `landing/video/`), kein YouTube,
  keine Drittanbieter, keine Cookies. `preload="none"`: das Video lädt erst beim Klick auf Abspielen, kein Autoplay.
  Content-Security-Policy erlaubt nur `media-src 'self'`.
- **Kapitel zum Springen** (9 Szenen, aktuelles Kapitel hervorgehoben), **gesprochener Text zum Nachlesen**,
  Download als MP4, Abschluss mit „Rosetta herunterladen“. Link „Erklärvideo ansehen“ im Kopfbereich und im Menü.
  Video pausiert, wenn es aus dem Bild gescrollt wird.
- **Ladezeit:** von 20 auf 6,8 MB (DE) bzw. 19 auf 6,3 MB (EN) verkleinert, 1080p, Vorschaubild je ca. 60 KB.
- **Für Suchmaschinen und KI-Assistenten:** `VideoObject` mit Kapiteln und Text in den strukturierten Daten,
  Links in `llms.txt`. Kapitel und Text stehen einmal in `landing/inhalt.py` (`VIDEO`).

*EN: Landing page gets a self-hosted explainer video section (DE/EN, voice and subtitles, loads only on play, no
third parties), with chapters, transcript, MP4 download, VideoObject structured data and llms.txt links.*

### Aktuelle Bildschirmfotos
- **Landingpage und README zeigen die Version 2026.12.04.1:** Startseite, Ablauf-Editor und Freigabe-Protokoll
  (DE und EN) neu aufgenommen, mit Beispieldaten (Mia Beispiel, Beispiel AG). Die Vorschaubilder für soziale Netzwerke
  zeigen nur das Logo und bleiben.

*EN: Screenshots on the landing page and in the README now show version 2026.12.04.1 (sample data).*

### Eigene Domain rosetta.ing
- **Website jetzt unter <https://rosetta.ing>.** canonical, hreflang, OG-Tags, sitemap.xml, robots.txt, llms.txt und
  strukturierte Daten (JSON-LD) nutzen fest `ROSETTA_SITE = "https://rosetta.ing"` aus `netlify.toml`, nicht mehr
  die Adresse, die Netlify beim Bauen gerade meldet.
- **Weiterleitung:** rosetta-aigambit.netlify.app und www.rosetta.ing leiten dauerhaft (301) auf rosetta.ing um,
  der Pfad bleibt erhalten (z. B. `/en/`).
- README, Handbuch und Konzept verweisen auf die neue Adresse. Linux-Paket mit `Homepage`, Windows-Setup mit
  Link „Weitere Informationen“ (`URLInfoAbout`) in „Apps & Features“.

*EN: Website moved to the own domain https://rosetta.ing (canonical, hreflang, OG, sitemap, robots, llms.txt, JSON-LD);
old Netlify address and www redirect with 301; docs and package metadata updated.*

## [2026.12.04.1] – Release veröffentlicht am 04.12.2026

Enthält Pull Request #2 (Produktionsreife: Nachweis und Regeln) und #3 (Datenhoheit und Klarheit).
Noch ungetestet: die Windows-App auf echter Hardware (Test am 04.12.2026).

### Datenhoheit und Klarheit
- **Datenordner nicht mehr ungefragt in der Cloud.** Neue Installationen auf Mac und Windows legen die Daten unter
  `~/Rosetta/daten` bzw. `%USERPROFILE%\Rosetta\daten` ab, nicht mehr unter „Dokumente“, den OneDrive und iCloud
  oft automatisch abgleichen. Bestehende Ordner bleiben, wo sie sind.
- **Hinweis und Umzug mit einem Klick.** Liegt der Datenordner in OneDrive, iCloud, Dropbox, Nextcloud o. Ä., zeigen
  Startseite und Kopfzeile das an. „In lokalen Ordner umziehen“ kopiert alles, prüft jede Datei und schaltet erst
  dann um. Der alte Ordner wird nur nach eigener Rückfrage gelöscht. Wer den Abgleich bewusst will, wählt
  „So lassen“; die Wahl wird gespeichert. Jede Entscheidung steht im Freigabe-Protokoll.
- **Vertrauensseite beim ersten Start.** Vor den Einrichtungsfragen stehen drei Zusagen: Daten bleiben auf diesem
  Rechner, Rosetta sendet nichts ohne dein OK, jede Freigabe wird nachvollziehbar festgehalten. Dazu der Pfad des
  Datenordners und „Was genau passiert mit meinen Daten?“. Die Seitenleiste ist beim ersten Start ausgeblendet.
- **Kopfzeile sagt, wo die Daten liegen** („Lokal auf diesem Rechner · sendet nichts ohne dein OK“) statt Zahlen.
- **Klarere Begriffe.** Besprechungsprotokolle heißen jetzt „Notizen“ bzw. „Besprechungsnotiz“; „Protokoll“ meint
  nur noch das Freigabe-Protokoll, das jetzt direkt auf der Startseite erreichbar ist. KI-Frage und Standards-Text
  ohne Fachbegriffe (kein „MCP“, keine Zusage, die nur mit KI gilt).
- **Prüfungen:** 8 neue Fälle (`tests/datenhoheit.test.js`, jetzt 39) und `tests/datenordner_test.py` für die
  Umzugs-Hilfen der Linux-App.
- Datenformat nur erweitert (`datenordner_abgleich_bestaetigt` in `cockpit.json`); ältere Versionen ignorieren es.
- *EN: Data folder no longer in “Documents” on new installs; synced folders are flagged with a one-click, verified
  move; trust page on first start; header shows where data lives; meeting “records” renamed to notes.*

### Produktionsreife: Nachweis und Regeln
- **Freigabe-Protokoll, persönliche Signatur.** Jede Person bekommt beim ersten Start einen eigenen Schlüssel
  (ECDSA P-256). Jeder neue Eintrag ist damit signiert; das Protokoll zeigt je Eintrag den Schlüssel-Code.
  Wer nur die Datei ändern kann, kann die Kette neu berechnen, aber keine gültige Signatur erzeugen.
- **Bestätigte Personen im Team.** Wer das Team gestaltet, bestätigt je Mitglied einmal den Schlüssel-Code.
  Die Übersicht zeigt je Protokoll: bestätigt, offen, Schlüssel gewechselt oder nicht signiert.
- **Wasserstand und Gegenzeichnung.** Rosetta merkt sich den letzten Eintrag außerhalb des Protokolls und meldet,
  wenn Einträge am Ende fehlen oder das Protokoll gelöscht wurde. Im Team zeichnen Gestaltende und Mitglieder
  gegenseitig den Stand gegen (höchstens einmal in 20 Stunden), ohne Server.
- **Sammlung im Team-Ordner ohne Dauerlücken.** War der Ordner nicht erreichbar, werden fehlende Zeilen nachgereicht.
- **Prüfbare Regeln.** Eine Regel kann eine Prüfung tragen: Feld ausgefüllt, Format, erlaubter Wert, Zahlenbereich,
  verbotene oder geforderte Wörter. Rosetta prüft selbst, sperrt den Start oder den ausgehenden Schritt und
  schreibt „Regelstand“ und Zahl der geprüften Regeln ins Protokoll. Regeln ohne Prüfung hakt weiter eine Person ab.
- **Pflicht-Regeln greifen immer.** Regeln aus Standards und Tools kommen in jeden Lauf, auch wenn der Ablauf
  keinen eigenen Checklisten-Schritt hat. Läufe ohne Klick starten nicht, wenn eine Pflicht-Regel eine Person
  braucht oder verletzt ist.
- **Regeländerungen im Protokoll.** Anlegen, Ändern und Löschen von Standards und Tool-Regeln wird protokolliert.
- **Ehrlicher Text für Datenschutzbeauftragte:** beschreibt, was die Sicherung leistet und was nicht.
- **Erste automatische Prüfungen:** `tests/bauen-und-pruefen.sh` (31 Prüfungen, Playwright).
- Datenformat nur erweitert: ältere Versionen lesen Protokoll, Standards und Tools weiter. Schalter zum Abschalten:
  `AUDIT_SWITCH`, `RULE_SWITCH`. Bekannte Grenze: Der Schlüssel liegt als Datei im Datenordner
  (Betriebssystem-Schlüsselbund folgt mit den Apps).

*EN: Approval log entries are signed with a personal key and members are confirmed by the team designer; a high-water
mark and mutual countersigning reveal truncated or deleted logs. Rules can carry a check that Rosetta runs itself;
mandatory rules from standards and tools now apply to every run and rule changes are logged. First automated tests.*

### Dokumentation
- Neu: `CHANGELOG.md` (diese Datei) und [`docs/ENTWICKLUNGSPROZESS.md`](docs/ENTWICKLUNGSPROZESS.md):
  jede Änderung nach PDCA (Planen, Umsetzen, Prüfen, Handeln) mit PACE-Plan (Primär, Alternative, Notfallplan, Not-Aus).
- Neu: Vorlage für Pull Requests mit PDCA- und PACE-Abfrage (`.github/pull_request_template.md`).
- Aktualisiert auf den Stand nach dem Release 2026.12.01.9: Konzept, Handbuch, KI-Anbindung, MCP-Konzept,
  Datenschutz und Sicherheit, README (Windows-App mit Tabs und KI, Freigabe-Protokoll, Team-Ordner).

*EN: Added changelog, development process (PDCA with PACE plan) and PR template; docs brought up to date after release 2026.12.01.9.*

## Landingpage, 03.12.2026 (Pull Request #1)

Live auf <https://rosetta.ing> (bis 04.12.2026 unter rosetta-aigambit.netlify.app), gebaut von Netlify aus `main` (`python3 landing/bauen.py`).

- **Direkter Download:** Die Knöpfe starten die Datei für das erkannte System (Windows `.exe`, Mac `.dmg`, Linux `.deb`)
  aus dem GitHub-Release. Behoben: Ein Fehler der GitHub-API beim Bauen hat alle Download-Links durch „Download folgt in Kürze“
  ersetzt. Links werden jetzt nur noch ausgeblendet, wenn GitHub sicher antwortet, dass die Datei fehlt.
- **Neue Bereiche:** Was ist Rosetta, Nutzen mit Status (Verfügbar / In Arbeit), echte Bildschirmfotos, Open Source,
  öffentliche Roadmap ohne Termine (Schon da, Jetzt, Als Nächstes, Später), FAQ.
- **Live-Demo** des mitgelieferten Ablaufs „Datei nach Standard ablegen“ mit echter SHA-256-Kette,
  Team-Geschichte mit fixiertem Bild, Tool-Laufband, Zähler, Scroll-Fortschritt; reduzierte Bewegung wird respektiert.
- **Auffindbarkeit:** FAQPage und JSON-LD (Organization, WebSite, SoftwareApplication, SoftwareSourceCode), canonical,
  hreflang, `llms.txt`, `robots.txt`, Sitemap. Kein automatischer Sprachsprung mehr, nur ein Hinweis.
- Alle Texte zweisprachig in `landing/seite.html` (`⟦Deutsch¦English⟧`), FAQ und Fakten in `landing/inhalt.py`.

*EN: Landing page live on Netlify: direct downloads from the GitHub release (fixed the "download coming soon" fallback), new sections, public roadmap, live demo, FAQ and structured data.*

## [2026.12.01.9] – Release veröffentlicht am 03.12.2026

GitHub-Release `v2026.12.01.9` mit `Rosetta-Setup.exe`, `Rosetta.dmg`, `rosetta_2026.12.01.9_all.deb` und `SHA256SUMS.txt`.
Release Notes: [`docs/releases/2026.12.01.9.md`](docs/releases/2026.12.01.9.md).

- Neues Logo (Stein mit drei Schriftbändern) in App, Installern und Landingpage; alle Icons aus einer Quelle (`icons/erzeugen.py`).
- README nach GitHub-Standard (Deutsch und Englisch, FAQ); Detail-Doku in [`docs/HANDBUCH.md`](docs/HANDBUCH.md).
- Landingpage für Netlify vorbereitet: `netlify.toml`, Downloads über GitHub Releases, Sicherheits-Header,
  Impressum und Datenschutz von ai-gambit.com.
- Pakete enthalten die Apache-2.0-Lizenz.
- Bekannt: Installer noch nicht signiert; Windows-App noch nicht auf echter Windows-Hardware getestet.

*EN: New logo, GitHub-standard README and handbook, landing page ready for Netlify, licence in packages. Known: unsigned installers, Windows app not yet tested on real hardware.*

## [2026.12.01.8] – 01.12.2026

- Erste Veröffentlichung der Quellen auf GitHub (`aigambitkg/Rosetta`, Apache 2.0): App, Apps für Windows, Linux und macOS,
  Landingpage, Dokumentation.

*EN: First public source release on GitHub under Apache 2.0.*

## [2026.12.01.7] – 01.12.2026

- **Deutsch und Englisch** in der ganzen App und auf der Landingpage, beim ersten Start und in den Einstellungen wählbar.
- **Freigabe-Protokoll:** wer hat wann was freigegeben, eine Datei je Jahr (`freigaben/<Jahr>.jsonl`), SHA-256-verkettet,
  Export als PDF und CSV, Aufbewahrung 1, 3, 6 (Standard) oder 10 Jahre, fertige Beschreibung für Datenschutzbeauftragte.
  Im Team optional zusätzlich im Team-Ordner gesammelt (`einstellungen/team-vorgaben.json`).
- **Übersicht für die Leitung:** Kennzahlen zur Einhaltung der Standards, bewusst ohne Zahlen je Person.

*EN: Full English UI, tamper-evident approval log with export and retention, management overview without per-person figures.*

## [2026.12.01.5 – .6] – 01.12.2026

- **Start-Seite** mit „Was möchtest du tun?“, Einrichtung mit fünf Fragen und **Startpakete** je Bereich
  (Vertrieb, Marketing, Personal, Buchhaltung, Projekte, Service, Leitung, „KI sicher nutzen“).
- **Team-Standard** über einen geteilten Firmenordner (OneDrive, SharePoint, Google Drive, Netzlaufwerk): Rollen
  „Gestalten“ und „Nutzen“, Beitritt per Code, jede Version signiert (ECDSA P-256), Erste-Woche-Pfad für Neue.
- **Eigene Windows-App** (WebView2, .NET Framework 4.8) mit Tabs, Anhängen, KI und Chat; Setup per NSIS ohne Administratorrechte.
- **Installer:** `.exe` (Windows), `.deb` (Linux), `.dmg` (macOS); Signieren per Umgebungsvariablen vorbereitet.

*EN: Start page, onboarding and starter packs, signed team standard via shared folder, native Windows app, installers for all three systems.*

## [2026.12.01.4] – 01.12.2026

- Pseudonymisierung je Kategorie und je eigener Vorlagen-Variable, gleiche Regeln in Oberfläche und MCP-Server.
- Chat legt auf Auftrag Tools an (`tool_erstellen`); Inhalt rückt bei offenem Chat neben den Chat.

*EN: Pseudonymization per category and template variable; chat can create tools; layout with open chat.*

## [2026.12.01.3] – 01.12.2026

- Tab **Standards** (Prozess, Tool, Szenario) mit Pflicht-Regeln zum Abhaken bei jeder Freigabe.
- Chat erstellt Vorlagen, Abläufe, Standards und Protokolle nach Freigabe.
- **Pseudonymisierung** vor jedem Cloud-Versand (Chat, KI-Schritt, MCP), Standard an, je Chat und Ablauf abschaltbar.
- MCP-Server mit 25 Werkzeugen (u. a. `standards_lesen`, `standard_vorschlagen`); Anleitung für Claude Desktop mit Abo.

*EN: Standards tab, chat creates content after approval, pseudonymization before every cloud request, 25 MCP tools.*

## [2026.12.01.1 – .2] – 01.12.2026

- **Rosetta-Chat:** Aufgabe in Worten, die KI nutzt Abläufe, Vorlagen, Aufgaben und Notizen und bedient Websites in Tabs.
  Modell je Chat (lokal oder Anthropic mit eigener Freigabe). Absenden, Speichern, Löschen, Bezahlen nur nach Klick der Person.

*EN: Rosetta chat with local or Anthropic model; actions with external effect only after the person clicks.*

## [2026.11.30.5 – .8] – 30.11.2026

- **Stufe A (.5):** MCP liest Aufgaben, Protokolle und Anhänge nur mit Freigabe (Standard aus); KI schlägt vor, Mensch übernimmt.
- **Stufe B (.6):** Abläufe mit nur lokalen Schritten dürfen „ohne Klick“ laufen; nur ein Mensch setzt das; Laufprotokoll.
- **Stufe D (.7):** Schritt „KI fragen“ (lokal über Ollama oder Anthropic nur mit Freigabe je Ablauf), Schlüssel im System-Schlüsselbund.
- **Stufe C (.8):** „Aus Foto oder PDF ausfüllen“; erkannte Werte füllen nur leere Felder und sind markiert.

*EN: AI stages A–D: approved MCP access, headless local runs, AI step (local or Anthropic per workflow), fill from photo or PDF.*

## [2026.11.30.1 – .4] – 30.11.2026

- Aus „Cockpit“ wird **Rosetta**: Tools mit Zweck, Zuständigkeit und Regeln, **Abläufe** als deterministische Ketten,
  Wegweiser „Was möchtest du tun?“, MCP-Server für Entwürfe.
- Design in den AI-Gambit-Farben, Tools als Tabs (Mac, Linux), Anhänge, Verknüpfungen zwischen Abläufen, Aufgaben und Protokollen.

*EN: Cockpit becomes Rosetta: tools with rules, deterministic workflows, guide, MCP server, tabs and attachments.*
