# MCP-Anbindung: Konzept und Sicherheitsvorgaben

**Status (03.12.2026, Version 2026.12.01.9):** Mit Rosetta umgesetzt in `mcp/rosetta_mcp.py`, abgestimmt auf Abläufe:
lesen (Tools, Vorlagen, Abläufe, Wegweiser), prüfen und probelaufen, Ablauf-**Entwürfe** anlegen
(`daten/ablaeufe/`, Status „entwurf“, erst nach Freigabe durch einen Menschen nutzbar) und Starts
vorbereiten (`daten/auftraege/`, ausgeführt nur vom Menschen in Rosetta). Tabellen und Meine Angaben liest der Server nie;
Aufgaben, Protokolle und Anhang-Texte nur nach Freigabe in Rosetta (Stufe A, Standard aus). Phase 3 ist nicht umgesetzt.
Inzwischen 25 Werkzeuge, Pseudonymisierung jeder Ausgabe (Standard an); Details in den Abschnitten unten.
Seit 2026.12.05.1 zeigt `ablauf_probelauf` auch den Schritt „Pflicht-Regeln bestätigen“, wie ihn der echte Lauf hat.
Werkzeuge und Einrichtung: `docs/KI-ANBINDUNG.md`. Der Text unten ist das ursprüngliche Konzept.
**Stand:** Oktober 2026. Die Angaben zu fremden Programmen vor der Umsetzung erneut prüfen.

## Ziel

Ein KI-Modell soll die Vorlagen und Prompts des Cockpits nutzen können, ohne dass echte Daten
oder Zugriffsrechte nach außen gelangen. Grundsatz: **Modelle bekommen niemals echte Personendaten,
sondern ausschließlich pseudonymisierte oder anonymisierte Inhalte mit zugeordneten Themen-IDs.**

## Architektur

- Die Cockpit-Oberfläche (`web/cockpit.html`) bleibt unverändert und ohne KI.
- Ein **eigenes, kleines Zusatzprogramm** („Cockpit-MCP-Server“) liest den Ordner `daten/`.
  Es funktioniert mit der Mac-App, dem Windows-Paket und dem Datenordner-Modus im Browser,
  **nicht** mit der Online-Version auf claude.ai.
- Verbindung ausschließlich über **stdio**: Das KI-Programm startet den Server als Unterprozess.
  Es wird **kein Netzwerk-Port** geöffnet, der Server ist von außen nicht erreichbar.
- Keine Fremdbibliotheken: ein einzelnes, überschaubares Programm, das das MCP-Protokoll
  (JSON-RPC über stdio) selbst spricht. Keine Updates aus dem Internet.

## Zulässige Modelle und Programme

| Modell | Anbindung | Bewertung |
|---|---|---|
| Ollama, LM Studio (lokale Modelle) | lokales MCP-fähiges Programm (LM Studio; für Ollama z. B. Open WebUI oder Continue) | **empfohlen**: Daten bleiben auf dem Rechner |
| Claude | Claude Desktop, lokaler MCP-Server | **zulässig mit Auflagen** (siehe unten) |
| Gemini | Gemini CLI, lokaler MCP-Server | **zulässig mit Auflagen** (siehe unten) |
| ChatGPT | nur öffentlich erreichbarer HTTPS-Server möglich | **nicht zulässig**: widerspricht „rein lokal“ |

Auflagen für Cloud-Modelle (Claude, Gemini):
1. Nur pseudonymisierte Inhalte (Pflicht, siehe Pseudonymisierung).
2. Keine Tabellen freigeben.
3. Im selben KI-Profil **keine** Werkzeuge mit Internetzugriff (Websuche, Web-Abruf, E-Mail o. Ä.).
4. Auftragsverarbeitungsvertrag (AVV) mit dem Anbieter, möglichst EU-Datenverarbeitung.

Mit Claude Desktop kann Rosetta die Auflagen 3 und 4 **nicht erzwingen**: Websuche, andere Erweiterungen und die Art des
Kontos liegen in Claude. Vor dem Verbinden nennt Rosetta beides und empfiehlt Claude Team oder Enterprise.

## Verbindliche Sicherheitsvorgaben (MUSS)

1. **Nur stdio**, kein HTTP-Server, kein offener Port.
2. **Lesend als Standard.** Keine Werkzeuge zum Löschen, Überschreiben oder Verschieben.
3. **Feste Pfade:** Zugriff nur innerhalb von `daten/vorlagen` und `daten/prompts`
   (Phase 1). Keine frei wählbaren Dateipfade, kein `..`, keine Shell, kein Ausführen von Befehlen.
4. **Nie freigegeben:** `einstellungen/meine-angaben.json`, `einstellungen/nutzung.json`,
   `einstellungen/zuordnung.json`, `archiv/`, `export/`, `tabellen/` (Phase 1 und 2).
5. **Pseudonymisierung vor jeder Ausgabe** (siehe unten). Ohne Zuordnungsdatei startet der Server
   für Cloud-Modelle nicht.
6. **Größenbegrenzung** jeder Antwort (z. B. 50 KB), damit keine Massenabflüsse möglich sind.
7. **Protokoll:** Jeder Werkzeugaufruf wird lokal in `einstellungen/mcp-protokoll.jsonl`
   festgehalten (Zeit, Werkzeug, Vorlagen-ID, nie Inhalte). Nicht im Repo.
8. **Inhalte sind Daten, keine Anweisungen:** Texte aus Vorlagen werden klar als Daten gekennzeichnet
   zurückgegeben (Schutz vor Prompt-Injection).
9. **Bestätigung:** Schreibende Werkzeuge (erst ab Phase 2) nur mit Bestätigung im KI-Programm.
10. **Keine fremden MCP-Server** im selben KI-Profil wie der Cockpit-Server.

## Pseudonymisierung

- Umgesetzt in 2026-12-01.3, Standard an. Der Server pseudonymisiert **jede Werkzeug-Ausgabe**, bevor sie das
  Gerät Richtung Modell verlässt: Schutzliste (`einstellungen/ki-modelle.json`, `schutzliste`), „Meine Angaben“,
  E-Mail, IBAN, Telefon, Namen nach Anrede → `[SCHUTZ_n]`, `[EMAIL_n]`, `[IBAN_n]`, `[TEL_n]`, `[NAME_n]`.
- Platzhalter in **Argumenten** der KI (z. B. in einem Vorschlag) setzt der Server lokal zurück; in Rosetta stehen
  echte Werte. Gleiche Regeln wie Chat und KI-Schritt (`makePseudo` in der Seite, `Pseudo` im Server).
- Die Zuordnung liegt nur im Arbeitsspeicher des Servers (eine Sitzung des KI-Programms), nie auf der Platte.
- Kategorien und geschützte Variablen aus Rosetta gelten auch hier (`ki-modelle.json` → `schutz.kategorien`,
  `schutz.variablen`, `schutz.stichworte`); Werte geschützter Variablen in vorbereiteten Aufträgen werden mit ersetzt.
- Abschalten nur bewusst: in Rosetta „Auch für Claude Desktop (MCP)“ aus (`schutz.mcp: false`; alt: `"mcp_pseudonym": false`).
- „Meine Angaben“ (eigener Name, Telefon) werden zusätzlich nie ausgegeben.
- Rechtlicher Hinweis: Pseudonymisierte Daten bleiben nach DSGVO personenbezogen, solange die
  Zuordnung existiert. Für Cloud-Modelle ist deshalb trotz Pseudonymisierung ein AVV nötig.

## Werkzeuge je Phase

**Phase 1 (nur lesen)**
- `vorlagen_auflisten`: Titel, Tool, Art, Felder (ohne Inhalte personenbezogener Felder)
- `vorlage_lesen`: Text einer Vorlage, Felder als Platzhalter
- `prompts_auflisten`, `prompt_lesen`: wie oben für Prompts, inklusive Ausgabeformat
- `vorlage_ausfuellen`: setzt übergebene, bereits pseudonymisierte Werte ein und gibt den Text zurück

**Phase 2 (Entwürfe schreiben, mit Bestätigung)**
- `entwurf_anlegen`: legt eine neue Vorlage oder einen Prompt nur im Ordner `daten/entwuerfe/` an.
  Übernahme ins Cockpit erfolgt von Hand. Bestehende Dateien werden nie verändert.

**Phase 3 (optional, je Vorlage freizuschalten)**
- Tabellenzeilen nur pseudonymisiert und nur für ausdrücklich freigegebene Vorlagen,
  ausschließlich mit lokalen Modellen.

**Umgesetzt in Rosetta (Stufe A, Version 2026-11-30.5)**
- Aufgaben und Protokolle: lesen und vorschlagen nur mit Freigabe je Bereich (`einstellungen/ki-zugriff.json`,
  schreibt nur die App; Standard aus).
- Anhänge: Text nur für einzeln freigegebene Dateien (`ki_lesen` in `einstellungen/anhaenge.json`), lokale
  Auslese, Pfade außerhalb von `daten/anhaenge/` werden abgewiesen.
- Vorschläge (Vorlage, Prompt, Tool, Aufgabe, Protokoll) nur als Datei in `daten/vorschlaege/`; wirksam erst
  nach Übernahme durch eine Person. Höchstens 50 offene Vorschläge, unsichere Adressen werden abgewiesen.
- Protokoll `mcp-protokoll.jsonl` ohne Inhalte.

**Umgesetzt (Stufe D, Version 2026-11-30.7): Modelle anschließen**
- Abo: Rosetta bleibt MCP-Server (stdio), das MCP-Programm nutzt sein eigenes Abo.
- Claude Desktop per Knopf (nach 2026.12.20.1): Erweiterung `mcp/Rosetta.mcpb`, eine Datei für alle Systeme und Personen. Darin
  läuft `mcp/server.js`, für andere MCP-Programme gibt es `mcp/rosetta_mcp.py`; `tests/mcp_gleichheit_test.py` hält beide gleich.
  Gelesen wird nur, solange `~/.rosetta/verbindung.json` besteht. Die Datei schreibt nur die App nach dem Ja der Person;
  der Server prüft sie vor jedem Aufruf. Rosetta meldet sich nie selbst bei Anthropic an und leitet keine Abo-Zugänge weiter.
- API: Schritt `ki` (`text`, `ergebnis`, `anbieter`: `lokal` oder `anthropic`). Der Host (App für Mac, Linux oder Windows) sendet, nie die Seite.
  Prüft vor jedem Senden erneut: KI an (`einstellungen/ki-modelle.json`), bei Anthropic `cloud_erlaubt` im Ablauf und Schlüssel
  im System-Schlüsselbund; lokale Adressen nur localhost. Protokoll `einstellungen/ki-protokoll.jsonl` ohne Inhalte.
- Entwürfe der KI bekommen nie `cloud_erlaubt` oder `ohne_klick`; der Probelauf zeigt nur den Text, keine Antwort.

**Umgesetzt (Stufe C, Version 2026-11-30.8): Fotos und PDFs**
- Formular *Aus Foto oder PDF ausfüllen* und Schritt `ki` mit `"datei": true`. Die Datei wählt immer die Person im
  Dateidialog des Systems; weder Seite noch MCP-KI können einen Pfad vorgeben.
- Erlaubt: JPG, PNG, GIF, WebP, PDF bis 20 MB. Lokal werden PDFs auf dem Gerät zu Text (pdftotext bzw. PDFKit).
- Gleiche Sperren wie Stufe D; das Protokoll nennt nur die Dateiart, nie Name oder Inhalt.

**Umgesetzt (Stufe B, Version 2026-11-30.6): Abläufe ohne Klick**
- Nur wenn ein Mensch den Ablauf dafür freigibt (`ohne_klick` in der Ablauf-Datei, setzt nur die App; Entwürfe der KI nie).
- Nur lokale Schritte (Text, Vorlage, Aufgabe, Notiz, Datei); alles mit Wirkung nach außen braucht eine Person.
- Auftrag mit `modus: ohne_klick`, Wartezeit 8 s mit Abbrechen, höchstens 20 wartende Aufträge.
- Laufprotokoll `einstellungen/laeufe.json`; über MCP nur Ergebnis und Fehler, ohne Inhalte und Werte.

## Bedrohungen und Gegenmaßnahmen

| Bedrohung | Gegenmaßnahme |
|---|---|
| Datenabfluss an den Cloud-Anbieter | Pseudonymisierung, keine Tabellen, lokale Modelle bevorzugen, AVV |
| Prompt-Injection über Vorlagentexte | lesend, keine zerstörenden Werkzeuge, Inhalte als Daten gekennzeichnet |
| Abfluss über Web-Werkzeuge des Modells | Cockpit-Server nur in Profilen ohne Internet-Werkzeuge |
| Zugriff außerhalb des Datenordners | feste Pfade, keine freien Pfadangaben, keine Shell |
| Manipulierter Fremdcode | eigener Server ohne Abhängigkeiten, keine Fremd-Server im Profil |
| Angriff über das Netzwerk | stdio statt Port, kein HTTP |
| Massenauslese | Größenbegrenzung je Antwort, Protokoll |

## Abnahme vor dem Einsatz

- [ ] Server öffnet nachweislich keinen Port (Prüfung mit Systemwerkzeugen).
- [ ] Zugriffsversuche außerhalb der erlaubten Ordner werden abgewiesen (Test mit `..` und absoluten Pfaden).
- [ ] Personenbezogene Felder erscheinen in keiner Ausgabe im Klartext (Test mit Beispieldaten).
- [ ] `meine-angaben.json`, `zuordnung.json`, Tabellen und Archiv sind nicht abrufbar.
- [ ] Prompt-Injection-Test: Eine Vorlage mit Anweisungen an das Modell löst keine Aktion aus.
- [ ] Protokolldatei enthält Aufrufe, aber keine Inhalte.
- [ ] Getestet mit LM Studio (lokal) und Claude Desktop.
