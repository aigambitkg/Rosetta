# Rosetta mit deinem Claude-Abo (Claude Desktop)

Dein Claude-Abo (Pro, Max, Team) gilt nur in Anthropics eigenen Programmen. Rosetta kann es deshalb nicht direkt
einbinden. Der Weg: **Claude Desktop** bekommt Rosettas Werkzeuge über den lokalen MCP-Server. Du chattest in
Claude Desktop mit deinem Abo, und Claude arbeitet mit deinen Standards, Vorlagen, Abläufen und Aufgaben.

Der Rosetta-Chat in der App bleibt daneben bestehen (lokales Modell oder Anthropic mit API-Schlüssel).

## Einrichten (einmalig, etwa 3 Minuten)

1. **Claude Desktop installieren** (claude.ai/download) und mit deinem Abo anmelden.
2. **Konfiguration holen.** Rosetta legt sie beim Bauen bzw. Installieren an:
   - Mac: `~/Projekte/Rosetta/rosetta-app/mcp/mcp-konfiguration.json` (nach `bash app/build.sh`)
   - Linux/Windows: `mcp/mcp-konfiguration.json` im Installationsordner
3. In Claude Desktop: **Einstellungen → Entwickler → Konfiguration bearbeiten**. Es öffnet sich
   `claude_desktop_config.json`. Den Block `"rosetta": { … }` aus Schritt 2 unter `"mcpServers"` einfügen.
   Ist die Datei leer, den ganzen Inhalt aus Schritt 2 übernehmen.
4. Claude Desktop **ganz beenden und neu starten**. Unten im Eingabefeld erscheint das Werkzeug-Symbol mit „rosetta“.
5. Probe: *„Lies meine Standards in Rosetta.“* Claude ruft `standards_lesen` auf. Beim ersten Mal fragt Claude Desktop,
   ob das Werkzeug benutzt werden darf; „Immer erlauben“ ist für die lesenden Werkzeuge in Ordnung.

Beispiel Mac (Pfade aus deiner Datei nehmen):

```json
{
  "mcpServers": {
    "rosetta": {
      "command": "/usr/bin/python3",
      "args": ["/Users/kev/Projekte/Rosetta/rosetta-app/mcp/rosetta_mcp.py", "--daten", "/Users/kev/Projekte/Rosetta/rosetta-app/daten"]
    }
  }
}
```

## Was Claude damit kann

- **Standards lesen und einhalten:** `standards_lesen` liefert Prozess-, Tool- und Szenario-Standards mit Pflicht-Regeln.
  Der Server sagt Claude bei jedem Start, dass Pflicht-Regeln immer gelten.
- **Erstellen lassen:** Vorlagen, Prompts, Protokolle, Tools, Aufgaben, Standards (`standard_vorschlagen`) und Abläufe.
  Alles landet als **Vorschlag** in Rosetta (Tab Abläufe, „Vorschläge der KI“). Erst wenn du übernimmst, gilt es.
- **Abläufe vorbereiten:** Claude füllt einen Ablauf vor, du prüfst und startest ihn in Rosetta.
- Aufgaben und Protokolle liest Claude nur, wenn du das in Rosetta unter *KI-Zugriff* erlaubt hast (Standard aus).

## Datenschutz: Pseudonymisierung

Alles, was der Server an Claude zurückgibt, wird **auf deinem Gerät pseudonymisiert**, bevor es an Anthropic geht:
Begriffe der Schutzliste und alles, was du unter Einstellungen → KI-Modelle → *Was wird geschützt?* angehakt hast
(Namen, E-Mail, Telefon, IBAN, Adressen … und deine geschützten Vorlagen-Variablen), werden zu Platzhaltern wie
`[SCHUTZ_1]`, `[EMAIL_1]`, `[NAME_1]`, `[KUNDE_1]`. Schreibt Claude diese Platzhalter in einen Vorschlag, setzt der Server lokal die echten Werte wieder ein.
In Rosetta siehst du also echte Namen, bei Anthropic kommen nur Platzhalter an.

Grenzen, ehrlich:
- Was **du selbst** in Claude Desktop tippst, geht im Klartext an Anthropic. Der Server kann nur schützen, was er ausgibt.
- Namen erkennt die Automatik über eine Liste häufiger Vornamen und über Anreden. Seltene Namen und Firmennamen
  gehören in die Schutzliste.
- Abschalten (nur bewusst): in Rosetta unter *Was wird geschützt?* „Auch für Claude Desktop (MCP)“ ausschalten.
- Pseudonymisierte Daten bleiben nach DSGVO personenbezogen. Für Firmendaten ist ein Team- oder Enterprise-Abo mit
  Auftragsverarbeitungsvertrag nötig.
