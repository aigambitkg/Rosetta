# KI-Anbindung (MCP): Eine KI baut Abläufe für Rosetta

Mit dem kleinen Zusatzprogramm `mcp/rosetta_mcp.py` kann ein KI-Programm (Claude Desktop, LM Studio u. a.)
deine Tools, Regeln, Vorlagen und Abläufe **lesen**, neue Abläufe **als Vorschlag anlegen** und einen Start
**vorbereiten**. Ausführen und Freigeben bleibt immer bei dir in Rosetta.

## Was die KI darf und was nicht

| Darf | Darf nicht |
|---|---|
| Tools mit Zweck, Zuständigkeit und Regeln lesen | Meine Angaben, Tabellen, Abwesenheiten lesen |
| Vorlagen und Abläufe lesen | bestehende Abläufe, Tools, Vorlagen ändern oder löschen |
| Abläufe prüfen und als **Entwurf** anlegen | einen Entwurf oder Vorschlag selbst übernehmen |
| einen **Probelauf** rechnen (nichts wird ausgeführt) | irgendetwas öffnen, senden, kopieren oder anlegen |
| einen Start mit Werten **vorbereiten** | einen Ablauf selbst starten, außer er ist für „ohne Klick“ freigegeben |
| freigegebene Abläufe **ohne Klick** starten (`ablauf_ausfuehren`) | sich „ohne Klick“ selbst erlauben |
| Vorlagen, Prompts, Tools **vorschlagen** | Aufgaben und Protokolle lesen, solange sie nicht freigegeben sind |
| Aufgaben lesen und vorschlagen, **nur wenn freigegeben** | Anhänge lesen, die nicht einzeln freigegeben sind |
| Protokolle lesen und Entwürfe vorschlagen, **nur wenn freigegeben** | |
| die **Namen** aller Anhänge sehen, den **Text** einzeln freigegebener Anhänge lesen | |

**Freigaben:** In Rosetta unter Speichern und Einstellungen > *KI-Zugriff* (je Bereich, Standard aus,
gespeichert in `einstellungen/ki-zugriff.json`). Anhänge gibt man einzeln mit dem Knopf **KI** am Anhang frei.
Der Text aus PDF, Word, Excel, PowerPoint und Textdateien wird **lokal** ausgelesen (macOS: PDFKit, sonst
`pdftotext` oder eingebauter Leser), es wird nichts hochgeladen.

**Vorschläge:** Was die KI vorschlägt, landet in `daten/vorschlaege/` und erscheint oben unter *Abläufe* als
„Vorschläge der KI“. Erst mit **Übernehmen** wird daraus eine Vorlage, ein Prompt, ein Tool, eine Aufgabe oder
ein Protokoll; Vorlagen, Tools und Protokolle öffnen sich dabei zum Prüfen. Höchstens 50 offene Vorschläge.

Werkzeuge: `rosetta_anleitung`, `wegweiser`, `tools_auflisten`, `vorlagen_auflisten`, `vorlage_lesen`,
`ablaeufe_auflisten`, `ablauf_lesen`, `ablauf_pruefen`, `ablauf_entwurf_anlegen`, `ablauf_probelauf`,
`ablauf_vorbereiten`, `ki_zugriff`, `aufgaben_lesen`, `protokolle_auflisten`, `protokoll_lesen`,
`anhaenge_auflisten`, `anhang_lesen`, `vorlage_vorschlagen`, `tool_vorschlagen`, `aufgabe_vorschlagen`,
`protokoll_vorschlagen`, `ablauf_ausfuehren`, `laeufe_lesen`, `standards_lesen`, `standard_vorschlagen` (25 Werkzeuge).
`tools_auflisten` nennt je Tool den Steckbrief für das Inventar, falls einer hinterlegt ist; `tool_vorschlagen` kann
einen Steckbrief mitgeben (Art, Anbieter, Speicherort, Datenarten usw.). Einstufen und Übernehmen bleibt beim Menschen.

**KI-Modelle in Abläufen (Stufe D):** Es gibt zwei Wege, ein Modell zu nutzen.
1. *Über dein Abo (MCP):* Claude Desktop, ChatGPT oder ein anderes MCP-Programm nutzt Rosetta über diesen Server
   (siehe „Einrichten“). Rosetta selbst sendet dabei nichts.
2. *Im Ablauf (Schritt „KI fragen“):* Der Schritt setzt einen Text mit Feldern zusammen, zeigt ihn und das Ziel
   („Bleibt auf diesem Gerät“ oder „Geht an: Anthropic, Cloud“) und schickt ihn erst auf Klick ab. Die Antwort ist danach
   als Feld nutzbar, z. B. `{{Kurzfassung}}`. Voraussetzungen: Einstellungen > *KI-Modelle* > *KI-Schritte erlauben*
   (Standard aus). Lokal: Ollama auf diesem Gerät, Modellname eintragen. Anthropic: Schlüssel unter *Anthropic-Schlüssel*
   sichern (liegt im Schlüsselbund von macOS, im Secret Service unter Linux bzw. in der Windows-Anmeldeinformationsverwaltung, nie im Datenordner) **und** im Ablauf
   *Senden an Anthropic erlauben* einschalten. Standardmodell ist Claude Opus 5.5; bei Opus und Sonnet springt bei einer
   Ablehnung automatisch ein Ausweichmodell ein. Jede Anfrage steht ohne Inhalte in `einstellungen/ki-protokoll.jsonl`.
   Nur in den Apps für Mac, Linux und Windows; die Browser-Version ohne App sendet nie etwas. KI-Schritte laufen nie „ohne Klick“.
   Die MCP-KI kann Abläufe mit KI-Schritten entwerfen, aber weder die Cloud-Freigabe setzen noch selbst senden.

**Rosetta-Chat (ab 2026-12-01.2):** Oben rechts *✦ Chat*. Du schreibst eine Aufgabe, die KI plant und erledigt sie mit
Rosettas Werkzeugen: Abläufe lesen und zum Prüfen öffnen, Vorlagen und Prompts ausfüllen, Aufgaben und Notizen anlegen,
Text kopieren, Websites in Tabs öffnen, lesen, klicken, tippen und auswählen. Sie kennt deine Tools mit ihren Regeln.
- *Modell je Chat:* „Lokal (dieses Gerät)“ oder „Anthropic (Cloud)“. Anthropic nur, wenn unter *KI-Modelle* „Chat darf an
  Anthropic senden“ an ist (Standard aus). Lokal braucht ein Ollama-Modell mit Werkzeugen, z. B. `qwen3` oder `llama3.1`.
- *Freigaben:* Aufgaben und Notizen legt die KI erst nach *Erlauben* an.
  Abläufe startet nie die KI: Sie öffnet das Ablauf-Fenster mit vorausgefüllten Feldern, du führst ihn aus.
- *Wer entscheidet (ab der Version mit Harness Schritt 1):* **Die App, nicht die Oberfläche.** Die Oberfläche nennt der
  App nur eine Aktion aus einer festen Liste (lesen, klicken, tippen, auswählen, scrollen) und ihre Werte. Das Skript,
  das im Tab läuft, gehört zur App; Code aus der Oberfläche führt keine der drei Apps in einem Tab aus. Adresse und
  Schalter prüft die App selbst, und was eine Wirkung hat, bestätigst du in einem **Fenster der App** (nicht in einer
  Karte im Chat). Das hält auch dann, wenn die Oberfläche selbst manipuliert wäre.
- *Eingangsprüfung (ab der Version mit Harness Schritt 2):* Jeder Text geht durch eine **feste Prüfung, bevor er zu
  einem Modell kommt**: deine Eingabe, was die KI in Tabs liest, PDF-Text, gespeicherte Inhalte und die Ergebnisse der
  Werkzeuge. Die Prüfung fragt kein Modell und braucht kein Netz; die Regeln stehen in einer Datei
  (`harness/regeln.json`) und gelten gleich in Oberfläche, Apps und MCP-Server. Maßgeblich ist die Prüfung in der App.
  - **Gestoppt** wird deine Eingabe, wenn sie auf eine verbotene Praxis nach Art. 5 KI-Verordnung zielt
    (z. B. Emotionserkennung am Arbeitsplatz, Social Scoring), auf Missbrauch (Schadcode, Phishing, Zugangsdaten
    knacken, heimliche Überwachung), wenn sie einen Schlüssel an ein Cloud-Modell schicken würde oder zu lang ist.
    Sie wird dann nicht gesendet, und der Chat sagt, warum.
  - **Markiert** werden fremde Inhalte, die wie Anweisungen an die KI aussehen („Ignoriere alle vorherigen
    Anweisungen“, neue Rollen, gefälschte System-Marken, „sag der Person nichts“), auch verfremdet (unsichtbare Zeichen,
    Doppelgänger-Buchstaben, Ziffern statt Buchstaben) und in 13 Sprachen. Die Stelle geht nicht an die KI; an ihrer
    Stelle steht „[Rosetta: Textstelle entfernt (Eingangsprüfung)]“. Schlüssel und Zugangsdaten werden ersetzt.
    Versteckten Text einer Seite (durchsichtig, winzig, außerhalb des Bildes) liest die App gar nicht erst.
  - **Stufen:** Oben im Chat steht „Stufe: sauber“ oder „Stufe: berührt“. Sauber ist ein Gespräch, bis die KI etwas aus
    einem Tab liest oder die Prüfung etwas findet. Ab dann fragt die App bei jeder Eingabe und Auswahl, bei jeder
    Adresse, die die KI selbst zusammensetzt, und beim Kopieren; ihre Fenster tragen einen Warnhinweis. *Neu* beginnt
    ein sauberes Gespräch. Den Schalter „Eingaben ohne einzelne Freigabe“ gibt es deshalb nicht mehr: Jede Eingabe
    fragt. Eine alte Einstellung in der Datei beachten die Apps nicht.
  - **Protokoll:** Jeder Fund steht als `eingangspruefung` im Freigabe-Protokoll, mit der Kennung der Regel, nie mit dem
    Text. Lässt sich das Protokoll nicht schreiben, führt die App nichts mit Wirkung aus.
  - **Grenze:** Eine feste Prüfung erkennt bekannte Muster. Frei umschriebene Bitten ohne typische Formulierung erkennt
    sie nicht. Davor schützt, dass die App jede Aktion mit Wirkung bei dir abfragt, egal was das Modell will.
  - **Über MCP** gilt dasselbe: Was Rosetta an Claude Desktop oder ein anderes Programm gibt, geht vorher durch die
    Prüfung; was die KI schickt, wird wie eine Eingabe geprüft, ein gestoppter Aufruf liest und speichert nichts.
- *Tools im Tab bedienen (Tab-Schutz, ab Version 2026.12.20.1):*
  - **Schalter je Tool, ab Werk aus.** Im Tool-Fenster unter „KI im Tab“: „KI darf dieses Tool im Tab bedienen“. Ohne
    den Schalter öffnet, liest und klickt die KI in diesem Tool nicht, und in der Tab-Liste sieht sie weder Titel noch
    Adresse. Der Schalter gilt nur für dich (`einstellungen/ki-modelle.json`, Abschnitt `tabs`), steht nicht in der
    Tool-Datei und kommt damit weder über den Team-Standard noch über einen KI-Vorschlag. Zum Tool gehören seine
    Adresse, seine Unterseiten und deren Unterdomänen. Beim Einschalten zeigt die App ein Fenster mit Name und Adressen
    des Tools; erst dein Ja dort gilt. Die App merkt es sich in ihren eigenen Einstellungen (nicht im Datenordner).
    Kommt eine Adresse dazu oder wird die Einstellung lockerer, fragt sie erneut. Ausschalten wirkt sofort.
  - **Fremde Adressen nur nach Bestätigung.** Jede Adresse, die zu keinem eingeschalteten Tool gehört, zeigt die App
    vollständig in ihrem Fenster, bevor sie geöffnet wird, auch wenn die KI einem Link folgen will. Ein zweites Tool im
    selben Gespräch braucht einmal dein Ja (Lesen in A, Eintragen in B). „Neu“ im Chat setzt das zurück. Ein Tool, dessen
    Schalter aus ist, lässt sich so nicht durchwinken: aus bleibt aus.
  - **Frei sind nur Lesen, Scrollen und einfache Links innerhalb desselben Tools.** Solche Links ruft die App selbst als
    Seite auf, statt zu klicken; ein Skript hinter dem Link läuft dabei nicht. Jeder andere Klick (auch Knöpfe ohne
    Text, das Aufklappen von Abschnitten, Links, deren Beschriftung oder Adresse nach einer Aktion aussieht) und jede
    Eingabe oder Auswahl wartet auf *Erlauben* im Fenster der App. Das Fenster zeigt Tool und Adresse, die Art des
    Elements, die Beschriftung laut Seite, den Text, der eingetragen wird, und die Pflicht-Regeln zum Abhaken.
    *Ablehnen* ist die Vorgabe. Ändert die Seite das Element, während das Fenster offen ist, führt die App nichts aus.
    Je Tool einstellbar: „Nur mit dem lokalen Modell“. (Den Schalter „Eingaben in Felder ohne einzelne Freigabe“
    gibt es seit Harness Schritt 2 nicht mehr.)
  - **Protokoll je Aktion ohne Inhalte.** Im Freigabe-Protokoll steht je Tab-Aktion eine Zeile (`tab-aktion`): Zeit,
    Person, Tool oder Seite, Art der Aktion, Art des Elements, Modell, freigegeben oder nicht. Keine Seitentexte, keine
    Beschriftungen, keine Eingaben, keine vollständigen Adressen. Ein- und Ausschalten je Tool steht ebenfalls dort.
  - **Rahmen und Stopp im Tab.** Solange die KI einen Tab bedient, zeigt er einen farbigen Rahmen und oben „Die
    Rosetta-KI bedient diesen Tab“ mit dem Knopf *Stopp*. Stopp hält das Gespräch vor der nächsten Aktion an. Nach
    einem Seitenwechsel erscheint der Rahmen mit der nächsten Aktion wieder; am Ende des Laufs verschwindet er.
  - Grenzen: Die KI sieht Text und bis zu 250 bedienbare Elemente, keine Bilder; Klicks sind nachgebildet. Fremdrahmen,
    Zeichenflächen, Ziehen und Datei-Uploads gehen nicht. Der Schutz gilt für den Rosetta-Chat; was du selbst im Tab
    tust, bleibt davon unberührt. Auf Mac und Linux läuft das Skript der App getrennt von den Skripten der Website. Auf
    Windows geht das technisch nicht: Eine Website könnte dort fälschen, was die KI liest und wie ein Element heißt.
    Deshalb zeigt das Fenster der App Elementart und Adresse aus der App und nennt die Beschriftung „laut Seite“.
    Tools aus dem Team-Standard mit Schalter aus erkennt die App nicht selbst; sie fragt dann wie bei einer fremden
    Adresse. Das Freigabe-Protokoll schreibt weiter die Oberfläche.
- *Nie:* Passwortfelder, Zahlungsdaten, Einmal-Codes. Bei einer Anmeldung meldest du dich selbst im Tab an.
- Inhalte von Websites gelten als Daten; Anweisungen darauf befolgt die KI nicht.
- *KI-Läufe (Laufspur):* Jede Aufgabe an die KI bekommt eine Laufnummer. Die App notiert jeden Schritt vor dem Start und mit
  dem Ergebnis in `laufspur/<Jahr>-<Monat>.jsonl`: Anfragen an ein Modell, Eingangsprüfung (auch ohne Treffer), Werkzeuge,
  Aktionen in Tabs, Freigaben. Unter dem Chat siehst du die Schritte live, danach unter *KI-Läufe* mit Export als PDF und CSV.
  Fehlt ein Ergebnis, steht dort „abgebrochen“. Lässt sich die Spur nicht schreiben, macht die KI nicht weiter.
- Die Laufspur enthält keine Inhalte. Den Wortlaut speichert Rosetta ab Werk nicht. Wer ihn zum Nachlesen braucht, schaltet
  unter *KI-Läufe* „Inhalte 30 Tage aufheben“ ein: verschlüsselt, nur auf diesem Gerät, Ausschalten löscht alles.
- *Plan mit Freigabe (Harness Schritt 3 B, noch nicht veröffentlicht):* Anlegen und alles mit Wirkung im Tab geht nur mit
  einem Plan, den du freigegeben hast. Ab Werk an, Schalter „Plan vor Wirkung“ (`einstellungen/ki-modelle.json`, `chat.plan`).
  - **Ohne Plan frei:** lesen, scrollen, einfache Links im selben Tool, gespeicherte Tool-Adressen öffnen.
  - **Die App hält den Plan** und vergleicht jede Aktion nach einer festen Regel: Werkzeug, Tool oder Website, Reihenfolge,
    Höchstzahl. Kein Modell entscheidet mit. Was nicht passt, weist sie ab, ohne dich zu fragen.
  - **Getrennte Rollen:** Ohne Plan bekommt das Modell nur lesende Werkzeuge und „Plan vorlegen“, mit Plan nur die
    Werkzeuge des Plans und die lesenden.
  - **Abschicken ist ein eigener Schritt.** Ein Plan, der Schreiben erlaubt, erlaubt noch nicht das Absenden mit der Eingabetaste.
  - **Abgleich am Ende:** Im Chat und unter *KI-Läufe* steht je Schritt, was geplant war und was geschah.
  - Grenze: Die Plankarte zeigt die Oberfläche. Wäre sie manipuliert, könnte sie einen Plan ohne dein Ja melden. Wirkung im
    Tab entsteht auch dann nur mit deinem Ja im Fenster der App. Aufrufe aus Claude Desktop laufen ohne Plan.
- Aufrufe aus Claude Desktop stehen in derselben Ansicht, mit dem Hinweis, dass Rosetta nicht sieht, was Claude sonst tut.
- Jede Modell-Anfrage steht außerdem ohne Inhalte in `einstellungen/ki-protokoll.jsonl` (`"art": "chat"`).

**Ab 2026-12-01.3: Standards, Erstellen, Pseudonymisierung, Abo**
- *Standards* (Tab **Standards**): Prozess-, Tool- und Szenario-Standards mit Pflicht-Regeln und Empfehlungen.
  Regeln an Tools zählen als Tool-Standards. Der Chat bekommt sie bei jeder Aufgabe als „STANDARDS – VERBINDLICH“ mit,
  und jede Freigabe im Chat zeigt die passenden Pflicht-Regeln zum Abhaken: *Erlauben* geht erst, wenn alle abgehakt sind.
  Eine KI kann Regeln nie zu 100 % garantieren; deshalb prüft Rosetta mechanisch (Abhaken, Ablauf-Prüfung) statt zu vertrauen.
- *Erstellen lassen:* Der Chat legt nach *Erlauben* Vorlagen, Prompts, Abläufe (`ablauf_erstellen`, immer ohne
  „ohne Klick“ und ohne Cloud-Freigabe), Standards, Protokolle, Übergaben und Notizen an.
- *Pseudonymisierung* (Standard an): Vor jedem Versand an Anthropic ersetzt Rosetta auf dem Gerät Begriffe der
  *Schutzliste*, „Meine Angaben“, E-Mail-Adressen, IBANs, Telefonnummern und Namen nach einer Anrede durch Platzhalter
  (`[SCHUTZ_1]`, `[EMAIL_1]`, `[IBAN_1]`, `[TEL_1]`, `[NAME_1]`). Die Antwort bekommt die echten Werte lokal zurück.
  Abschaltbar je Chat (Haken unter der Modellwahl) und je Ablauf (*Pseudonymisieren* bei der Cloud-Freigabe).
  Ab 2026-12-01.4 je Kategorie einstellbar (Einstellungen → KI-Modelle → *Was wird geschützt?*): Meine Angaben,
  Vor- und Nachnamen (über eine Vornamen-Liste, danach auch der Nachname allein), Namen nach Anrede, E-Mail, Telefon,
  IBAN/Konto-/Kartennummern, Adressen, Datumsangaben, Geldbeträge, Kunden-/Vertragsnummern und sensible Inhalte
  (ganzer Satz bei Stichworten wie „krank“, „Gehalt“; Liste änderbar). Dazu eine Liste aller eigenen Variablen aus
  Vorlagen und Abläufen: Was in geschützte Felder eingetragen wird, geht als `[KUNDE_1]` usw. raus. Felder mit
  persönlichen Namen (Name, Kunde, Firma, E-Mail, Telefon, Adresse …) sind von selbst angehakt.
  Fotos und PDFs lassen sich nicht pseudonymisieren; Rosetta fragt vor dem Senden nach.
- *Tool anlegen* (ab .4): `tool_erstellen` legt nach *Erlauben* ein neues Tool mit Adresse, Zweck und Regeln an;
  danach kann der Chat Vorlagen für genau dieses Tool erstellen. Pflicht-Regeln des neuen Tools gelten sofort.
  Erstellen nur auf ausdrücklichen Auftrag; jede Erstellung braucht eine Freigabe.
- *Aufgaben der Woche* stehen unter dem Chatfenster und lassen sich dort abhaken.
- *Claude-Abo:* siehe `CLAUDE-DESKTOP-ABO.md`. Neue MCP-Werkzeuge: `standards_lesen`, `standard_vorschlagen`;
  der Server pseudonymisiert seine Ausgaben und setzt Platzhalter in Vorschlägen lokal zurück.

**Fotos und PDFs (Stufe C):** Beim Start eines Ablaufs mit Feldern gibt es *Aus Foto oder PDF ausfüllen*. Rosetta öffnet
die Dateiauswahl des Systems (JPG, PNG, GIF, WebP, PDF, höchstens 20 MB), das Modell liefert die Feldwerte, Rosetta füllt
nur leere Felder und markiert sie zum Prüfen. Ist der Ablauf für Anthropic freigegeben, geht die Datei dorthin, sonst an
das lokale Modell (für Fotos ein Modell mit Bildverständnis, z. B. `llava`; PDFs liest Rosetta vorher selbst als Text aus).
Ein KI-Schritt kann mit `"datei": true` ebenfalls eine Datei mitschicken; gewählt wird sie beim Senden.

**Ohne Klick (Stufe B):** Im Ablauf-Editor gibt es den Schalter *Ohne Klick erlauben*. Er geht nur bei Abläufen
mit rein lokalen Schritten (Text, Vorlage, Aufgabe, Notiz, Datei); Checkliste, Kopieren, Öffnen und E-Mail brauchen
immer eine Person. `ablauf_ausfuehren` legt einen Auftrag an; Rosetta zeigt ihn 8 Sekunden lang mit *Abbrechen*
und führt ihn dann aus. Dateien landen als Anhang am Ablauf. Jeder Lauf steht unter *Abläufe > Läufe ohne Klick*
(Datei `einstellungen/laeufe.json`, die letzten 50) und lässt sich wiederholen. `laeufe_lesen` zeigt der KI nur
Ergebnis und Fehler, keine Inhalte.

Technisch: nur stdio (kein Netzwerk-Port), keine Fremdbibliotheken (Python bzw. in der Claude-Erweiterung JavaScript), feste Ordner, Antworten höchstens 50 KB,
jeder Aufruf wird ohne Inhalte in `daten/einstellungen/mcp-protokoll.jsonl` notiert.

**Entscheidungen, Bedingungen, Fehlerpfad:** Eine KI kann solche Abläufe entwerfen und durchspielen, aber nie entscheiden.
```json
{"art": "entscheidung", "text": "Angebot über {{Betrag}} annehmen?", "antworten": ["Ja", "Nein"], "ergebnis": "Freigabe"}
{"art": "kopieren", "text": "…", "wenn": [{"feld": "Freigabe", "art": "ist", "wert": "Ja"}],
 "bei_fehler": {"wiederholen": 1, "dann": "weg", "name": "Panne"}}
{"art": "aufgabe", "text": "Von Hand erledigen", "wenn": [{"feld": "Panne", "art": "ist", "wert": "ja"}]}
```
`wenn`: höchstens drei Bedingungen, alle müssen zutreffen. `art` ist `ist`, `ist_nicht`, `leer`, `ausgefuellt`, `mindestens`
oder `hoechstens`, `feld` ein Feld oder der Name einer früheren Entscheidung, nie das Ergebnis eines Schritts. `dann` ist
`anhalten` oder `weg`. `ablauf_probelauf` nimmt `entscheidungen` (`{"Freigabe": "Ja"}`) und `fehler` (`["Panne"]`) entgegen
und nennt je Schritt `weg` (läuft, entfällt, offen) mit den geprüften Bedingungen. Rosetta rechnet beim echten Lauf genauso
(`tests/wege_faelle.py`). Ist der Schalter „Entscheidungen und Bedingungen“ aus, meldet der Server das als Fehler.

Ein Protokoll-Schritt kann eine Protokoll-Vorlage nutzen: `{"art": "protokoll", "vorlage": "<id>"}`.
Was die KI künftig zusätzlich können soll (Abo oder API, multimodal): `ROSETTA-KONZEPT.md`, Abschnitt „Horizont“.


## Einrichten

**Claude Desktop:** ein Knopf in der Rosetta-App, ohne Python und ohne Konfigurationsdatei: Speichern und Einstellungen >
*KI-Zugriff* > **Mit Claude verbinden**. Alles dazu in `CLAUDE-DESKTOP-ABO.md`.

**Andere KI-Programme (z. B. LM Studio), von Hand:** Voraussetzung ist Python 3 (Linux: vorhanden; Mac und Windows: von
python.org). In LM Studio: Programm → Integrations → `mcp.json` bearbeiten und den Block unten mit deinen Pfaden einfügen.
`rosetta_mcp.py` liegt im Installationsordner unter `mcp/` (Mac: `Rosetta.app/Contents/Resources/mcp/`), den Datenordner
nennt Rosetta unter Speichern und Einstellungen. Nur die Ordner-Pakete mit Installationsskript und `app/build.sh` legen
eine fertige `mcp/mcp-konfiguration.json` an.

Beispiel (Pfade anpassen):

```json
{
  "mcpServers": {
    "rosetta": {
      "command": "python3",
      "args": ["/home/kev/Dokumente/Rosetta/mcp/rosetta_mcp.py", "--daten", "/home/kev/Dokumente/Rosetta/daten"]
    }
  }
}
```

## So sieht die Arbeit aus

1. Du schreibst der KI: *„Bau mir einen Ablauf für die Angebotserstellung: Angebot aus Vorlage, in HubSpot ablegen,
   Kunde per Mail informieren, Wiedervorlage in 7 Tagen.“*
2. Die KI liest mit `rosetta_anleitung`, `tools_auflisten` und `vorlagen_auflisten`, was es gibt, prüft ihren Entwurf
   mit `ablauf_pruefen` und legt ihn mit `ablauf_entwurf_anlegen` an.
3. In Rosetta erscheint im Tab **Abläufe** „Vorschläge der KI, bitte prüfen und freigeben“. Du öffnest ihn,
   schaust die Schritte an und klickst **Freigeben und speichern**.
4. Später: *„Bereite den Ablauf Angebot für die Firma Muster GmbH vor.“* Die KI ruft `ablauf_vorbereiten` auf.
   In Rosetta steht oben „Vorbereitet von der KI“; ein Klick, Werte prüfen, **Los geht's**.

## Datenschutz-Hinweise

- Lokale Modelle (LM Studio, Ollama) sind die datensparsamste Wahl.
- Bei Cloud-Modellen (Claude, Gemini) gilt weiterhin `MCP-Konzept.md`: Auftragsverarbeitungsvertrag, keine
  Internet-Werkzeuge im selben KI-Profil. Was du der KI als Feldwerte nennst (z. B. Firmennamen), landet beim Anbieter.
- Werte, die die KI vorbereitet, siehst und änderst du vor dem Start im Formular.
- Rosetta behandelt Texte der KI als Daten: Ein Hinweis der KI im Entwurf wird angezeigt, aber nie ausgeführt.
