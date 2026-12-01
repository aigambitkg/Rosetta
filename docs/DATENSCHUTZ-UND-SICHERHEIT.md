# Datenschutz und Sicherheit

Dieses Dokument richtet sich an Datenschutzbeauftragte, IT-Sicherheit und Nutzerinnen und Nutzer.
Es enthält den Prüfbericht, die Datenübersicht, die technisch-organisatorischen Maßnahmen (TOM)
und eine Vorlage für das Verzeichnis von Verarbeitungstätigkeiten.

## 1. Prüfbericht

**Stand:** Oktober 2026, Cockpit-Version 2026-10-26.5
**Umfang:** gesamtes Repo (Oberfläche `web/cockpit.html`, Mac-App `app/`, Linux-App `linux/`, Startdaten `daten/`,
Dokumentation) sowie das Windows- und das Linux-Paket (Installer, Deinstaller).
**Methode:** Prüfung nach DSGVO (Art. 5, 15–17, 25, 28, 32, 44 ff.) und Enterprise-Sicherheitskriterien
(Netzwerk und Datenabfluss, Code-Ausführung, Einschleusen von Inhalten, Lieferkette, Rechte, Verteilung).
Jede Aussage ist durch automatisierte Code-Scans und Funktionstests belegt.
**Einschränkung:** Die Prüfung wurde nicht von einer unabhängigen Stelle durchgeführt. Sie ersetzt
keine Abnahme durch den Datenschutzbeauftragten oder einen externen Sicherheitstest (siehe Abschnitt 6).

### Befunde und Status

| Nr. | Befund | Schwere | Status |
|---|---|---|---|
| H1 | Links mit gefährlichen Adressarten (`file:`, `ms-msdt:`, `search-ms:` u. a.) waren möglich; in einem importierten Vorlagenpaket hätten sie Programme starten können. Die Mac-App öffnete solche Links ohne Rückfrage. | hoch | **behoben**: gefährliche Adressarten werden beim Anlegen, Importieren und Öffnen gesperrt; die Mac-App öffnet Web- und Mail-Links direkt, andere Programme nur nach Rückfrage, lokale Dateien nie. |
| H2 | Beim Löschen einer Vorlage landete ihre Tabelle (oft mit Personendaten) im Ordner `archiv/`, der von Git erfasst wurde. | hoch | **behoben**: `daten/archiv/*_tabelle.*` ist in `.gitignore`. |
| M1 | Speicherbegrenzung (Art. 5 Abs. 1 e) und Löschung (Art. 17): Das Archiv wuchs unbegrenzt; online blieben bis zu 30 Versionen inklusive Tabellen erhalten. | mittel | **behoben**: Aufbewahrungsfrist für das Archiv (unbegrenzt, 30, 90 Tage, 1 Jahr), „Archiv jetzt leeren“, „Alle Versionen löschen“, „Alle Cockpit-Daten aus diesem Browser entfernen“. |
| M2 | Farbwerte aus importierten Dateien wurden ungeprüft in die Darstellung übernommen (mögliche CSS-Einschleusung). | mittel | **behoben**: nur Farbcodes im Format `#RRGGBB` werden akzeptiert. |
| M3 | Der vollständige Lizenztext der eingebetteten QR-Bibliothek (MIT) fehlte. | mittel | **behoben**: `LICENSES/THIRD-PARTY.md`. |
| M4 | Die Mac-App ist nur lokal signiert (nicht notarisiert), die Windows-Skripte sind nicht signiert. Nutzer müssen Systemwarnungen bestätigen; in streng verwalteten Umgebungen (AppLocker, WDAC, eingeschränkter PowerShell-Sprachmodus) kann die Ausführung blockiert sein. | mittel | **organisatorisch zu lösen**: siehe Abschnitt 5 (Signatur mit Firmenzertifikat, Verteilung über MDM/Intune). |
| N1 | Der Ordner-Befehl der Mac-App nahm beliebige Unterpfade an. | niedrig | **behoben**: nur bekannte Datenordner. |
| N2 | Kopien der Daten im Browser-Speicher (lokale Datei, Windows) werden bei der Deinstallation nicht automatisch entfernt. | niedrig | **behoben** durch Funktion „Alle Cockpit-Daten aus diesem Browser entfernen“; Hinweis im Deinstaller. |
| N4 | Titel mit mehreren Punkten (z. B. „31.10..2026“) ergaben Dateinamen mit „..“, die die Mac-App aus Sicherheitsgründen ohne Meldung nicht speicherte. | niedrig | **behoben**: Dateinamen enthalten nie „..“. |
| N3 | Exporte (CSV, JSON, Textdateien, Sicherungen) und die Zwischenablage können Personendaten enthalten und liegen dann außerhalb des Cockpits. | niedrig | **Hinweis**: siehe Abschnitt 5. |

### Bestandene Prüfpunkte

- Keine Netzwerkzugriffe: keine Schriften, Skripte, Bilder oder Bibliotheken aus dem Internet; keine
  Netzwerk-Schnittstellen im Code (fetch, XHR, WebSocket, Beacon). Nachweis durch Messung: 0 Anfragen.
- Doppelte Sperre: Content Security Policy in `web/cockpit.html` (`connect-src 'none'` u. a.) und
  Blockierung aller http(s)- und WebSocket-Anfragen in der Mac-App und der Linux-App (im echten Betrieb getestet).
- Kein Tracking, keine Telemetrie, keine Update-Abfragen, keine Konten, kein Server.
- Keine Fremdbibliotheken außer der eingebetteten QR-Bibliothek (MIT); keine Paketmanager-Abhängigkeiten.
- Schutz vor Einschleusen von Code (XSS): alle Nutzerdaten werden maskiert oder als reiner Text gesetzt
  (systematischer Scan aller 25 Fundstellen).
- Dateizugriff der Mac-App nur innerhalb des Datenordners; Pfade werden geprüft (keine `..`, nur erlaubte
  Dateitypen je Ordner).
- Keine Administratorrechte nötig (Mac, Windows, Linux); alle Varianten schreiben nur in den Benutzerbereich.
  Unter Linux fragt das System nur dann einmal nach dem Passwort, wenn der Anzeige-Baustein WebKitGTK fehlt.
- Personendaten gehen nie in Vorlagenpakete (keine Tabellen, keine „Meine Angaben“).
- Personenbezogene Dateien sind von Git ausgenommen (Tabellen, archivierte Tabellen, Aufgaben, Protokolle,
  Abwesenheiten mit Vertretungen, Meine Angaben,
  Nutzung, künftige MCP-Zuordnung und -Protokoll, Exporte).
- CSV-Exporte sind gegen Formel-Einschleusung abgesichert.
- KI-Anbindung ist nicht umgesetzt; das Konzept (`docs/MCP-Konzept.md`) legt verbindliche Schutzregeln fest.

## 2. Welche Daten verarbeitet das Cockpit?

| Daten | Personenbezug | Ort (lokale Varianten) |
|---|---|---|
| Tools, Schnellzugriffe, Vorlagen, Prompts, Ausgabeformate | in der Regel keiner | `daten/…` als .json/.md |
| Tabellen je Vorlage | **häufig** (z. B. Namen, Termine, Inhalte von 1:1-Gesprächen) | `daten/tabellen/` |
| Meine Angaben (eigener Name, Telefon, E-Mail) | ja, eigene Daten | `daten/einstellungen/meine-angaben.json` |
| Nutzungszeitpunkte von Vorlagen | gering | `daten/einstellungen/nutzung.json` |
| Aufgaben je Kalenderwoche | gelegentlich (Namen in Aufgaben) | `daten/aufgaben/` |
| Protokolle, Übergaben, Notizen | **häufig** (Teilnehmende, Inhalte) | `daten/protokolle/` |
| Abwesenheiten und Vertretungen | ja (eigene Abwesenheit; Name, Kontakt, Zuständigkeit der Vertretung) | `daten/abwesenheiten/` |
| Archiv gelöschter Vorlagen und Tabellen | wie oben | `daten/archiv/` |
| Vorschläge der KI (bis zur Übernahme) | wie Aufgaben/Protokolle | `daten/vorschlaege/` |
| Läufe ohne Klick (Ergebnis, Werte, angelegte Aufgaben) | wie Aufgaben/Protokolle | `einstellungen/laeufe.json` (letzte 50) |
| KI-Modelle: Einstellungen (an/aus, Modell, lokale Adresse) | keiner | `einstellungen/ki-modelle.json` |
| KI-Protokoll (Zeit, Anbieter, Modell, Ablauf, Zeichenzahl, Ergebnis; keine Inhalte) | gering | `einstellungen/ki-protokoll.jsonl` |
| KI-Freigaben je Bereich und je Anhang | keiner | `einstellungen/ki-zugriff.json`, `einstellungen/anhaenge.json` |

Hinweis KI im Ablauf (Schritt „KI fragen“): Der Text geht nur auf Klick raus. Lokale Modelle (Ollama) bleiben auf dem Gerät.
Anthropic (USA) nur mit Freigabe je Ablauf; dafür AVV/Unternehmensvertrag mit Anthropic prüfen und nur Felder ohne
besondere Kategorien (Art. 9 DSGVO) in solche Schritte schreiben. Der Schlüssel liegt im System-Schlüsselbund.
Rosetta-Chat: Mit „Anthropic“ geht der ganze Gesprächsverlauf an Anthropic, auch alles, was die KI in Tabs liest
(Seitentext, Feldinhalte außer Passwörtern). Für Kundendaten das lokale Modell wählen. Die Freigabe „Chat darf an
Anthropic senden“ steht in `einstellungen/ki-modelle.json` und gilt nur für den Chat. Der Chat selbst wird nicht gespeichert.

Pseudonymisierung (ab 2026-12-01.3, Standard an): Vor jedem Versand an Anthropic (Chat, KI-Schritt, MCP-Server)
ersetzt Rosetta lokal Begriffe der Schutzliste (`ki-modelle.json`, `schutzliste`), „Meine Angaben“, E-Mail-Adressen,
IBANs, Telefonnummern und Namen nach einer Anrede durch Platzhalter. Ab 2026-12-01.4 legt die Person je Kategorie
fest, was geschützt wird (zusätzlich Vor- und Nachnamen, Adressen, Datumsangaben, Beträge, Nummern, sensible Sätze nach
Art. 9 DSGVO) und welche eigenen Vorlagen-Variablen nur als Platzhalter gesendet werden (`ki-modelle.json`, `schutz`). Die Zuordnung liegt nur im Arbeitsspeicher und
wird nie gespeichert oder gesendet; Antworten werden lokal zurückübersetzt. Abschaltbar je Chat, je Ablauf
(`pseudonym: false`) und für den MCP-Server (`mcp_pseudonym: false`). Grenzen: Namen ohne Anrede nur über die
Schutzliste; Fotos und PDFs werden nicht pseudonymisiert (Rückfrage vor dem Senden); was jemand selbst in Claude
Desktop tippt, geht im Klartext. Pseudonymisierte Daten bleiben personenbezogen (Art. 4 Nr. 5 DSGVO), ein AVV mit
dem Anbieter bleibt nötig.
Fotos und PDFs (Stufe C) gehen nur mit, wenn die Person sie im Dateidialog selbst wählt; für Anthropic gilt dieselbe
Freigabe je Ablauf. Beim lokalen Modell liest Rosetta PDFs auf dem Gerät aus. Belege enthalten oft Namen und
Bankdaten: für solche Abläufe das lokale Modell bevorzugen. Das KI-Protokoll nennt nur die Dateiart.

Hinweis KI (MCP): Aufgaben, Protokolle und Anhang-Inhalte sieht eine angeschlossene KI nur nach ausdrücklicher
Freigabe in Rosetta (Standard aus). Text aus Anhängen wird lokal ausgelesen. Ob die Daten danach das Gerät
verlassen, hängt vom angeschlossenen KI-Programm ab (lokales Modell oder Cloud-Abo); bei Cloud-Anbietern AVV prüfen.

Hinweis: Abwesenheitsgründe sind bewusst allgemein gehalten (Urlaub, Fortbildung, Dienstreise, Elternzeit,
Sonstiges). Krankheit oder andere Gesundheitsangaben nicht eintragen (Art. 9 DSGVO); dafür „Sonstiges“ wählen.

Hinweis: Inhalte aus Mitarbeitergesprächen können Beschäftigtendaten im Sinne von § 26 BDSG sein.
Gesundheits- oder andere besondere Kategorien (Art. 9 DSGVO) gehören nicht in Tabellen.

**Online-Variante (Link auf claude.ai):** Daten werden im Claude-Konto bei Anthropic gespeichert,
also bei einem Dienstleister mit Sitz in den USA. Für Personendaten nur mit entsprechendem
Unternehmensvertrag (Auftragsverarbeitung) verwenden. Für Personendaten sind die lokalen Varianten
(Mac-App, Windows-Paket) vorzuziehen.

## 3. Rechte der Betroffenen umsetzen

- **Auskunft (Art. 15):** Tabellen lassen sich als CSV, JSON oder XML herunterladen.
- **Berichtigung (Art. 16):** direkt in der Tabelle.
- **Löschung (Art. 17):** Zeile, Aufgabe, Protokoll oder Abwesenheit löschen (sofort endgültig); Vorlage löschen (landet im Archiv); „Archiv jetzt leeren“
  oder Aufbewahrungsfrist; online zusätzlich „Alle Versionen löschen“; im Browser „Alle Cockpit-Daten
  aus diesem Browser entfernen“. Exporte und Sicherungen außerhalb des Cockpits sind gesondert zu löschen.

## 4. Technisch-organisatorische Maßnahmen (Art. 32)

- Vertraulichkeit: Verarbeitung ausschließlich lokal; keine Übertragung; Netzwerksperre in Oberfläche
  und App; Daten nur im Benutzerprofil; keine Weitergabe in Paketen.
- Integrität: Pfadprüfungen, Maskierung aller Eingaben, gesperrte Adressarten, Formel-Schutz in CSV.
- Verfügbarkeit: jede Änderung sofort als Datei; Archiv für gelöschte Vorlagen; Versionen (online);
  Sicherung als Datei jederzeit.
- Datenminimierung und Speicherbegrenzung: Tabellen standardmäßig nicht in Git; Aufbewahrungsfrist
  für das Archiv; Löschfunktionen.
- Datenschutzfreundliche Voreinstellungen (Art. 25): keine KI, keine Cloud in den lokalen Varianten,
  Tabellen nicht versioniert, Pakete ohne Personendaten.

## 5. Empfehlungen für den Betrieb im Unternehmen

1. **Festplattenverschlüsselung** aktivieren (FileVault auf dem Mac, BitLocker unter Windows).
2. **Verteilung:** Mac-App mit Firmen-Entwicklerzertifikat signieren und notarisieren bzw. Windows-Skripte
   mit Firmen-Codesignatur versehen; zentral über MDM (z. B. Jamf, Intune) verteilen. Dann entfallen
   Systemwarnungen, und die Ausführung ist in verwalteten Umgebungen erlaubt.
3. **Datenordner** nicht in private Cloud-Speicher legen. Wenn ein Netzlaufwerk oder Firmen-Cloud
   genutzt wird, nur mit Zugriffsbeschränkung auf die jeweilige Person.
4. **Git:** Das Repo enthält standardmäßig keine Personendaten. Die Einträge in `.gitignore` nicht entfernen,
   wenn das Repo geteilt wird.
5. **Zwischenablage:** Unter Windows die Synchronisierung des Zwischenablage-Verlaufs über Geräte hinweg
   per Richtlinie deaktivieren, da kopierte Texte Personendaten enthalten können.
6. **Exporte und Sicherungen** wie andere Dateien mit Personendaten behandeln und nach Gebrauch löschen.
7. **Online-Variante** nicht für Personendaten nutzen, solange kein Vertrag zur Auftragsverarbeitung besteht.
8. **Aufbewahrungsfrist** für das Archiv festlegen (z. B. 90 Tage), wenn Tabellen Personendaten enthalten.

## 6. Abnahme durch den Datenschutzbeauftragten / die IT-Sicherheit

- [ ] Netzwerkmitschnitt beim Start und bei der Nutzung zeigt keine Verbindungen (z. B. mit Little Snitch,
      LuLu oder Windows-Ressourcenmonitor).
- [ ] Datenordner liegt im Benutzerprofil, Festplatte ist verschlüsselt.
- [ ] Gefährliche Links werden gesperrt (Test: Schnellzugriff mit `file:///` anlegen → wird abgelehnt).
- [ ] Löschfunktionen geprüft (Zeile, Vorlage, Archiv, Browser-Kopie).
- [ ] `git status` nach Arbeit mit Tabellen zeigt keine Tabellen- oder Archivtabellen-Dateien.
- [ ] Verteilung mit Firmensignatur geklärt (siehe Abschnitt 5, Punkt 2).
- [ ] Eintrag im Verzeichnis von Verarbeitungstätigkeiten (Vorlage unten).

## 7. Vorlage: Verzeichnis von Verarbeitungstätigkeiten (Art. 30)

| Feld | Inhalt (anpassen) |
|---|---|
| Bezeichnung | Cockpit: Vorlagen und Tabellen für wiederkehrende administrative Aufgaben |
| Verantwortlicher | [Unternehmen, Anschrift] |
| Zweck | Erstellung standardisierter Texte (E-Mails, Notizen, Dateinamen, Prompts) |
| Kategorien betroffener Personen | [z. B. Teilnehmende, Kundinnen und Kunden, Beschäftigte] |
| Kategorien von Daten | Namen, Termine, Gesprächsthemen, Kontaktdaten, Abwesenheitszeiträume, Vertretungen [anpassen] |
| Empfänger | keine; Verarbeitung ausschließlich lokal auf dem Endgerät |
| Drittlandübermittlung | keine (lokale Varianten) |
| Löschfristen | Tabellenzeilen nach Zweckerfüllung; Archiv nach [90] Tagen |
| TOM | siehe Abschnitt 4 |
