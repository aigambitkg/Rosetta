# Rosetta – Konzept

**Stand:** 01.01.2027 · aktuelle Version 2027V0.35, technisch 2027.01.01.1 (Vorversion 2026V0.34) · Grundlage: Cockpit (Version 2026-11-04.1)

Was sich je Version geändert hat: [`CHANGELOG.md`](../CHANGELOG.md). Wie Änderungen ab jetzt geplant und geprüft werden:
[`ENTWICKLUNGSPROZESS.md`](ENTWICKLUNGSPROZESS.md) (PDCA mit PACE-Plan).

## Hauptziel

> Jede Person im Unternehmen erledigt wiederkehrende Arbeit, die über mehrere Tools geht,
> als **einen geführten Ablauf mit wenigen Klicks**, der den **Unternehmensstandard automatisch
> einhält**. Eine KI kann solche Abläufe über MCP **vorschlagen und vorbereiten**, aber nie
> ungefragt ausführen.

Daraus folgen drei Prüffragen für jede Funktion:

1. **Versteht es eine Person ohne IT-Wissen in 30 Sekunden?** (sonst weglassen oder verstecken)
2. **Ist das Ergebnis deterministisch?** Gleiche Eingaben ergeben immer dieselben Schritte und Texte. Keine KI zur Laufzeit.
3. **Bleibt alles lokal?** Rosetta sendet nichts von selbst. Nur was die Person anklickt, öffnet sich im Browser oder Mailprogramm. Ein KI-Schritt geht nur auf Klick raus, in die Cloud nur mit Freigabe je Ablauf.

## Bausteine

| Baustein | Wofür | Datei |
|---|---|---|
| **Tool** | Wo arbeiten wir? Adresse, Unterseiten, **Zweck**, **Zuständig**, **Stichworte**, **Regeln** | `daten/tools/<id>.json` |
| **Regel** | Was gilt in diesem Tool? Pflicht-Regeln werden in Abläufen zum Abhaken | im Tool unter `regeln` |
| **Vorlage / Prompt** | Standardtexte mit Feldern `{{Feld}}` (unverändert aus Cockpit) | `daten/vorlagen`, `daten/prompts` |
| **Ablauf** | Eine Kette von Schritten über mehrere Tools | `daten/ablaeufe/<Titel>.json` |
| **Auftrag** | Von der KI vorbereiteter Start eines Ablaufs, wartet auf Klick der Person | `daten/auftraege/<id>.json` |
| **Wegweiser** | „Was möchtest du tun?“ → passendes Tool, seine Regeln und passende Abläufe | aus Tools und Abläufen berechnet |

### Tool (erweitert, abwärtskompatibel)

```json
{
  "id": "hubspot", "name": "HubSpot", "farbe": "#FF7A59", "adresse": "https://app.hubspot.com/",
  "zweck": "Kundenkontakte, Leads, Deals und Angebote",
  "zustaendig": "Vertrieb · Ansprechperson: Lena",
  "stichworte": ["kunde", "lead", "deal", "angebot", "crm"],
  "regeln": [
    { "id": "r1", "text": "Jeder Deal hat Phase, Betrag und Abschlussdatum.", "pflicht": true },
    { "id": "r2", "text": "Firmennamen ohne Rechtsform-Zusatz anlegen.", "pflicht": false }
  ]
}
```

### Ablauf

```json
{
  "id": "abl-lead",
  "titel": "Neuen Lead übernehmen",
  "beschreibung": "Vom ersten Kontakt bis zur Wiedervorlage, immer gleich.",
  "status": "aktiv",            // "entwurf" = von KI vorgeschlagen, muss freigegeben werden
  "herkunft": "hand",           // "hand" | "ki" | "beispiel"
  "felder": [
    { "name": "Firma", "pflicht": true },
    { "name": "E-Mail", "muster": "email", "pflicht": true },
    { "name": "Quelle", "auswahl": ["Messe", "Website", "Empfehlung"] }
  ],
  "schritte": [
    { "art": "text",      "titel": "Notiz vorbereiten", "text": "Lead {{Firma}} über {{Quelle}}", "ergebnis": "Notiz" },
    { "art": "kopieren",  "titel": "Notiz kopieren", "text": "{{Notiz}}" },
    { "art": "oeffnen",   "titel": "Kontakt anlegen", "tool": "hubspot", "seite": "Kontakte" },
    { "art": "pruefen",   "titel": "Standard prüfen", "punkte": ["Kontakt angelegt"], "toolregeln": "hubspot" },
    { "art": "mail",      "titel": "Begrüßung senden", "an": "{{E-Mail}}", "betreff": "…", "text": "…" },
    { "art": "aufgabe",   "titel": "Wiedervorlage", "text": "{{Firma}} nachfassen", "woche": "naechste" },
    { "art": "protokoll", "titel": "Ablage", "text": "{{Notiz}}" }
  ]
}
```

**Schrittarten** (bewusst wenige, alle deterministisch und lokal):

| Art | Was passiert | automatisch? |
|---|---|---|
| `text` | Text mit Feldern zusammensetzen, Ergebnis unter neuem Namen weiterverwenden | ja |
| `vorlage` | Bestehende Vorlage oder Prompt ausfüllen, Ergebnis weiterverwenden | ja |
| `kopieren` | Text in die Zwischenablage | Klick |
| `oeffnen` | Tool, Unterseite oder Adresse öffnen (Felder in der Adresse werden URL-sicher eingesetzt) | Klick |
| `mail` | Mailprogramm mit Empfänger, Betreff und Text öffnen | Klick |
| `datei` | Text als Datei mit Standard-Dateinamen speichern | Klick |
| `pruefen` | Checkliste; Pflicht-Regeln eines Tools kommen automatisch dazu. Weiter erst, wenn alles abgehakt ist | Haken |
| `aufgabe` | Aufgabe in dieser oder nächster Kalenderwoche anlegen | ja |
| `protokoll` | Notiz oder Protokoll ablegen | ja |

**Felder:** Alle `{{…}}` der Schritte werden **einmal am Anfang** abgefragt (ein Formular, nicht pro Schritt).
Dieselbe Feldsyntax wie in Vorlagen: `{{Name}}`, `{{Ort|Online,Vor Ort}}`, `{{Anrede=Hallo}}`, `{{Datum:JJJJ-MM-TT}}`.
Was ein früherer Schritt unter `ergebnis` ablegt, ist danach selbst ein Feld (z. B. `{{Notiz}}`).
Zusätzlich kann ein Feld Standards erzwingen: `pflicht`, `muster` (`email`, `zahl`, `datum`, `telefon`, `plz` oder ein eigener regulärer Ausdruck) und `auswahl`.

### Ausführungsmodell

1. **Auflösen** (rein rechnerisch, ohne Nebenwirkung): Ablauf + Feldwerte + Datum → Liste fertiger Aktionen
   (Texte, Adressen, Aufgaben). Das ist der *Probelauf*; er ist in der Oberfläche und über MCP identisch.
2. **Durchführen**: Rosetta zeigt die Aktionen als Checkliste. Automatische Schritte laufen sofort,
   Klick-Schritte haben einen großen Knopf („HubSpot öffnen“), Prüf-Schritte verlangen Haken.
   „Weiter“ führt immer genau den nächsten offenen Schritt aus.
3. **Nachweis**: Optional am Ende „Als Protokoll ablegen“: welcher Ablauf, wann, welche Prüfpunkte bestätigt.

Kein Schritt sendet selbst Daten. Damit gilt das bisherige Datenschutzversprechen unverändert.
Echte API-Schritte (Slack posten, HubSpot-Deal anlegen) sind als **abschaltbares Zusatzmodul** vorgesehen
und brauchen vorher ein eigenes Datenschutzkonzept (siehe Ausblick).

## MCP: die KI baut, der Mensch gibt frei

Ein eigenes kleines Programm `mcp/rosetta_mcp.py` (nur Python-Standardbibliothek, nur stdio, kein Port)
liest den Datenordner. Es erweitert das bestehende MCP-Konzept (Phase 1 lesen, Phase 2 Entwürfe).

| Werkzeug | Wirkung |
|---|---|
| `rosetta_anleitung` | Erklärt Bausteine, Schrittarten und Feldsyntax (damit die KI korrekte Abläufe baut) |
| `wegweiser` | „Ich will …“ → passende Tools mit Zweck und Regeln, passende Abläufe |
| `tools_auflisten` | Tools mit Zweck, Zuständig, Regeln, Unterseiten (keine Notizen) |
| `vorlagen_auflisten` / `vorlage_lesen` | Vorlagen und Prompts mit ihren Feldern |
| `ablaeufe_auflisten` / `ablauf_lesen` | Bestehende Abläufe |
| `ablauf_pruefen` | Prüft einen Ablauf-Entwurf, ohne zu speichern, und nennt Fehler in Klartext |
| `ablauf_entwurf_anlegen` | Speichert einen **Entwurf** (Status `entwurf`, Herkunft `ki`). Bestehende Abläufe werden nie überschrieben |
| `ablauf_probelauf` | Löst einen Ablauf mit Beispielwerten auf und zeigt das Ergebnis, ohne etwas auszuführen, inklusive des Schritts „Pflicht-Regeln bestätigen“ |
| `ablauf_vorbereiten` | Legt einen **Auftrag** an: Rosetta zeigt „Ein Ablauf ist vorbereitet“, die Person startet ihn selbst |

Sicherheitsregeln (zusätzlich zu `MCP-Konzept.md`):
- Entwürfe der KI sind in Rosetta sichtbar markiert und laufen erst nach **Freigabe** durch eine Person.
- Aufträge nur für freigegebene Abläufe. Die Werte erscheinen vor dem Start im Formular und sind änderbar.
- Nie lesbar: Meine Angaben, Nutzung, Tabellen, Aufgaben, Protokolle, Abwesenheiten, Archiv, Export.
- Jede Antwort höchstens 50 KB; jeder Aufruf wird ohne Inhalte in `einstellungen/mcp-protokoll.jsonl` notiert.
- Inhalte aus Dateien werden als Daten gekennzeichnet (Schutz vor Prompt-Injection).

## Oberfläche (Laien-Fluss)

- Neuer erster Tab **„Abläufe“**. Oben ein Feld **„Was möchtest du tun?“** (Wegweiser):
  Tippen zeigt passende Abläufe und darunter „Dafür nutzen wir …“ mit Tool, Zweck und Regeln.
- Jede Ablauf-Karte: Titel, Tools als Farbpunkte, Anzahl Schritte, großer Knopf **Starten**.
- **Ablauf bauen**: Titel, Beschreibung, dann Schritte als Karten; „Schritt hinzufügen“ zeigt die
  neun Schrittarten als Kacheln mit Alltagssprache („Tool öffnen“, „Checkliste“ …).
  Felder werden aus dem Text erkannt und als Chips zum Einfügen angeboten. „Probelauf“ zeigt sofort das Ergebnis.
- **Tool bearbeiten** bekommt „Wofür nutzen wir es?“, „Zuständig“, „Stichworte“ und „Regeln“ (Zeilen mit Haken „Pflicht“).
  Die Tool-Karte zeigt Zweck, Zuständig, Regeln und die Abläufe, die das Tool nutzen.
- Beispiel-Abläufe sind beim ersten Start enthalten und lassen sich löschen.

## Kompatibilität

- Datenordner bleibt austauschbar mit Cockpit; neue Ordner `ablaeufe/` und `auftraege/`.
  Ein altes Cockpit ignoriert die neuen Tool-Felder (es schreibt sie beim Speichern aber nicht mit),
  deshalb Rosetta und Cockpit nicht gleichzeitig auf denselben Ordner loslassen.
- Interne Schlüssel (`cockpit.v1`, `einstellungen/cockpit.json`) bleiben, damit vorhandene Daten ohne Umzug weiterlaufen.

## Phase 2 (umgesetzt): Arbeiten, ohne Rosetta zu verlassen

- **Design** in den Farben von AI Gambit (Nachtblau, Grün, Gold, Sand), große Knöpfe, ein zentrales Feld
  „Was möchtest du tun?“ (Taste `/`), Starten immer als goldener Knopf.
- **Tools als Tabs:** Auf Mac (echte macOS-Tabs) und Linux öffnen Tools und Websites als Tab in Rosetta.
  Eine Website bekommt genau einen Tab, Anmeldungen bleiben erhalten. Rosetta selbst bleibt ohne Netz;
  die Tabs sind getrennte Ansichten ohne Zugriff auf Rosetta-Daten. Seit 2026.12.01.5 kann das auch die Windows-App;
  nur die Browser-Version ohne App öffnet je Tool ein festes Browserfenster. Einstellbar unter „Tools und Websites öffnen“.
- **Verknüpfungen:** Aufgaben und Protokolle merken sich ihren Ablauf (Knopf „▶ Ablauf“). Der Schritt
  „Protokoll“ kann eine Protokoll-Vorlage nutzen; deren Felder werden beim Start abgefragt.
  Vorlagen zeigen, in welchen Abläufen sie stecken.
- **Anhänge:** PDFs und beliebige Dateien an Tools, Abläufen, Vorlagen, Prompts und Protokollen
  (Ordner `daten/anhaenge/`, Liste `einstellungen/anhaenge.json`, bis 50 MB je Datei). Beim Start eines
  Ablaufs erscheinen die Unterlagen des Ablaufs, seiner Tools und Vorlagen. Ausführbare Dateien werden
  nie direkt geöffnet, nur im Ordner gezeigt. Die MCP-Schnittstelle sieht die Dateinamen und den Text nur von Anhängen mit Freigabe **KI**.

## Horizont: KI arbeitet vollständig mit Rosetta (Stufen A bis E umgesetzt)

Hauptziel bleibt: Standards so einfach wie möglich befolgen. Die KI ist ein **optionaler Mitarbeiter**,
der dieselben Bausteine nutzt wie ein Mensch, nie mehr Rechte hat und jede Wirkung nach außen freigeben lässt.

**Stufe A – MCP für alles (lokal, ohne neue Netzwege)** ✓ umgesetzt in 2026-11-30.5
- Lesen und Entwürfe für alle Bausteine: Tools, Abläufe, Vorlagen, Prompts, Aufgaben, Protokolle, Anhänge.
- Aufgaben und Protokolle nur mit eigener Freigabe je Bereich („KI darf Aufgaben lesen“), Standard aus.
- Anhänge: Text aus PDF/Word lokal auslesen und als Daten übergeben, nur für freigegebene Dateien.

**Stufe B – Ausführen ohne Oberfläche (headless)** ✓ umgesetzt in 2026-11-30.6
- Ein freigegebener Ablauf darf auf Wunsch ohne Klick laufen, wenn er nur lokale Schritte hat
  (Datei, Aufgabe, Protokoll, Vorlage). Schritte mit Wirkung nach außen (Mail, Senden) brauchen immer eine Person.
- Jeder Lauf landet im Protokoll mit Ergebnis, abbrechbar und wiederholbar.

**Stufe C – Multimodal** ✓ umgesetzt in 2026-11-30.8 (Fotos und PDFs; Sprache über die Diktierfunktion des Systems)
- Beim Start eines Ablaufs: *Aus Foto oder PDF ausfüllen*. Die Person wählt die Datei, das Modell schlägt die Feldwerte vor,
  z. B. „Rechnung fotografieren → Ablauf ‚Beleg ablegen‘ mit erkannten Feldern vorausfüllen“.
- Im Schritt „KI fragen“ kann ein Foto oder PDF mitgeschickt werden (Option *Foto oder PDF mitschicken*).
- Ergebnis ist immer ein Entwurf im Formular, den die Person bestätigt: vorausgefüllte Felder sind markiert
  („aus der Datei, bitte prüfen“), schon Getipptes wird nie überschrieben.
- Sprache: Die Diktierfunktion von macOS und Linux funktioniert in jedem Feld; ein eigenes Audio-Modul ist nicht nötig.

**Schutz je Kategorie, Tools per Chat, Layout mit Chat** ✓ umgesetzt in 2026-12-01.4
- Pseudonymisierung je Kategorie und je eigener Vorlagen-Variable einstellbar, gleiche Regeln in Seite und MCP.
- Chat legt auf Auftrag Tools an (`tool_erstellen`), danach Vorlagen für dieses Tool; alles nur mit Freigabe.
- Bei offenem Chat rückt der Inhalt neben den Chat und bricht sauber um.

**Standards, Erstellen, Pseudonymisierung, Abo** ✓ umgesetzt in 2026-12-01.3
- Tab *Standards* (Prozess, Tool, Szenario) mit Pflicht-Regeln; verbindlich im Chat, zum Abhaken bei jeder Freigabe.
- Chat erstellt Vorlagen, Abläufe, Standards, Protokolle nach Freigabe; Aufgaben der Woche unter dem Chat.
- Pseudonymisierung vor jedem Cloud-Versand (Chat, KI-Schritt, MCP), je Chat und Ablauf abschaltbar.
- Claude-Abo über Claude Desktop + Rosetta-MCP (`CLAUDE-DESKTOP-ABO.md`); Erklärung „Was ist eine Sicherung?“.

**Rosetta-Chat** ✓ umgesetzt in 2026-12-01.2
- Aufgabe in Worten, die KI erledigt sie mit Abläufen, Vorlagen, Aufgaben, Notizen und bedient Websites in den Tabs.
- Modell je Chat wählbar (lokal oder Anthropic mit eigener Freigabe). In Tabs lesen, klicken, tippen; Absenden, Speichern,
  Löschen, Bezahlen nur nach Klick der Person (Kevs Entscheidung vom 2026-12-01).

**Stufe D – Modell anschließen: Abo oder API** ✓ umgesetzt in 2026-11-30.7 (Anthropic und lokale Modelle; weitere Anbieter folgen bei Bedarf)
- *Abo (Subscription):* Rosetta bleibt MCP-Server; Claude Desktop, ChatGPT oder andere MCP-Clients
  nutzen ihr vorhandenes Abo. Rosetta selbst braucht dafür kein Netz.
- *API (opt-in Modul):* eigener Schlüssel je Anbieter (Anthropic, OpenAI, Mistral, lokale Modelle über
  Ollama), gespeichert im System-Schlüsselbund, nie im Datenordner. Je Ablauf einstellbar, welches Modell
  welche Daten sehen darf. Lokale Modelle als datenschutzfreundliche Voreinstellung.
- Datenschutz: Verzeichnis je Anbieter (AVV), Anzeige vor jedem Senden „geht an: Anbieter X“,
  Protokoll ohne Inhalte, Not-Aus „KI aus“ in den Einstellungen.
- Entscheidung (Kev, 2026-11-30): Rosetta darf selbst an Cloud-Anbieter senden, aber nur nach Freigabe
  **je Ablauf**. Ohne Freigabe bleibt alles lokal.

**Stufe E – Windows mit echten Tabs** ✓ gebaut in 2026.12.01.5, ✓ auf echter Hardware mit Windows 10 getestet (Kev, 05.12.2026)
- Eigene Windows-App mit WebView2 (wie Mac/Linux): Tabs, Anhänge, KI und Chat, gleicher Datenordner, Setup ohne Administratorrechte.
- Schlüssel für Anthropic in der Windows-Anmeldeinformationsverwaltung. Test auf echter Hardware bestanden (05.12.2026).

Reihenfolge: A → E → B → D (Abo zuerst, API danach) → C. Jede Stufe ist einzeln nutzbar und abschaltbar.

## Stand nach dem ersten Release (03.12.2026)

- **Veröffentlicht:** GitHub-Release `v2026.12.01.9` (Windows `.exe`, macOS `.dmg`, Linux `.deb`, Prüfsummen),
  Landingpage live auf https://rosetta.ing mit direktem Download, öffentlicher Roadmap und FAQ.
- **Fertig seit dem Konzept:** Onboarding mit Startpaketen, Team-Standard über den geteilten Firmenordner (signiert),
  Freigabe-Protokoll mit Export und Aufbewahrung, Übersicht für die Leitung, Deutsch und Englisch, eigene Windows-App.
- **Offen (Reihenfolge laut Roadmap):** signierte Installer und Updates nach Zustimmung (Kosten vorher Kev vorlegen),
  Pilot mit ersten Teams inklusive Test auf echter Windows-Hardware, SSO und MDM-Verteilung, eigene Domain.
- **Arbeitsweise:** jede weitere Änderung nach [`ENTWICKLUNGSPROZESS.md`](ENTWICKLUNGSPROZESS.md).

## Stand nach Release 2026.12.04.1 (04.12.2026)

- **Veröffentlicht:** GitHub-Release `v2026.12.04.1` mit signierten Protokoll-Einträgen, prüfbaren Regeln,
  Datenordner außerhalb der Cloud, Vertrauensseite beim ersten Start und klaren Begriffen (Pull Requests #2 und #3).
- **Offen:** Test auf echter Windows-Hardware (Kev, 04.12.2026), signierte Installer, Schlüssel im Schlüsselbund
  des Betriebssystems, weitere KI-Anbieter, ISO-42001-Baustein (Entscheidungen bei Kev).

## Wünsche nach dem Windows-Test (05.12.2026)

- Windows 10 auf echter Hardware getestet (Kev): funktioniert. Auf der Landingpage am 07.12.2026 abgehakt
  (Roadmap „Jetzt“ ohne Windows-Test, Nutzen-Kachel „Eigene App für Windows, Mac und Linux“ als verfügbar).
- Umgesetzt (veröffentlicht in 2026.12.05.1): Compliance-Verweise an Standards (Regelwerk und Artikel, auch im
  Freigabe-Protokoll), Feld „Meine Aufgaben“ über den Tools, „Vorlagen“ im Hauptfeld und „Aufgaben“ unter „Mehr“,
  Ansicht mit 1, 2 oder 4 Tabs in allen drei Apps.
- Naheliegender nächster Schritt, noch nicht geplant: eine Abdeckungsansicht je Regelwerk („welche Artikel sind durch
  welche Standards belegt“) als Baustein für den ISO-42001-Nachweis.

## Release 2026.12.05.1 (veröffentlicht 05.12.2026)

- **Enthält:** die Wünsche nach dem Windows-Test (oben) sowie drei geschlossene Lücken: Probelauf und MCP-Probelauf
  zeigen den Schritt „Pflicht-Regeln bestätigen“; englische Oberfläche ohne deutsche Resttexte; mitgelieferte
  Startinhalte auf Englisch, solange unverändert.
- **Reihenfolge danach (Kev, 05.12.2026):** 1. signierte Installer (Zertifikate beschafft Kev), 2. automatische
  Updates nach Zustimmung, 3. Schlüssel im Schlüsselbund des Betriebssystems. Jeweils eigener Schritt nach
  [`ENTWICKLUNGSPROZESS.md`](ENTWICKLUNGSPROZESS.md).
- **Bewusst offen:** Menüs der App-Fenster (Mac, Windows, Linux) auf Englisch; Probelauf „Angebot 6.000 €“ in der
  Einrichtung (Vorschlag aus der Zielgruppen-Prüfung, Entscheidung bei Kev).

## Automatische Updates (gebaut 05.12.2026, veröffentlicht in 2026.12.06.1)

- **Entscheidung Kev (05.12.2026):** „Anzeigen, Installieren per Klick“: aus, bis die Person einschaltet; dann täglich
  prüfen; Installation erst nach Klick; Eintrag im Freigabe-Protokoll. Signierte Installer bewusst später.
- **Sicherheit ohne Code-Signatur:** eigene Signatur der Update-Datei (ECDSA P-256), nur höhere Versionen, nur GitHub,
  SHA-256 vor dem Start. Befund U1 in [`DATENSCHUTZ-UND-SICHERHEIT.md`](DATENSCHUTZ-UND-SICHERHEIT.md).
- **Update-Schlüssel:** von Kev am 05.12.2026 auf dem Release-Rechner erzeugt und eingebaut. Jedes Release bekommt
  eine signierte `rosetta-update.json` (`pakete/update_signieren.py signieren`). Schlüssel im Schlüsselbund: von Kev
  am 05.12.2026 zurückgestellt.
- **Mögliche Ergänzung, nicht geplant:** Vorgabe „Updates aus“ im Team-Standard für Gestaltende.

## Weitere Ideen (bewusst noch nicht geplant)

1. **API-Modul (opt-in):** Schrittart `senden` für ausgewählte Tools (Slack-Webhook, HubSpot, Notion) mit
   Token im System-Schlüsselbund, Freigabe je Tool, Protokoll je Sendung. Eigenes Datenschutzkonzept nötig.
2. ~~**Team-Standards verteilen**~~ ✓ umgesetzt in 2026.12.01.5 als signierter Team-Standard im geteilten Ordner (Rollen Gestalten und Nutzen).
3. **Auslöser:** Abläufe zu festen Zeiten vorschlagen („Jeden Freitag: Wochenabschluss“), weiterhin mit Start per Klick.
4. **Bedingungen:** einfache Verzweigung „wenn Feld X = Y, Schritt überspringen“.

## Stand Firmenkonto und Verteilung (05.12.2026, veröffentlicht in 2026.12.06.1)

- **SSO als Identitätsnachweis, nicht als Anmeldung:** optional, aus ab Werk, per Richtlinie abschaltbar. Der
  Anmeldedienst der Firma bestätigt den Namen im Freigabe-Protokoll, gebunden an den persönlichen Schlüssel.
  „Lokal, ohne Server und Konto“ bleibt gültig.
- **MDM-Verteilung:** einheitliche Richtlinien und Vorlagen für Windows, Mac und Linux, siehe [`VERTEILUNG.md`](VERTEILUNG.md).
- **Offen:** Probe mit echten Mandanten, signierte Installer.

## Release 2026.12.06.1 (06.12.2026)

- **Enthält:** automatische Updates nach Zustimmung (erstes Release mit signierter `rosetta-update.json`),
  Bestätigung über das Firmenkonto (SSO, abschaltbar) und zentrale Verteilung, DSGVO-Paket und EU-AI-Act-Paket mit
  Abdeckung und KI-Register, zwei Onboarding-Probeläufe, App-Fenster auf Deutsch und Englisch, geteilte Ansicht mit
  ganzen Seiten. Einzelheiten im [Changelog](../CHANGELOG.md).
- **Wirkung der Updates:** Wer 2026.12.05.1 oder älter nutzt, installiert diese Version noch einmal von Hand. Ab hier
  meldet Rosetta neue Versionen selbst, wenn die Person es einschaltet.
- **Weiter offen:** signierte Installer (von Kev zurückgestellt), Schlüssel im Schlüsselbund, Probe mit echten
  Entra-/Google-Mandanten, fachliche Durchsicht der Compliance-Pakete.

## Release 2026V0.34 (technisch 2026.12.20.1, 20.12.2026)

- **Versionsschema:** Ab hier `JJJJVx.y` (Kev, 20.12.2026). Dieses Release behält technisch 2026.12.20.1, damit
  installierte Apps das Update annehmen; das nächste Release bringt den Versionsvergleich für das neue Format.

- **Enthält:** lebende Regeln Teil 1 (Steckbrief je Standard, Regel-Monitor, Frische-Siegel des Team-Standards,
  Kenntnisnahme, Regel-Version im Protokoll), KI- und Tool-Inventar mit Landkarte und KI-Register aus den Steckbriefen,
  Tab-Schutz für die KI im Rosetta-Chat (Variante A: Schalter je Tool, Freigabe je Aktion, Protokoll, Rahmen und
  Stopp), mitwachsende Textfelder. Dazu die Unterlagen seit 2026.12.06.1 (README, Landingpage, Info für
  Datenschutzbeauftragte Fassungen 4 und 5). Einzelheiten im [Changelog](../CHANGELOG.md).
- **Wirkung:** Wer 2026.12.06.1 nutzt und Updates eingeschaltet hat, bekommt diese Version per Klick. Nach dem Update
  ist die KI-Bedienung im Tab für alle Tools aus, bis die Person sie je Tool einschaltet.
- **Als Nächstes:** lebende Regeln Teil 2 (lückenlose automatische Überwachung), Teams und Rollen, danach Tab-Steuerung
  Variante B. Weiter offen: signierte Installer, Schlüssel im Schlüsselbund, Probe mit echten Entra-/Google-Mandanten,
  fachliche Durchsicht der Compliance-Pakete.

## Release 2027V0.35 (technisch 2027.01.01.1, 01.01.2027)

- **Enthält:** die Agenten-Harness Phase 1 bis 3. Phase 1: Vertrauensgrenze in den Apps (feste Aktionsliste, Bestätigung
  im Fenster der App). Phase 2: Eingangsprüfung vor jedem Modell, Stufen „sauber/berührt“, Angriffstests. Phase 3:
  Laufspur der KI (Ansicht „KI-Läufe“), Plan mit Freigabe, Abläufe mit Entscheidung, Bedingung und Fehlerpfad. Dazu
  „Mit Claude verbinden“ (eigenes Claude-Konto per Knopf). Einzelheiten im [Changelog](../CHANGELOG.md).
- **Versionsschema:** Die Apps verstehen jetzt beide Schreibweisen; `JJJJVx.y` gilt als höher als jede Datumsversion.
  Dieses Release trägt als Brücke noch einmal eine Datumsversion, das nächste steht ganz im neuen Schema.
- **Weiter offen:** Harness Phase 4 (eigene Wissensbasis) und 5 (weitere KI-Anbieter), Schlüssel im Schlüsselbund,
  lebende Regeln Teil 2, Teams und Rollen, signierte Installer, fachliche Durchsicht der Compliance-Pakete, Lauf mit
  echten Modellen.
