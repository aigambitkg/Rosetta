# Rosetta mit deinem Claude-Konto (Claude Desktop)

*English version below.*

Dein Claude-Abo gilt nur in Anthropics eigenen Programmen. Rosetta darf und will sich dort nicht anmelden. Der Weg
geht andersherum: **Claude Desktop** bekommt eine Erweiterung, die auf deinem Rechner läuft und Rosettas Werkzeuge
bereitstellt. Du chattest in Claude Desktop mit deinem Konto, und Claude arbeitet mit deinen Standards, Abläufen und
Vorlagen. Du brauchst keinen Schlüssel, kein Python und keine Konfigurationsdatei.

Der Rosetta-Chat in der App bleibt daneben bestehen (lokales Modell oder Anthropic mit API-Schlüssel).

## Verbinden

1. **Claude Desktop** installieren (https://claude.com/download) und mit deinem Konto anmelden.
2. In Rosetta: **Speichern und Einstellungen > KI-Zugriff > Mit Claude verbinden**. Rosetta zeigt, was Claude sieht und
   wohin es geht. Mit **Verbinden** öffnet sich Claude Desktop.
3. In Claude auf **Installieren** klicken und bestätigen.
4. Neuen Chat starten und fragen: *„Welche Standards gelten bei uns laut Rosetta?“* Claude fragt beim ersten Mal, ob es
   das Werkzeug benutzen darf. In Rosetta steht danach „Verbunden, zuletzt genutzt am …“.

**Trennen:** an derselben Stelle. Das wirkt sofort, auch wenn Claude gerade läuft. Die Erweiterung bleibt in Claude
sichtbar, liest aber nichts mehr. Trenne die Verbindung, bevor du Rosetta entfernst (auf dem Mac und beim Linux-Paket
geschieht das nicht von selbst).

## Wenn es nicht klappt

| Anzeige oder Problem | Lösung |
|---|---|
| Claude Desktop öffnet sich nicht | In Rosetta unter „Klappt es nicht?“ auf **Datei zeigen** klicken. Die Datei `Rosetta.mcpb` liegt dann in deinen Downloads. Ziehe sie in Claude auf **Einstellungen > Erweiterungen**. |
| „Wartet auf Claude“ bleibt stehen | Neuen Chat in Claude starten und nach den Rosetta-Standards fragen. Hilft das nicht, Claude ganz beenden und neu öffnen. |
| Claude sagt, die Erweiterung sei nicht erlaubt | In Team- und Enterprise-Konten kann die Verwaltung Erweiterungen einschränken. Sie muss Rosetta in den Einstellungen der Organisation freigeben. Die Datei `Rosetta.mcpb` ist für alle Personen gleich und enthält nichts Persönliches. |
| „Die Erweiterung in Claude ist veraltet“ | Auf **Erneuern** klicken und in Claude noch einmal bestätigen. |
| Der Mac fragt nach Zugriff auf „Dokumente“ | Dein Datenordner liegt dort. Erlaube Claude den Zugriff oder ziehe den Ordner in Rosetta um. |
| Linux | Claude Desktop für Linux ist eine Vorabversion von Anthropic. Öffnet sie die Datei nicht, nutze **Datei zeigen**. |

## Was Claude damit kann

- **Standards lesen und einhalten:** `standards_lesen` liefert Standards mit Pflicht-Regeln. Claude bekommt bei jedem
  Start gesagt, dass Pflicht-Regeln immer gelten. Eine Garantie, dass eine KI sich daran hält, gibt es nicht.
- **Vorschlagen:** Vorlagen, Prompts, Notizen, Tools, Aufgaben, Standards und Abläufe landen als **Vorschlag** in Rosetta
  (Tab Abläufe, „Vorschläge der KI“). Erst wenn du übernimmst, gilt es.
- **Abläufe vorbereiten:** Claude füllt einen Ablauf vor, du prüfst und startest ihn in Rosetta. Von selbst startet Claude
  nur Abläufe, die du für den Start ohne Klick freigegeben hast.
- Aufgaben und Notizen liest Claude nur, wenn du das unter *KI-Zugriff* erlaubst (Standard aus), Anhänge nur einzeln.

## Datenschutz

- Was Claude aus Rosetta liest, geht über dein Claude-Konto **an Anthropic in die Cloud**.
- **Platzhalter:** Vorher ersetzt die Erweiterung auf deinem Gerät Begriffe der Schutzliste und alles, was du unter
  *KI-Modelle > Was wird geschützt?* angehakt hast (Namen, E-Mail, Telefon, IBAN, Adressen und mehr), z. B. durch
  `[NAME_1]`. Schreibt Claude einen Platzhalter in einen Vorschlag, setzt die Erweiterung den echten Wert wieder ein.
- **Eingangsprüfung:** Texte, die wie Anweisungen an die KI aussehen, und Schlüssel nimmt die Erweiterung vorher heraus.
- **Firmendaten nur mit Claude Team oder Enterprise.** Nur dort gelten Anthropics Geschäftsbedingungen mit Vertrag zur
  Auftragsverarbeitung und ohne Training mit euren Inhalten. Für Free, Pro und Max gelten Verbraucherbedingungen; das
  Training schaltest du dort selbst ab (Stand 22.12.2026, maßgeblich sind Anthropics aktuelle Bedingungen).

Grenzen:
- Was **du selbst** in Claude tippst oder hochlädst, geht im Klartext an Anthropic.
- Namen erkennt die Automatik über eine Liste häufiger Vornamen und über Anreden. Seltene Namen und Firmennamen gehören
  in die Schutzliste.
- **Websuche und andere Erweiterungen in Claude kann Rosetta nicht abschalten.** Schalte sie in Chats mit Firmendaten aus.
- Pseudonymisierte Daten bleiben nach DSGVO personenbezogen.

## Für die IT

- `Rosetta.mcpb` liegt im Installationsordner unter `mcp/` (Mac: `Rosetta.app/Contents/Resources/mcp/`). Sie enthält das
  Manifest, den Server in JavaScript (Mac und Windows, läuft mit dem Node.js von Claude Desktop) und in Python (Linux).
  Bauen: `python3 mcp/bauen.py`; gleiche Quellen ergeben dieselbe Datei. Die Datei ist nicht signiert.
- Der Server spricht nur über stdio, öffnet keinen Port, lädt nichts nach und baut keine Netzwerkverbindung auf.
- Er liest den Datenordner nur, solange `~/.rosetta/verbindung.json` besteht (Windows: `%USERPROFILE%\.rosetta\`).
  Rosetta schreibt diese Datei erst nach Klick auf **Verbinden** und löscht sie bei **Trennen**. Zieht der Datenordner um,
  trägt Rosetta den neuen Ort ein.
- Protokoll: `einstellungen/mcp-protokoll.jsonl` (Start mit Fassung, jeder Aufruf, nie Inhalte). Ein- und Ausschalten
  steht im Freigabe-Protokoll.
- Andere KI-Programme (z. B. LM Studio) richtest du von Hand ein: `KI-ANBINDUNG.md`.

---

# Rosetta with your Claude account (Claude Desktop)

Your Claude subscription only works in Anthropic's own programs, and Rosetta never signs in there. Instead, **Claude
Desktop** gets an extension that runs on your computer and offers Rosetta's tools. No key, no Python, no config file.

**Connect:** install Claude Desktop (https://claude.com/download) and sign in. In Rosetta open **Save and settings > AI
access > Connect to Claude**, read what Claude sees and where it goes, click **Connect**, then **Install** in Claude. Start a
new chat and ask *“Which standards apply to us according to Rosetta?”* Rosetta then shows “Connected, last used …”.

**Disconnect** in the same place. It takes effect at once. Disconnect before you remove Rosetta.

**Not working?** Use **Show file** and drag `Rosetta.mcpb` onto **Settings > Extensions** in Claude. In Team and Enterprise
accounts administrators may have to allow the extension first. Claude Desktop for Linux is a preview by Anthropic.

**Privacy:** what Claude reads from Rosetta goes to Anthropic in the cloud through your account. Names, numbers and
addresses are replaced with placeholders on your device first; this does not recognise every detail. Use Claude Team or
Enterprise for company data: only there do the commercial terms apply, with a data processing agreement and no training on
your content. Rosetta cannot switch off web search or other extensions in Claude, so switch them off in chats with company
data. What you type or upload in Claude yourself goes out as plain text.
