<!-- Rosetta: Arbeitsplatz mit eingebautem Standard. Workflow-App für Abteilungen, lokal, DSGVO-freundlich, Deutsch und Englisch. -->
<p align="center">
  <img src="docs/bilder/banner.jpg" alt="Rosetta: Dein Arbeitsplatz mit eingebautem Standard. Logo: ein Stein mit drei Schriftbändern." width="100%">
</p>

<p align="center">
  <a href="LICENSE"><img alt="Lizenz: Apache 2.0" src="https://img.shields.io/badge/Lizenz-Apache%202.0-0f7a62?style=flat-square"></a>
  <img alt="Version 2027V0.35" src="https://img.shields.io/badge/Version-2027V0.35-d4af37?style=flat-square">
  <img alt="Windows, macOS, Linux" src="https://img.shields.io/badge/Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-0d2329?style=flat-square">
  <img alt="Deutsch und Englisch" src="https://img.shields.io/badge/Sprache-DE%20%7C%20EN-10343a?style=flat-square">
  <img alt="Lokal, ohne Tracking" src="https://img.shields.io/badge/lokal-ohne%20Tracking-5cc4a8?style=flat-square">
  <img alt="MCP-Server inklusive" src="https://img.shields.io/badge/MCP-Server%20inklusive-0b1a1f?style=flat-square">
</p>

<p align="center">
  <b>Deutsch</b> · <a href="#english">English</a> · <a href="../../releases">Download</a> · <a href="https://rosetta.ing">Website</a> · <a href="docs/HANDBUCH.md">Handbuch</a> · <a href="CHANGELOG.md">Changelog</a> · <a href="#faq">FAQ</a>
</p>

# Rosetta

**Rosetta ist eine kostenlose Open-Source-Desktop-App, die jeder Abteilung zeigt, wie eine Aufgabe im Unternehmen richtig erledigt wird:
welches Tool, welche Regeln, welche Vorlage, Schritt für Schritt.** Wiederkehrende Aufgaben werden zu geführten
**Abläufen** mit eingebauten **Standards**, Pflicht-Regeln lassen sich nicht überspringen, und ein nachvollziehbares
**Freigabe-Protokoll** hält fest, wer wann was freigegeben hat. Rosetta läuft lokal auf Windows, macOS und Linux,
deine Daten bleiben auf deinem Rechner. Oberfläche auf Deutsch und Englisch.

> Kurz gesagt: Rosetta ist kein weiteres Tool, sondern die Ordnung über deinen Tools. Ein digitales Betriebshandbuch
> (SOP), das beim Arbeiten mitläuft, statt in einem Wiki zu verstauben.

<p align="center">
  <img src="docs/bilder/screenshot-start-de.png" alt="Rosetta Startseite: Was möchtest du tun? Darunter die eigenen Abläufe und rechts die Tools des Teams" width="88%">
</p>

## Inhalt

- [Funktionen](#funktionen)
- [Download und Installation](#download-und-installation)
- [In drei Schritten startklar](#in-drei-schritten-startklar)
- [Datenschutz und Compliance](#datenschutz-und-compliance)
- [KI-Anbindung (lokal, Claude, MCP)](#ki-anbindung-lokal-claude-mcp)
- [Roadmap](#roadmap)
- [Selbst bauen](#selbst-bauen)
- [FAQ](#faq)
- [Lizenz](#lizenz)
- [English](#english)

## Funktionen

| | |
|---|---|
| **Wegweiser** | Frage „Was möchtest du tun?“ eintippen, Rosetta findet den passenden Ablauf und das zuständige Tool. |
| **Abläufe ohne Programmieren** | Felder einmal ausfüllen, dann Schritt für Schritt: Text oder Vorlage erzeugen, kopieren, Tool öffnen, E-Mail vorbereiten, Dateinamen bilden, Checkliste, Aufgabe, Protokoll. Gleiche Eingaben ergeben immer dasselbe Ergebnis. |
| **Standards je Tool** | Zweck, Zuständigkeit und Regeln (Pflicht oder Hinweis) für jedes Tool. Pflicht-Regeln erscheinen im Ablauf als Haken, die niemand überspringen kann. |
| **Startpakete** | Fertige Abläufe für Vertrieb, Marketing, Personal, Buchhaltung, Projekte, Service, Leitung und „KI sicher nutzen“. Dazu die Compliance-Pakete „Datenschutz (DSGVO)“ und „KI-Verordnung (EU AI Act)“ mit KI-Register und Abdeckungsansicht (Hilfe zur Umsetzung, keine Rechtsberatung). |
| **Team-Standard** | Eine Person gestaltet, alle anderen übernehmen per Code. Verteilt über einen Ordner, den die Firma schon teilt (OneDrive, SharePoint, Google Drive, Netzlaufwerk), jede Version digital signiert (ECDSA P-256). |
| **Freigabe-Protokoll** | Nachvollziehbar: Einträge sind verkettet (SHA-256), nachträgliche Änderungen fallen auf. Export als PDF und CSV, einstellbare Aufbewahrung, fertige Beschreibung für Datenschutzbeauftragte. |
| **Übersicht für die Leitung** | Kennzahlen zur Einhaltung der Standards, bewusst ohne Zahlen je Person. |
| **Vorlagen, Aufgaben, Notizen** | Textvorlagen mit Feldern, Aufgaben je Kalenderwoche, Besprechungsnotizen, Abwesenheiten mit Vertretung und Übergabe. |
| **Tools als Tabs** | In den Apps für Windows, Mac und Linux öffnen Tools als Tab in Rosetta, Anmeldungen bleiben erhalten. Mit einem Klick 1, 2 oder 4 Tabs nebeneinander. Die KI im Rosetta-Chat bedient ein Tool im Tab nur, wenn du es je Tool einschaltest, und fragt vor jedem Klick und jeder Eingabe mit Wirkung. |
| **Lebende Regeln** | Jeder Standard hat verantwortliche Person, Version, nächste Prüfung und Status; der Regel-Monitor zeigt, was fällig ist. Im Team zeigt ein signiertes Frische-Siegel, ob alle mit dem aktuellen Stand arbeiten, wesentliche Änderungen werden einmal als „Gelesen und verstanden“ bestätigt. |
| **KI- und Tool-Inventar** | Steckbrief je Tool und eine Landkarte wie ein Organigramm: welche Tools und KI-Funktionen wo genutzt werden, mit Regeln, Risikostufen und Lücken. Das KI-Register entsteht aus den Steckbriefen, Export als Tabelle. |
| **KI mit Leitplanken** | Bevor die KI etwas anlegt oder in einem Tab auslöst, legt sie einen Plan vor; du änderst, streichst oder gibst frei, und die App weist alles außerhalb ab. Feste Regeln prüfen jeden Text, bevor er zu einem Modell geht. Die Ansicht „KI-Läufe“ zeigt jeden Schritt, ohne Inhalte. |
| **Abläufe mit Entscheidungen** | Schritt „Person entscheidet“, Bedingungen und ein Weg für den Fehlerfall. Gleiche Eingaben ergeben denselben Weg, und im Nachweis steht, warum. Entscheiden kann nur ein Mensch, nie die KI. |
| **Compliance-Verweise** | Optional je Standard: für welches Regelwerk und welchen Artikel er dient (z. B. DSGVO Art. 30, EU AI Act Art. 4), sichtbar bis ins Freigabe-Protokoll. |
| **Probeläufe zum Kennenlernen** | „Angebot über 6.000 €“ und „Datenschutz-Auskunft“ zeigen in einer Minute, wie Rosetta an einer Regel anhält und was im Nachweis steht. Dabei passiert nichts wirklich. |
| **Updates per Klick** | Rosetta meldet neue Versionen und installiert sie erst nach deiner Bestätigung. Aus, bis du es einschaltest. Die Update-Datei ist signiert und wird vor jeder Installation geprüft. |
| **Für die IT** | Optionale Bestätigung über das Firmenkonto (SSO, ab Werk aus, abschaltbar) und Vorlagen für die zentrale Verteilung mit Intune, Jamf und Linux. |
| **Zweisprachig** | Deutsch und Englisch, beim ersten Start wählbar. Auch Menüs, Dialoge und Meldungen der App-Fenster folgen der Sprache. |

<p align="center">
  <img src="docs/bilder/screenshot-ablauf-de.png" alt="Ablauf bearbeiten: Schritte wie Text vorbereiten, in die Zwischenablage kopieren und Checkliste" width="49%">
  <img src="docs/bilder/screenshot-protokoll-de.png" alt="Freigabe-Protokoll: verkettete Einträge mit Zeit, Person, Aktion und Export als PDF oder CSV" width="49%">
</p>

## Download und Installation

Fertige Installer gibt es unter **[Releases](../../releases)**. Kein Konto, keine Administratorrechte.

| System | Datei | Hinweis |
|---|---|---|
| **Windows 10 und 11** | `Rosetta-Setup.exe` | Installation je Benutzer. Braucht WebView2 (bei Windows 11 dabei). |
| **macOS 13 oder neuer** | `Rosetta.dmg` | Rosetta in den Ordner „Programme“ ziehen. |
| **Linux** (Ubuntu, Pop!_OS, Debian) | `rosetta_<version>_all.deb` | `sudo apt install ./rosetta_<version>_all.deb` |
| **Ohne Installation** | `web/rosetta.html` | Im Browser öffnen (Edge oder Chrome können einen Datenordner verbinden). |

> **Vorabversion:** Die Installer sind noch nicht signiert. Windows zeigt deshalb „Der Computer wurde durch Windows geschützt“
> (dann „Weitere Informationen“ und „Trotzdem ausführen“), macOS beim ersten Start einen Hinweis (Rechtsklick auf Rosetta, dann „Öffnen“).
> Die Windows-App ist auf echter Hardware mit Windows 10 getestet. Rückmeldungen sind willkommen.

**Updates:** Ab Version 2026.12.06.1 kommen neue Versionen per Klick (in den Einstellungen einschalten).
Wer 2026.12.05.1 oder älter nutzt, installiert die aktuelle Version einmal von Hand. Der Datenordner bleibt erhalten.

## In drei Schritten startklar

1. **Installieren** und Rosetta starten.
2. **Fünf kurze Fragen** beantworten: allein oder im Team, Bereich, genutzte Tools, Startpaket, KI ja oder nein.
3. **Ersten Ablauf starten:** „Was möchtest du tun?“ eintippen, Felder ausfüllen, Schritt für Schritt abarbeiten.

Alle Abläufe, Tools und Regeln liegen als lesbare Dateien (JSON und Markdown) im Ordner `daten/`.
Details zu jedem Ordner und Dateiformat: [Handbuch](docs/HANDBUCH.md).

## Datenschutz und Compliance

- **Lokal zuerst:** kein Tracking, keine Online-Schriften, keine nachgeladenen Bibliotheken. Die Oberfläche sperrt
  jeden Netzwerkzugriff per Content Security Policy, die App blockiert zusätzlich alle Anfragen der Oberfläche.
- **Nur was du einschaltest, geht ins Netz:** ein KI-Schritt, den du abschickst; die Update-Abfrage (höchstens
  einmal am Tag bei GitHub, aus ab Werk); die Bestätigung über das Firmenkonto (nur wenn eure Firma sie eingerichtet
  hat und du klickst). Updates und Firmenkonto kann die IT per Richtlinie abschalten.
- **Feste Regeln:** Cloud nur nach Freigabe je Ablauf. Alles, was nach außen geht, gibt eine Person frei.
  Vor jedem Cloud-Versand werden Namen und Kontaktdaten pseudonymisiert.
- **Nachvollziehbar:** Das Freigabe-Protokoll ist verkettet (SHA-256), exportierbar (PDF, CSV) und mit Aufbewahrungsfrist
  (Standard sechs Jahre).
- **Compliance-Pakete** für DSGVO und EU AI Act ordnen Abläufe den Pflichten zu und zeigen, was abgedeckt ist.
  Sie ersetzen keine Rechtsberatung.
- **Grenzen, offen gesagt:** Rosetta hilft, Regeln umzusetzen und zu belegen. Ob ein Unternehmen DSGVO, EU AI Act oder
  eine Norm erfüllt, entscheidet und verantwortet es weiter selbst. Regeln greifen in Rosetta: Wer eine Aufgabe außerhalb
  erledigt (zum Beispiel ein Angebot direkt aus dem Mailprogramm schickt), wird nicht aufgehalten. Rosetta führt und
  belegt, es sperrt keine anderen Programme. Das Protokoll zeigt, wer was bestätigt hat, nicht, ob die Angabe stimmt.
- Info für Datenschutzbeauftragte (PDF, 2 Seiten): [Deutsch](landing/dokumente/Rosetta-Info-Datenschutzbeauftragte-DE.pdf) ·
  [English](landing/dokumente/Rosetta-Info-Data-Protection-Officers-EN.pdf)
- Prüfbericht, TOM und Vorlage für das Verarbeitungsverzeichnis: [`docs/DATENSCHUTZ-UND-SICHERHEIT.md`](docs/DATENSCHUTZ-UND-SICHERHEIT.md)
- Für die IT: zentrale Verteilung (Intune, Jamf), Richtlinien und optionale Bestätigung über das Firmenkonto (SSO): [`docs/VERTEILUNG.md`](docs/VERTEILUNG.md) *(with English summary)*

## KI-Anbindung (lokal, Claude, MCP)

Rosetta funktioniert vollständig ohne KI. Wer möchte, schaltet sie zu:

- **Lokal** über [Ollama](https://ollama.com): nichts verlässt den Rechner.
- **Claude (Anthropic):** nur nach Freigabe je Ablauf, mit Pseudonymisierung.
- **MCP-Server** `mcp/rosetta_mcp.py` (stdio, nur Python-Standardbibliothek): Eine KI wie Claude Desktop kann
  Abläufe lesen, prüfen und als **Entwurf** anlegen. Freigeben und Ausführen macht immer ein Mensch.
- **Eigenes Claude-Konto** (seit 2027V0.35): In der App auf *Mit Claude verbinden* klicken und in Claude Desktop bestätigen, ohne
  Schlüssel. Was Claude liest, geht an Anthropic: [`docs/CLAUDE-DESKTOP-ABO.md`](docs/CLAUDE-DESKTOP-ABO.md)

```bash
python3 mcp/rosetta_mcp.py --daten /pfad/zu/daten
```

Mehr dazu: [`docs/KI-ANBINDUNG.md`](docs/KI-ANBINDUNG.md) · [`docs/MCP-Konzept.md`](docs/MCP-Konzept.md)

## Roadmap

Ohne Termine, mit klarer Reihenfolge. Jede Stufe erscheint, wenn sie fertig und getestet ist.

1. **Schlüssel sicher im System verwahrt:** im Schlüsselbund von Mac, Windows und Linux (in Arbeit).
2. **Lebende Regeln, Teil 2:** lückenlose automatische Überwachung der Regeln, damit alle ohne Nachdenken mit dem aktuellen Stand arbeiten (Teil 1 mit Regel-Monitor, Frische-Siegel und Kenntnisnahme ist seit 2026V0.34 da).
3. **Teams und Rollen:** mehrere Teams je Person (z. B. für externe Beratende), Rechte je Team, Einladen.
4. **Optionale Team-Cloud** mit Hosting in Deutschland bzw. der EU. Der lokale Weg bleibt, die Daten bleiben bei euch.

Außerdem offen: **signierte Installer**, damit Windows und macOS bei der Installation nicht mehr nachfragen.
Wünsche und Ideen gern als [Issue](../../issues).

## Selbst bauen

```bash
python3 web/quellen/build.py      # Oberfläche: web/quellen -> rosetta.html
python3 pakete/bauen.py           # Windows-Setup (.exe), Linux (.deb), ZIP-Pakete
bash app/paket.sh                 # auf dem Mac: build/Rosetta.dmg
python3 landing/bauen.py          # Landingpage (Deutsch und Englisch)
python3 icons/erzeugen.py         # alle App-Icons aus dem Logo
```

Benötigt: Python 3, für Windows `dotnet` (SDK 8) und `makensis`, für Linux `dpkg-deb`, für macOS Xcode-Kommandozeilentools.

| Ordner | Inhalt |
|---|---|
| `web/` | Oberfläche (eine HTML-Datei, Quellen in `web/quellen/`) |
| `app/` · `windows/` · `linux/` | Apps für macOS (Swift), Windows (C#, WebView2) und Linux (Python, GTK) |
| `mcp/` | MCP-Server für die KI-Anbindung |
| `daten/` | Beispiel-Abläufe, Tools, Vorlagen |
| `landing/` · `icons/` · `docs/` | Landingpage, Logo und Icons, Dokumentation |

<a id="faq"></a>
## Häufige Fragen (FAQ)

### Was ist Rosetta?
Rosetta ist eine Desktop-App, die Arbeitsabläufe und Unternehmensstandards an einem Ort bündelt. Für jede wiederkehrende
Aufgabe zeigt sie, welches Tool, welche Regeln und welche Vorlage gelten, und führt Schritt für Schritt durch die Aufgabe.

### Für wen ist Rosetta gedacht?
Für Abteilungen in kleinen und mittleren Unternehmen, die einheitlich arbeiten wollen, ohne für jeden Ablauf ein
Handbuch zu schreiben: Vertrieb, Marketing, Personal, Buchhaltung, Projekte, Service und Geschäftsleitung.

### Ist Rosetta kostenlos?
Ja. Rosetta ist Open Source unter der Apache-2.0-Lizenz und kann kostenlos genutzt, angepasst und im Unternehmen verteilt werden.

### Werden meine Daten in die Cloud geschickt?
Nein. Rosetta speichert alles lokal als Dateien. Nur wenn du einen KI-Schritt mit Claude ausdrücklich freigibst,
geht dieser eine Text pseudonymisiert an Anthropic. Schaltest du Updates ein, fragt Rosetta höchstens einmal am Tag
bei GitHub nach einer neuen Version; dabei werden keine Inhalte gesendet. Ohne deine Freigabe verlässt nichts den Rechner.

### Ist Rosetta DSGVO-konform einsetzbar?
Rosetta ist auf Datensparsamkeit ausgelegt: lokal, ohne Tracking, mit Freigabe-Protokoll und Beschreibung für
Datenschutzbeauftragte. Ob der Einsatz in deinem Unternehmen DSGVO-konform ist, bewertet eure Datenschutzstelle;
die Unterlagen dafür liegen in `docs/`.

### Ist Rosetta eine Alternative zu n8n, Zapier oder Make?
Nein, Rosetta ergänzt sie. Automatisierungstools verbinden Systeme im Hintergrund. Rosetta führt Menschen durch
Aufgaben, sorgt für einheitliche Ergebnisse und dokumentiert Freigaben. Abläufe senden selbst nichts.

### Wie teilt ein Team denselben Standard?
Eine Person gestaltet die Abläufe und veröffentlicht sie in einen geteilten Ordner (z. B. OneDrive, SharePoint,
Google Drive oder Netzlaufwerk). Alle anderen treten mit einem Code bei. Jede Version ist digital signiert, persönliche Daten bleiben lokal.

### Brauche ich eine KI, um Rosetta zu nutzen?
Nein. Alle Funktionen laufen ohne KI. Eine lokale KI (Ollama) oder Claude lässt sich später in den Einstellungen zuschalten.

### Was bedeutet der Name?
Wie der Stein von Rosetta denselben Text in drei Schriften trägt, übersetzt Rosetta die Regeln eines Unternehmens
in klare Schritte für jedes Tool. Das Logo zeigt den Stein mit seinen drei Schriftbändern.

## Mitmachen

Fehler und Ideen gern als [Issue](../../issues). Bitte keine echten Kunden- oder Personendaten in Issues oder Pull Requests.
Jede Änderung folgt dem [Entwicklungsprozess](docs/ENTWICKLUNGSPROZESS.md) (PDCA mit PACE-Plan); die Vorlage für Pull Requests fragt ihn ab.
Was sich geändert hat, steht im [Changelog](CHANGELOG.md).
Sicherheitslücken bitte nicht als öffentliches Issue melden, sondern wie in [SECURITY.md](SECURITY.md) beschrieben.
Rosetta im eigenen Unternehmen als Pilot testen (kostenlos, im Gegenzug Nennung als Referenz): Anfrage über [rosetta.ing](https://rosetta.ing/#pilot).

## Lizenz

[Apache 2.0](LICENSE) · Drittanbieter-Hinweise: [`LICENSES/THIRD-PARTY.md`](LICENSES/THIRD-PARTY.md) · Ein Projekt von AI-Gambit.

---

<a id="english"></a>
## English

**Rosetta is a free, open-source desktop app that shows every department how a task is done right in your company:
which tool, which rules, which template, step by step.** Recurring tasks become guided **workflows** with built-in
**standards**, mandatory rules cannot be skipped, and a traceable **approval log** records who approved what and when.
Rosetta runs locally on Windows, macOS and Linux, and your data stays on your computer. Interface in English and German.

<p align="center">
  <img src="docs/bilder/screenshot-start-en.png" alt="Rosetta start page: What do you want to do? with your workflows and the team's tools" width="88%">
</p>

### Features

- **Guide:** type “What do you want to do?” and Rosetta finds the right workflow and the responsible tool.
- **No-code workflows:** fill in fields once, then go step by step: prepare text, copy, open a tool, draft an email,
  build a file name, checklist, task, minutes. Deterministic: the same input always gives the same result.
- **Standards per tool:** purpose, owner and rules (mandatory or advisory). Mandatory rules become checkboxes nobody can skip.
  Optional compliance references (e.g. GDPR Art. 30, EU AI Act Art. 4) show which regulation a standard serves, down to the approval log.
- **Tools as tabs** in the Windows, Mac and Linux apps, with 1, 2 or 4 tabs side by side in one click. The AI in the
  Rosetta chat operates a tool in a tab only if you switch it on for that tool, and asks before every click or input
  with an effect.
- **Living rules:** every standard has a responsible person, version, next review and status; the rule monitor shows
  what is due. In a team, a signed freshness seal shows whether everyone works with the current version, and essential
  changes are confirmed once as "read and understood".
- **AI and tool inventory:** a profile per tool and an org-chart style map of which tools and AI functions are used
  where, with rules, risk levels and gaps. The AI register is built from the profiles; CSV export.
- **Starter packs** for sales, marketing, HR, accounting, projects, service, management and “Using AI safely”,
  plus the compliance packs “GDPR” and “EU AI Act” with coverage view and AI register (support, not legal advice).
- **Test runs:** “Quote over €6,000” and “Data access request” show in one minute how Rosetta stops at a rule and what
  the record says. Nothing really happens.
- **One-click updates:** Rosetta reports new versions and installs them only after you confirm. Off until you switch it
  on; the update file is signed and checked before every install.
- **For IT:** optional confirmation through the company account (SSO, off by default, can be switched off) and templates
  for central rollout with Intune, Jamf and Linux ([`docs/VERTEILUNG.md`](docs/VERTEILUNG.md)).
- **Team standard:** one person designs, everyone else joins with a code, shared through a folder the company already uses
  (OneDrive, SharePoint, Google Drive, network drive), each version signed with ECDSA P-256.
- **Approval log:** traceable, entries chained with SHA-256 so later changes stand out, PDF and CSV export, retention period, description for the data protection officer.
- **Management overview** with compliance figures, deliberately without per-person numbers.
- **Limits, plainly:** Rosetta helps put rules into practice and keeps a record. Whether a company meets the GDPR, the
  EU AI Act or a standard stays its own decision and responsibility. Rules apply inside Rosetta: someone who does a task
  outside it (for example sends a quote straight from their mail program) is not stopped. Rosetta guides and records; it
  does not lock other programs. The log shows who confirmed what, not whether the statement is true.
  Security issues: see [SECURITY.md](SECURITY.md). Pilots (free, in return for being named as a reference): [rosetta.ing/en](https://rosetta.ing/en/#pilot).
- **Bilingual:** English and German, including the menus, dialogs and messages of the app windows.
- **AI with guardrails:** before the AI creates anything or triggers anything in a tab it presents a plan that you edit or
  approve; the app refuses everything outside it. Fixed rules check every text before it reaches a model, and the view
  “AI runs” shows every step without contents.
- **Workflows with decisions:** a step “person decides”, conditions and a way for failures. The same inputs give the same
  way, and the record shows why. Only a person can decide, never the AI.
- **AI optional:** local via Ollama, or Claude only after approval per workflow with pseudonymization, plus an MCP server
  (`mcp/rosetta_mcp.py`) so an AI can draft workflows that a human approves.
  Since 2027V0.35: connect your own Claude account with one button ([how it works](docs/CLAUDE-DESKTOP-ABO.md)).

<p align="center">
  <img src="docs/bilder/screenshot-ablauf-en.png" alt="Edit workflow: steps such as prepare text, copy to clipboard and checklist" width="49%">
  <img src="docs/bilder/screenshot-protokoll-en.png" alt="Approval log with chained entries and PDF or CSV export" width="49%">
</p>

### Download and install

Installers are on the **[Releases](../../releases)** page. No account, no admin rights.

| System | File | Note |
|---|---|---|
| **Windows 10 and 11** | `Rosetta-Setup.exe` | Per-user install. Needs WebView2 (included in Windows 11). |
| **macOS 13 or later** | `Rosetta.dmg` | Drag Rosetta to Applications. |
| **Linux** (Ubuntu, Pop!_OS, Debian) | `rosetta_<version>_all.deb` | `sudo apt install ./rosetta_<version>_all.deb` |
| **No install** | `web/rosetta.html` | Open in a browser. |

> **Pre-release:** installers are not signed yet. Windows shows “Windows protected your PC” (choose “More info”, then
> “Run anyway”), macOS asks on first launch (right-click Rosetta, then “Open”). The Windows app has been tested on real
> hardware running Windows 10. Feedback is welcome.

**Updates:** from version 2026.12.06.1, new versions arrive with one click (switch it on in the settings). If you use
2026.12.05.1 or older, install the current version once by hand. Your data folder is kept.

### Roadmap

No dates, a clear order. Each stage ships when it is done and tested.

1. **Keys kept safe by the system** in the keychain of Mac, Windows and Linux (in progress).
2. **Living rules, part 2:** gap-free automatic monitoring of the rules, so everyone works with the current version without having to think about it (part 1 with rule monitor, freshness seal and acknowledgement ships in 2026V0.34).
3. **Teams and roles:** several teams per person (e.g. for external consultants), rights per team, invitations.
4. **Optional team cloud** hosted in Germany or the EU. The local way stays, and your data stays with you.

Also pending: **signed installers**, so Windows and macOS no longer ask during installation.

### FAQ

**What is Rosetta?** A desktop app that brings workflows and company standards together in one place and guides people
through each recurring task with the right tool, rules and template.

**Is Rosetta free?** Yes. It is open source under the Apache 2.0 license.

**Does my data go to the cloud?** No. Everything is stored locally as files. Only an AI step with Claude that you explicitly
approve sends that one text, pseudonymized, to Anthropic. If you switch on updates, Rosetta checks GitHub for a new
version at most once a day, without sending any content.

**Is it an alternative to n8n, Zapier or Make?** No, it complements them. Automation tools connect systems in the background;
Rosetta guides people through tasks, keeps results consistent and documents approvals.

**Do I need AI?** No. Everything works without AI. A local model (Ollama) or Claude can be switched on later.

**How does a team share one standard?** One person publishes to a shared folder, everyone else joins with a code.
Each version is digitally signed; personal data stays local.

**Contributing:** issues welcome; no real customer or personal data. Every change follows the [development process](docs/ENTWICKLUNGSPROZESS.md#english)
(PDCA with a PACE plan). What changed: [changelog](CHANGELOG.md). Website: <https://rosetta.ing>.

License: [Apache 2.0](LICENSE). A project by AI-Gambit.
