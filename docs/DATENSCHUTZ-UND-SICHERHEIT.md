# Datenschutz und Sicherheit

Dieses Dokument richtet sich an Datenschutzbeauftragte, IT-Sicherheit und Nutzerinnen und Nutzer.
Es enthält den Prüfbericht, die Datenübersicht, die technisch-organisatorischen Maßnahmen (TOM)
und eine Vorlage für das Verzeichnis von Verarbeitungstätigkeiten.

## 1. Prüfbericht

**Stand:** Prüfung Oktober 2026 (Cockpit-Version 2026-10-26.5), fortgeschrieben am 04.12.2026 für Rosetta 2026.12.04.1 und am 05.12.2026 für die automatischen Updates (Befund U1, vor der Umsetzung eingetragen).
Die Befunde H1 bis N4 stammen aus der Prüfung von Oktober 2026 und gelten in Rosetta unverändert als behoben.
Neue Funktionen seitdem (KI, Team-Standard, Freigabe-Protokoll) sind in den Abschnitten 2, 4, 6 und 7 ergänzt.
Änderungen mit neuem Datenfluss werden ab jetzt hier eingetragen, bevor sie umgesetzt werden ([`ENTWICKLUNGSPROZESS.md`](ENTWICKLUNGSPROZESS.md)).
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
| H3 | Das Freigabe-Protokoll war nur verkettet: Wer die Datei ändern konnte, konnte die Kette neu berechnen. Der Name im Eintrag stammte aus „Meine Angaben“. Abgeschnittene oder gelöschte Protokolle fielen nicht auf. | hoch | **gemindert**: persönliche Signatur je Eintrag (ECDSA P-256), bestätigte Schlüssel-Codes im Team, Wasserstand, gegenseitige Gegenzeichnung. **Restrisiko:** Der Schlüssel liegt als Datei im Datenordner; wer als diese Person angemeldet ist oder ihren Ordner lesen kann, kann in ihrem Namen signieren. Schlüsselbund des Betriebssystems und Firmenanmeldung (SSO) sind geplant. |
| H4 | Pflicht-Regeln aus Standards und Tools griffen in einem Lauf nur, wenn der Ablauf einen Checklisten-Schritt hatte; Regeln waren reiner Text; Änderungen an Regeln standen nicht im Protokoll. | hoch | **behoben**: Pflicht-Regeln kommen in jeden Lauf, Regeln können eine Prüfung tragen, die Rosetta selbst ausführt, Regeländerungen werden protokolliert. |
| M1 | Speicherbegrenzung (Art. 5 Abs. 1 e) und Löschung (Art. 17): Das Archiv wuchs unbegrenzt; online blieben bis zu 30 Versionen inklusive Tabellen erhalten. | mittel | **behoben**: Aufbewahrungsfrist für das Archiv (unbegrenzt, 30, 90 Tage, 1 Jahr), „Archiv jetzt leeren“, „Alle Versionen löschen“, „Alle Cockpit-Daten aus diesem Browser entfernen“. |
| M2 | Farbwerte aus importierten Dateien wurden ungeprüft in die Darstellung übernommen (mögliche CSS-Einschleusung). | mittel | **behoben**: nur Farbcodes im Format `#RRGGBB` werden akzeptiert. |
| M3 | Der vollständige Lizenztext der eingebetteten QR-Bibliothek (MIT) fehlte. | mittel | **behoben**: `LICENSES/THIRD-PARTY.md`. |
| M4 | Die Mac-App ist nur lokal signiert (nicht notarisiert), die Windows-Skripte sind nicht signiert. Nutzer müssen Systemwarnungen bestätigen; in streng verwalteten Umgebungen (AppLocker, WDAC, eingeschränkter PowerShell-Sprachmodus) kann die Ausführung blockiert sein. | mittel | **organisatorisch zu lösen**: siehe Abschnitt 5 (Signatur mit Firmenzertifikat, Verteilung über MDM/Intune). |
| N1 | Der Ordner-Befehl der Mac-App nahm beliebige Unterpfade an. | niedrig | **behoben**: nur bekannte Datenordner. |
| N2 | Kopien der Daten im Browser-Speicher (lokale Datei, Windows) werden bei der Deinstallation nicht automatisch entfernt. | niedrig | **behoben** durch Funktion „Alle Cockpit-Daten aus diesem Browser entfernen“; Hinweis im Deinstaller. |
| N4 | Titel mit mehreren Punkten (z. B. „31.10..2026“) ergaben Dateinamen mit „..“, die die Mac-App aus Sicherheitsgründen ohne Meldung nicht speicherte. | niedrig | **behoben**: Dateinamen enthalten nie „..“. |
| M5 | Der Datenordner lag auf Mac und Windows unter „Dokumente“. Diesen Ordner gleichen OneDrive (Windows-Sicherung) und iCloud („Schreibtisch und Dokumente“) oft ohne Wissen der Person mit der Cloud ab; Rosetta selbst sendete nichts, die Daten waren trotzdem dort. | mittel | **behoben**: neue Installationen nutzen einen Ordner im Benutzerprofil außerhalb von „Dokumente“. Rosetta erkennt abgeglichene Ordner, zeigt das auf Startseite und Kopfzeile und bietet einen geprüften Umzug an (jede Datei wird verglichen, der alte Ordner nur nach Rückfrage gelöscht). Bewusst beibehaltener Abgleich wird gespeichert und protokolliert. **Restrisiko:** Erkennung über Pfad und Systemangaben; ein Netzlaufwerk mit eigener Sicherung erkennt Rosetta nicht. |
| U1 | **Neu, vor der Umsetzung eingetragen (05.12.2026): automatische Updates.** Neuer Datenfluss nach außen (Abfrage bei GitHub) und Code aus dem Internet (Installer). Risiken: Abfrage ohne Wissen der Person; untergeschobene oder alte Version; fremde Download-Quelle; Installation ohne Zustimmung. | hoch | **gemindert**: aus, bis die Person einschaltet (einmalige Frage mit Klartext, was gesendet wird); höchstens einmal am Tag eine Anfrage an GitHub ohne Cookies, Version oder Kennung; Update-Datei mit eigenem Rosetta-Schlüssel signiert (ECDSA P-256, öffentlicher Schlüssel in der App), nur höhere Versionen, nur Dateien aus github.com/aigambitkg/Rosetta (auch nach Weiterleitungen), Größe und SHA-256 vor dem Start geprüft; Installation nur nach Klick und Bestätigung, Eintrag im Freigabe-Protokoll; IT kann abschalten (`ROSETTA_UPDATES=aus`, Windows-Richtlinie, Mac-Profil). **Restrisiko:** Wer den privaten Update-Schlüssel stiehlt und zugleich das GitHub-Konto übernimmt, könnte eine signierte Version verteilen; der Schlüssel liegt nur auf dem Rechner, der Releases anlegt (später Schlüsselbund). GitHub (Microsoft, USA) sieht IP-Adresse und Uhrzeit der Abfrage. Ohne Code-Signatur des Betriebssystems ersetzt die eigene Signatur die Herkunftsprüfung; signierte Installer folgen. |
| S1 | **Neu, vor der Umsetzung eingetragen (05.12.2026): Bestätigung über das Firmenkonto (SSO).** Neue Verbindung zu einem weiteren Dienst (Anmeldedienst der Firma), diesmal mit Name und Adresse der Person. Risiken: Verbindung ohne Wissen der Person; gefälschte oder fremde Bestätigung; abgefangene Rückgabe auf dem Rechner; Anmelde-Token bleibt liegen; Rosetta wird ohne Anmeldedienst unbenutzbar. | hoch | **gemindert**: aus ab Werk und unsichtbar ohne hinterlegten Anmeldedienst; Verbindung nur nach Klick, im Standard-Browser (Rosetta sieht kein Passwort); OpenID Connect mit PKCE, Rückgabe nur an 127.0.0.1 mit Einmal-Kennung; angefragt wird nur `openid profile email`; die Bestätigung ist über die Prüfsumme an den persönlichen Protokoll-Schlüssel gebunden und wird in der Oberfläche geprüft (Signatur, Aussteller, Client, Zeit, Domain); kein Token außer der signierten Bestätigung im Freigabe-Protokoll, kein Passwort, kein Dauer-Token; im Team zählt eine Bestätigung erst, nachdem die gestaltende Person den Schlüssel beim Anmeldedienst gegengeprüft hat; App-Registrierung gehört der Firma, AI-Gambit ist nicht beteiligt; IT kann abschalten (Richtlinie `Sso` = `aus`); Rosetta bleibt ohne Anmeldedienst voll nutzbar. **Restrisiko:** Der Anmeldedienst (z. B. Microsoft, Google) sieht, dass und wann sich die Person für Rosetta anmeldet. Name, Adresse und Konto-Kennung stehen dauerhaft im Freigabe-Protokoll und im geteilten Team-Ordner. Wer das Firmenkonto einer Person übernimmt, kann sich mit einem eigenen Schlüssel bestätigen lassen. Noch nicht gegen echte Entra-ID- und Google-Mandanten geprüft. |
| L1 | **Neu (18.12.2026): Lebende Regeln.** Kein neuer Datenfluss nach außen. Neu gespeichert: Name der verantwortlichen Person je Standard (im Standard, bei Team-Standards im Team-Ordner); Einträge „Gelesen und verstanden“ und „Notfall-Weiter“ im Freigabe-Protokoll der jeweiligen Person. Risiken: Kenntnisnahmen und Notfall-Weiter lassen sich je Person auswerten (Verhaltenskontrolle); eine veraltete Kopie des Team-Standards bleibt unbemerkt; freier Text im Protokoll. | mittel | **gemindert**: Die Übersicht für die Leitung und ihr PDF zeigen nur den Anteil der Kenntnisnahmen; die Liste der Offenen sieht nur die gestaltende Person auf Klick, mit Hinweis auf den Betriebsrat. Das Notfall-Weiter trägt einen Grund aus einer festen Auswahl, keinen freien Text. Das Frische-Siegel ist mit dem Team-Schlüssel signiert; ein älterer Stand als der zuletzt geprüfte wird nicht übernommen. Alles abschaltbar (`LIVE_SWITCH`). |
| W1 | **Neu, vor der Umsetzung eingetragen (01.01.2027): Wissensbasis (Harness Phase 4, Schritt A).** Neuer Speicherort, kein neuer Datenfluss nach außen. Risiken: Aufgenommene Dateien können personenbezogene Daten enthalten, die dann dauerhaft und durchsuchbar im Datenordner liegen; veraltetes Wissen wird für gültig gehalten; eine aufgenommene Datei enthält Text, der eine KI lenken soll; die Oberfläche schreibt in einen neuen Ordner; Dateien werden mit eigenem Code gelesen (PDF, Office). | hoch | **gemindert**: Jeder Eintrag ist eine lesbare Textdatei mit Dateikopf (verantwortliche Person, Stand, nächste Prüfung, Status); neu Aufgenommenes ist Entwurf, bis eine Person es gültig setzt; Ausgelaufenes erscheint in der Suche nur getrennt. Aufnehmen speichert erst nach Durchsicht und Klick, und nur den Text mit Prüfwert, nicht die Datei. Die KI und die Claude-Verbindung lesen den Ordner in diesem Schritt nicht. Die App nimmt nur Namen `<kennung>.md` im Ordner `wissen/` an, keine Verweise, keine Unterordner (gleiche Fälle gegen Python, C# und Swift). Der Leser läuft in der Oberfläche hinter der Netzwerksperre, führt nichts aus und antwortet bei kaputten Dateien mit einem Hinweis (300 beschädigte Fassungen im Test). Das Freigabe-Protokoll nennt Titel, Kennung und Prüfwert, nie den Wortlaut. **Restrisiko:** Der Titel eines Eintrags steht im Freigabe-Protokoll; wer dort nichts Vertrauliches will, wählt neutrale Titel. Was eine Person aufnimmt, prüft Rosetta nicht auf Personenbezug: Löschfristen für Einträge legt die verantwortliche Person über „Nächste Prüfung“ fest. Gelöschte Einträge liegen bis zur Aufräumfrist im Ordner `archiv/`. |
| K1 | **Neu, vor der Umsetzung eingetragen (24.12.2026): Laufspur der KI (Harness Schritt 3 A).** Neuer Speicherort, kein neuer Datenfluss nach außen. Bisher war ein KI-Lauf nur in Teilen nachvollziehbar: keine gemeinsame Nummer, lesende Werkzeuge ohne Zeile, drei getrennte Protokolle. Risiken der Neuerung: Die Spur zeigt, wann eine Person mit der KI arbeitet (Verhaltenskontrolle); Inhalte könnten in die Spur geraten; eine lückenhafte Spur täuscht Vollständigkeit vor; gespeicherte Gesprächsinhalte bleiben liegen. | hoch | **gemindert**: Die App schreibt die Spur, nicht die Oberfläche; was nur die Oberfläche weiß, ist so gekennzeichnet. Jede Zeile trägt nur Felder aus einer festen Liste (Kennungen, Zahlen, Ergebnis), nie Texte. Lässt sich die Spur nicht schreiben, hält der Lauf an. Zeilen sind verkettet, der letzte Wert je Lauf steht signiert im Freigabe-Protokoll. Aufbewahrung 12 Monate, einstellbar. Sammeln im Team nur mit eigenem Schalter (ab Werk aus) und Hinweis auf den Betriebsrat. Inhalte nur mit Schalter (ab Werk aus), verschlüsselt, nur auf diesem Gerät, nach 30 Tagen gelöscht. **Restrisiko:** Wer als diese Person angemeldet ist, kann Dateien löschen oder die jüngsten Zeilen neu schreiben; das fällt über das Freigabe-Protokoll auf, ist aber nicht verhinderbar. |
| K2 | **Neu, vor der Umsetzung eingetragen (26.12.2026): Plan mit Freigabe (Harness Schritt 3 B).** Kein neuer Datenfluss nach außen, kein neuer Speicherort. Bisher entschied die KI von Schritt zu Schritt; die Person sah jede Bestätigung einzeln, aber nicht das Ganze. Risiken der Neuerung: Eine Planfreigabe könnte wie eine Vollmacht wirken und einzelne Bestätigungen ersetzen; die KI könnte etwas anderes tun als geplant; fremde Inhalte könnten den Plan beeinflussen; der Wortlaut eines Plans enthält Kundendaten; viele Fragen ermüden. | hoch | **gemindert**: Etwas anlegen oder in einem Tab auslösen geht nur mit einem freigegebenen Plan. Die App hält den Plan und gleicht jede Aktion nach einer festen Regel ab (Werkzeug, Tool oder Website, Reihenfolge, Höchstzahl), ohne ein Modell zu fragen. Schreiben und Abschicken sind getrennte Schritte. Außerhalb des Plans wird abgewiesen, nicht gefragt. **Der Plan ersetzt keine Bestätigung:** Jede Eingabe und jeder Klick mit Wirkung wird weiter einzeln im Fenster der App bestätigt. Ein Plan gilt für eine Aufgabe und endet mit ihr. Ein geänderter Plan zeigt den Unterschied und braucht ein neues Ja. Haltepunkte und Grenzen (Anfragen, Werkzeuge, Freigaben, Dauer) fragt die App in ihrem eigenen Fenster. Hat die KI vorher fremde Inhalte gelesen, steht eine Warnung am Plan. In der Laufspur stehen nur Werkzeug, Tool oder Website, Höchstzahl und Ergebnis; der Wortlaut des Plans nur mit dem Schalter für Inhalte. **Restrisiko:** Die Plankarte zeigt die Oberfläche. Wer die Oberfläche übernimmt, könnte einen Plan ohne Ja der Person melden; Wirkung im Tab entsteht auch dann nur mit dem Ja im Fenster der App. Ob ein Klick innerhalb eines Plan-Schritts der richtige ist, prüft die Person im Fenster, nicht die App. Der Schalter „Plan vor Wirkung“ lässt sich ausschalten; dann gelten die einzelnen Freigaben wie zuvor. |
| K3 | **Neu, vor der Umsetzung eingetragen (27.12.2026): Abläufe mit Entscheidungen (Harness Schritt 3 C).** Kein neuer Datenfluss nach außen. Bisher lief ein Ablauf immer gleich; abweichende Fälle hat die Person im Kopf entschieden, ohne Spur. Risiken der Neuerung: Rosetta nimmt einen falschen Weg und lässt einen Pflichtschritt aus; eine KI bestimmt den Weg; eine ältere Version führt einen solchen Ablauf ohne seine Bedingungen aus; die Spur zeigt nun auch Arbeit ohne KI (Verhaltenskontrolle); Feldwerte geraten in die Spur. | hoch | **gemindert**: Bedingungen sind eine feste Auswahl (ist, ist nicht, ist leer, ist ausgefüllt, mindestens, höchstens), kein Programmcode. Sie prüfen nur Felder und Entscheidungen einer Person, nie die Antwort einer KI. Eine Entscheidung lässt sich nicht überspringen, nicht ohne Klick ausführen und nicht von der KI treffen. Gleiche Eingaben und gleiche Entscheidungen ergeben denselben Weg, in der App und im Probelauf über MCP; gemeinsame Fälle prüfen das. Entfallene Schritte bleiben sichtbar, mit Grund. Pflicht-Regeln einer entfallenen Checkliste fragt Rosetta am Ende trotzdem ab. Eine ältere Version kann diese Abläufe nicht lesen, zeigt sie nicht an und lässt die Datei unverändert. Die Laufspur entsteht nur bei Abläufen mit mehr als einem Weg und nennt Nummern (Schritt, Antwort, Bedingung erfüllt ja/nein), keine Feldwerte und keinen Wortlaut. Diese Zeilen gehen nie in die Sammlung des Teams. Lässt sich die Spur nicht schreiben, hält der Lauf an. Schalter „Entscheidungen und Bedingungen“; ausgeschaltet starten solche Abläufe nicht, statt Bedingungen zu übergehen. **Restrisiko:** Die Zeilen meldet die Oberfläche; die App kann nicht prüfen, ob eine Person wirklich geklickt hat. Ob ein Weg fachlich richtig ist, prüft, wer den Ablauf freigibt. Ob eine E-Mail oder Seite sich wirklich geöffnet hat, weiß Rosetta nicht; das meldet die Person. Die Sperre für ältere Versionen gilt für Daten- und Team-Ordner, nicht für eine Sicherung (JSON), die jemand in eine ältere Version einspielt. |
| N3 | Exporte (CSV, JSON, Textdateien, Sicherungen) und die Zwischenablage können Personendaten enthalten und liegen dann außerhalb des Cockpits. | niedrig | **Hinweis**: siehe Abschnitt 5. |

### Bestandene Prüfpunkte

- Keine Netzwerkzugriffe: keine Schriften, Skripte, Bilder oder Bibliotheken aus dem Internet; keine
  Netzwerk-Schnittstellen im Code (fetch, XHR, WebSocket, Beacon). Nachweis durch Messung: 0 Anfragen.
- Doppelte Sperre: Content Security Policy in `web/cockpit.html` (`connect-src 'none'` u. a.) und
  Blockierung aller http(s)- und WebSocket-Anfragen in der Mac-App und der Linux-App (im echten Betrieb getestet).
- Kein Tracking, keine Telemetrie, keine Konten, kein Server. Update-Abfragen nur, wenn die Person sie einschaltet (Befund U1, Abschnitt 2).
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
- KI-Anbindung ist umgesetzt und standardmäßig aus. Die Oberfläche selbst bleibt ohne Netz; senden kann nur die App,
  und nur nach Freigabe (lokales Modell auf dem Gerät, Anthropic nur mit Freigabe je Ablauf bzw. je Chat, pseudonymisiert).
  Schutzregeln: `docs/MCP-Konzept.md`, Bedienung: `docs/KI-ANBINDUNG.md`.

## 2. Welche Daten verarbeitet Rosetta?

| Daten | Personenbezug | Ort (lokale Varianten) |
|---|---|---|
| Tools, Schnellzugriffe, Vorlagen, Prompts, Ausgabeformate | in der Regel keiner | `daten/…` als .json/.md |
| Tool-Steckbriefe für das Inventar (Anbieter, Speicherort, Bereiche, Datenarten, Schutzbedarf, Auftragsverarbeitung, KI-Risikoklasse, Status, nächste Prüfung; ab Version 2026.12.20.1) | gering (die verantwortliche Person oder Stelle je Tool) | `daten/tools/<id>.json`, Feld `steckbrief`; im Team über den Team-Standard |
| Nutzungszahlen im Inventar (Läufe je Tool, 90 Tage) | keiner in der Anzeige: wird bei jedem Öffnen aus dem Freigabe-Protokoll gezählt und nicht gespeichert; im Team nur als Summe und erst ab 5 beitragenden Personen, nie je Person | keine eigene Datei |
| Tabellen je Vorlage | **häufig** (z. B. Namen, Termine, Inhalte von 1:1-Gesprächen) | `daten/tabellen/` |
| Meine Angaben (eigener Name, Telefon, E-Mail) | ja, eigene Daten | `daten/einstellungen/meine-angaben.json` |
| Nutzungszeitpunkte von Vorlagen | gering | `daten/einstellungen/nutzung.json` |
| Aufgaben je Kalenderwoche | gelegentlich (Namen in Aufgaben) | `daten/aufgaben/` |
| Protokolle, Übergaben, Notizen | **häufig** (Teilnehmende, Inhalte) | `daten/protokolle/` |
| Abwesenheiten und Vertretungen | ja (eigene Abwesenheit; Name, Kontakt, Zuständigkeit der Vertretung) | `daten/abwesenheiten/` |
| Archiv gelöschter Vorlagen und Tabellen | wie oben | `daten/archiv/` |
| Wissen: eigene Einträge und der Text aufgenommener Dateien, je mit Dateikopf (Titel, Status, verantwortliche Person, Stand, nächste Prüfung, Dateiname und Prüfwert der Herkunft) | **je nach Inhalt**, dazu der Name der verantwortlichen Person | `daten/wissen/<kennung>.md`; die aufgenommene Datei selbst wird nicht kopiert; gelöschte Einträge in `daten/archiv/` |
| Vorschläge der KI (bis zur Übernahme) | wie Aufgaben/Protokolle | `daten/vorschlaege/` |
| Läufe ohne Klick (Ergebnis, Werte, angelegte Aufgaben) | wie Aufgaben/Protokolle | `einstellungen/laeufe.json` (letzte 50) |
| KI-Modelle: Einstellungen (an/aus, Modell, lokale Adresse) | keiner | `einstellungen/ki-modelle.json` |
| KI-Protokoll (Zeit, Anbieter, Modell, Ablauf, Zeichenzahl, Ergebnis; keine Inhalte) | gering | `einstellungen/ki-protokoll.jsonl` |
| Laufspur der KI (Laufnummer, Zeit, Art des Schritts, Werkzeug, Tool-Kennung, Seite ohne Pfad, Modell, Gerät oder Cloud, Zeichenzahl, Dauer, Regel-Kennungen der Prüfung, Freigabe ja/nein, Schritte des freigegebenen Plans und Abgleich, Ergebnis; bei Abläufen mit mehreren Wegen auch Schritt-Nummer, gewählte Antwort als Nummer, Bedingung erfüllt ja/nein; keine Inhalte) | ja, Beschäftigtendaten (wann die Person mit der KI oder in einem solchen Ablauf gearbeitet hat) | `laufspur/<Jahr>-<Monat>.jsonl`, Aufbewahrung Standard 12 Monate |
| Inhalte der KI-Läufe (Nachricht, Antwort, Angaben an Werkzeuge und deren Ergebnis; **nur mit Schalter, ab Werk aus**) | **häufig** (alles, was im Gespräch und in gelesenen Tabs steht) | verschlüsselt (AES-256-GCM) in den Einstellungen der App auf diesem Gerät, nicht im Datenordner; Schlüssel im Schlüsselbund des Systems; Löschung nach 30 Tagen |
| Laufspur im Team-Ordner (nur wenn das Team es festlegt, ab Werk aus) | ja, Beschäftigtendaten | `freigaben/laeufe_<Konto>-<Jahr>-<Monat>.jsonl` im Team-Ordner |
| KI-Freigaben je Bereich und je Anhang | keiner | `einstellungen/ki-zugriff.json`, `einstellungen/anhaenge.json` |
| Freigabe-Protokoll (Nummer, Zeit, Name aus „Meine Angaben“, Benutzerkonto, Art der Freigabe, Ablauf, Schlüssel-Code, Signatur; keine Inhalte) | ja, Beschäftigtendaten | `freigaben/<Jahr>.jsonl`, Aufbewahrung Standard 6 Jahre |
| Persönlicher Protokoll-Schlüssel (privater Schlüssel, verlässt das Gerät nie; nicht weitergeben, nicht in Sicherungen für Dritte) | Kennung | `einstellungen/protokoll-schluessel.json` |
| Bestätigte Mitglieder (Name, Konto, Schlüssel-Code) im Team-Standard | ja, Beschäftigtendaten | `einstellungen/team.json`, `team-vorgaben.json` im Team-Ordner |
| Standards (Prozess, Tool, Szenario), je mit Steckbrief: Name der verantwortlichen Person, Version, Prüfdatum, Status | gering (Name der verantwortlichen Person) | `einstellungen/standards.json` |
| Team-Standard im geteilten Firmenordner (Tools, Abläufe, Vorlagen, Standards, Signatur) | in der Regel keiner | `rosetta-team.json`, `standard/…` im Team-Ordner |
| Freigabe-Protokoll im Team-Ordner (nur wenn das Team es festlegt) | ja, Beschäftigtendaten | `freigaben/<Konto>-<Jahr>.jsonl` im Team-Ordner |

Hinweis KI im Ablauf (Schritt „KI fragen“): Der Text geht nur auf Klick raus. Lokale Modelle (Ollama) bleiben auf dem Gerät.
Anthropic (USA) nur mit Freigabe je Ablauf; dafür AVV/Unternehmensvertrag mit Anthropic prüfen und nur Felder ohne
besondere Kategorien (Art. 9 DSGVO) in solche Schritte schreiben. Der Schlüssel liegt im System-Schlüsselbund.
Rosetta-Chat: Mit „Anthropic“ geht der ganze Gesprächsverlauf an Anthropic, auch alles, was die KI in Tabs liest
(Seitentext, Feldinhalte außer Passwörtern). Für Kundendaten das lokale Modell wählen. Die Freigabe „Chat darf an
Anthropic senden“ steht in `einstellungen/ki-modelle.json` und gilt nur für den Chat. Den Wortlaut des Chats speichert
Rosetta ab Werk nicht; gespeichert wird die Laufspur ohne Inhalte (nächster Absatz).

Plan mit Freigabe (Harness Schritt 3 B, 26.12.2026, Risikostufe hoch): Etwas anlegen oder in einem Tab auslösen kann die
KI im Chat nur mit einem Plan, den die Person freigegeben hat (Schalter „Plan vor Wirkung“, ab Werk an). Die App hält den
Plan und weist nach einer festen Regel ab, was nicht darin steht; dabei entscheidet kein Modell. Die einzelnen
Bestätigungen im Fenster der App bleiben. Der Plan liegt nur im Arbeitsspeicher und endet mit der Aufgabe. In der Laufspur
stehen je Schritt Werkzeug, Tool oder Website, Höchstzahl und der Abgleich am Ende, nicht der Wortlaut. Nach 40 Anfragen
an ein Modell, 80 Werkzeugen, 30 Freigaben oder 30 Minuten fragt die App, ob es weitergeht.

Abläufe mit Entscheidungen (Harness Schritt 3 C, 27.12.2026, Risikostufe hoch): Ein Ablauf kann eine Person entscheiden
lassen, Schritte an Bedingungen knüpfen und bei einem Fehler einen anderen Weg nehmen. Den Weg bestimmen nur Felder und
Entscheidungen einer Person, nie die Antwort einer KI. Hat ein Ablauf mehr als einen Weg, notiert die App jeden Schritt in
der Laufspur (auch wenn die KI ausgeschaltet ist): gelaufen, entfallen, entschieden, fehlgeschlagen, je mit Nummer der
Antwort und dem Ergebnis der Bedingungen. **Feldwerte und Wortlaut stehen dort nicht**; die Ansicht holt den Klartext aus
dem Ablauf und nur, wenn er seitdem unverändert ist. Diese Zeilen werden nie im Team gesammelt. Jede Entscheidung steht
zusätzlich signiert im Freigabe-Protokoll, mit der gewählten Antwort aus der Liste des Ablaufs. Abläufe ohne
Entscheidung, Bedingung und Fehlerpfad laufen wie bisher und hinterlassen keine Laufspur. Schalter: „Entscheidungen und
Bedingungen“ in den Einstellungen; aus heißt, solche Abläufe starten nicht.

Laufspur der KI (Harness Schritt 3 A, 24.12.2026, Risikostufe hoch): Jede Aufgabe im Chat und jeder Schritt „KI fragen“
in einem Ablauf ist ein Lauf mit eigener Nummer. Die App notiert jeden Schritt in `laufspur/<Jahr>-<Monat>.jsonl`: vor dem
Start und mit dem Ergebnis (Anfragen an ein Modell, Eingangsprüfung auch ohne Treffer, Werkzeuge, Aktionen in Tabs,
Freigaben). Fehlt zu einem Schritt das Ergebnis, zeigt Rosetta ihn als abgebrochen. Modellanfragen, Tab-Aktionen, Fenster
der App und die maßgebliche Prüfung schreibt die App aus eigener Kenntnis; Werkzeuge, Karten im Chat und die Vorprüfung
laufen in der Oberfläche und stehen als „von der Oberfläche gemeldet“. Lässt sich die Spur nicht schreiben, startet kein
Lauf und ein laufender hält an. Die Spur lässt sich nicht abschalten, solange die KI an ist; ist die KI aus, entsteht
keine (Ausnahme: der Weg eines Ablaufs mit Entscheidungen, voriger Absatz). **Inhalte stehen nie in der Spur**: Texte der Oberfläche werden auf Kennungen (Buchstaben, Ziffern, `. _ : -`)
gekürzt, von Seiten in Tabs steht nur der Name der Website da. Jede Zeile trägt die SHA-256-Prüfsumme der vorigen; den
letzten Wert je Lauf schreibt Rosetta als „KI-Lauf beendet“ signiert ins Freigabe-Protokoll. Die Ansicht „KI-Läufe“ zeigt
die Schritte in Klartext, prüft Kette und Vollständigkeit und exportiert als PDF und CSV. Aufrufe aus Claude Desktop
erscheinen aus dem MCP-Protokoll mit dem Hinweis, dass Rosetta nicht sieht, was Claude sonst tut.
Inhalte speichert Rosetta nur, wenn die Person „Inhalte 30 Tage aufheben“ einschaltet (ab Werk aus, gilt nur für dieses
Gerät): verschlüsselt, außerhalb des Datenordners, Schlüssel im Schlüsselbund. Ausschalten löscht Inhalte und Schlüssel.
Ohne Schlüsselbund lässt sich der Schalter nicht einschalten. Sagt ein Modell, warum es etwas tut, ist das eine Angabe des
Modells und kein Nachweis. Rechtsgrundlage (Vorschlag, bitte prüfen): Art. 6 Abs. 1 lit. f DSGVO; keine Leistungs- oder
Verhaltenskontrolle, bei Betriebsrat Mitbestimmung nach § 87 Abs. 1 Nr. 6 BetrVG, vor allem vor dem Sammeln im Team.

Eingangsprüfung und Stufen (Harness Schritt 2, 20.12.2026, Risikostufe hoch): Jeder Text wird mit festen Regeln geprüft,
bevor er zu einem Modell geht (Eingabe der Person, Inhalte aus Tabs und PDFs, gespeicherte Inhalte, Ergebnisse der
Werkzeuge; auch im MCP-Server). Die Regeln stehen in `harness/regeln.json`; die Prüfung läuft auf dem Gerät, fragt kein
Modell und sendet nichts. Eingaben, die auf eine verbotene Praxis nach Art. 5 KI-Verordnung oder auf Missbrauch zielen
oder einen Schlüssel an ein Cloud-Modell schicken würden, werden nicht gesendet. Aus fremden Inhalten nimmt die App
Stellen heraus, die wie Anweisungen an die KI aussehen, ersetzt Schlüssel und liest versteckten Seitentext nicht. Nach
dem ersten fremden Inhalt gilt das Gespräch als „berührt“: Jede Eingabe, jede selbst zusammengesetzte Adresse und das
Kopieren brauchen das Ja der Person. Ohne geschriebene Protokollzeile gibt es keine Aktion mit Wirkung. Im Protokoll
stehen nur Kennungen der Regeln, nie Inhalte; es entsteht kein neuer Datenfluss und kein neuer Speicherort. Grenze: Die
feste Prüfung erkennt bekannte Muster und ist keine Garantie gegen jeden Wortlaut; die Garantie kommt aus der Grenze in
der App und der Bestätigung durch die Person. Belegt durch 68 Angriffsfälle mit gespieltem böswilligem Modell (keine
Aktion mit Wirkung ohne Ja); ein Lauf mit echten Modellen und der Praxistest auf Mac und Windows stehen aus.

Vertrauensgrenze in den Apps (Harness Schritt 1, 20.12.2026, Risikostufe hoch): Bis einschließlich 2026.12.20.1 lag der
gesamte Tab-Schutz in der Oberfläche; die Apps führten jeden Skripttext der Oberfläche in jedem Tab aus. Seitdem gilt:
Die Oberfläche nennt nur eine Aktion aus einer festen Liste und ihre Werte, das Skript im Tab ist Teil der Apps, und jede
App prüft selbst die Adresse (aus ihrem eigenen Browserfenster), den Schalter je Tool (aus `ki-modelle.json`) und ihre
eigene, von der Person in einem Fenster der App bestätigte Erlaubnis je Tool (in den Einstellungen der App, nicht im
Datenordner). Klicks und Eingaben mit Wirkung, fremde Adressen und ein zweites Tool im selben Gespräch bestätigt die
Person in einem Fenster der App; *Ablehnen* ist die Vorgabe. Einfache Links im selben Tool ruft die App als Seite auf,
statt zu klicken. Auf Mac und Linux läuft das Skript in einer eigenen Skript-Welt. Die Content Security Policy der
Oberfläche erlaubt nur noch ihre beiden eigenen Skripte (SHA-256) statt beliebiger Inline-Skripte. Es entsteht kein neuer
Datenfluss; gespeichert wird zusätzlich nur die Erlaubnis je Tool (Name, Adressen, zwei Schalter) in den Einstellungen
der App auf dem Gerät. Verbleibende Grenzen: Windows hat keine getrennte Skript-Welt (eine Website kann dort Lese-Ergebnis
und Beschriftungen fälschen); das Freigabe-Protokoll schreibt weiter die Oberfläche; die Oberfläche kann Adressen im
Browser des Systems öffnen; die Mac-App wurde in der Cloud nicht gebaut und Mac und Windows nicht von Hand geprüft.
Geprüft mit `tests/tab_grenze_test.py` (echtes Linux-Programm, Nachrichten wie von einer übernommenen Oberfläche).

Tab-Schutz im Rosetta-Chat (ab Version 2026.12.20.1): Die KI bedient ein Tool im Tab nur, wenn die
Person das für dieses Tool eingeschaltet hat (ab Werk aus; persönliche Einstellung in `einstellungen/ki-modelle.json`,
nicht in der Tool-Datei, daher weder über den Team-Standard noch über KI-Vorschläge setzbar). Adressen, die zu keinem
Tool gehören, und ein zweites Tool im selben Gespräch brauchen eine Freigabe mit angezeigter Adresse. Das begrenzt den
Abfluss über Adressen, falls ein Modell einer fremden Anweisung auf einer Website folgt. Frei sind nur Lesen, Scrollen
und Links im selben Tool; jeder andere Klick und jede Eingabe wartet auf die Freigabe der Person. Je Tab-Aktion steht
eine Zeile im Freigabe-Protokoll (`tab-aktion`: Tool oder Seite, Art der Aktion, Art des Elements, Modell, freigegeben
oder nicht), ohne Seitentexte, Beschriftungen, Eingaben oder vollständige Adressen. Der bediente Tab zeigt einen Rahmen
mit Stopp-Knopf. Restrisiken: Die Prüfung läuft in Rosettas Oberfläche, nicht im Betriebssystem. Eine Website kann
den Rahmen überdecken oder entfernen; maßgeblich bleiben Freigabe und „Anhalten“ im Chat. Je Tool lässt sich festlegen,
dass die KI es nur mit dem lokalen Modell bedient; sonst gilt: Was die KI in einem erlaubten Tool liest, geht mit dem
Gespräch an das gewählte Modell.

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

Hinweis Firmenkonto (optional, Standard aus): Ist ein Anmeldedienst hinterlegt und klickt die Person auf „Über
Firmenkonto bestätigen“, ruft die App die Einstellungen und öffentlichen Schlüssel des Anmeldedienstes ab und öffnet
dessen Anmeldeseite im Standard-Browser. Zurück kommt eine signierte Bestätigung (ID-Token) mit Name, Adresse,
Konto-Kennung und gegebenenfalls Domain. Sie wird mit dem öffentlichen Schlüssel des Anmeldedienstes als Eintrag
„Identität über Firmenkonto bestätigt“ im Freigabe-Protokoll gespeichert (auch im Team-Ordner), damit sie später ohne
Netz nachprüfbar ist. Zugangs-Token werden verworfen, Passwörter sieht Rosetta nicht. Empfänger ist nur der
Anmeldedienst der Firma; Rechtsgrundlage und Vertrag dafür bestehen bei der Firma bereits. Wer ein Mitglied darüber
bestätigt, ruft einmal die öffentlichen Schlüssel des Anmeldedienstes ab (ohne Personendaten).

Hinweis Updates (ab Version 2026.12.06.1, Standard aus): Schaltet die Person „Neue Versionen anzeigen“ ein
(Einstellungen > Updates oder die einmalige Frage auf der Startseite), fragt die App höchstens einmal am Tag
`https://github.com/aigambitkg/Rosetta/releases/latest/download/rosetta-update.json` ab. Übertragen wird nur die Anfrage
selbst: GitHub (Microsoft, USA) sieht IP-Adresse und Uhrzeit; keine Cookies, keine Rosetta-Version, keine Kennung,
keine Inhalte. Die Wahl und der Zeitpunkt der letzten Prüfung liegen in den Einstellungen der App (nicht im
Datenordner). Installiert wird nur nach Klick und Bestätigung; Rosetta prüft vorher Signatur, Version, Herkunft und
Prüfsumme und schreibt einen Eintrag „Rosetta aktualisiert“ (von, nach, Datei, SHA-256) ins Freigabe-Protokoll.
Abschalten für alle: Umgebungsvariable `ROSETTA_UPDATES=aus` (alle Systeme), unter Windows auch die Richtlinie
`HKLM\Software\Policies\Rosetta`, Wert `Updates` = `aus`, auf dem Mac `defaults write local.rosetta.app Updates aus`
oder ein MDM-Profil mit demselben Schlüssel. Die Daten bleiben bei jedem Update unverändert.

Hinweis KI (MCP): Aufgaben, Protokolle und Anhang-Inhalte sieht eine angeschlossene KI nur nach ausdrücklicher
Freigabe in Rosetta (Standard aus). Text aus Anhängen wird lokal ausgelesen. Ob die Daten danach das Gerät
verlassen, hängt vom angeschlossenen KI-Programm ab (lokales Modell oder Cloud-Abo); bei Cloud-Anbietern AVV prüfen.

Hinweis Claude Desktop (ab Version 2027V0.35, Standard aus): Klickt die Person auf „Mit Claude verbinden“ und bestätigt die
Aufklärung, öffnet Rosetta die mitgelieferte Erweiterung in Claude Desktop. Sie läuft auf dem Gerät und baut selbst keine
Netzwerkverbindung auf. **Was Claude damit liest, geht über das Claude-Konto der Person an Anthropic (USA).** Vorher gelten
Eingangsprüfung und Pseudonymisierung. Für personenbezogene Firmendaten ein Konto mit Auftragsverarbeitung nutzen (Claude
Team oder Enterprise). Neu gespeichert werden `~/.rosetta/verbindung.json` (Pfad des Datenordners, Zeitpunkt) und je
Verbindung eine Zeile mit Zeit und Fassung im MCP-Protokoll. Trennen löscht die Datei; ab dann liest die Erweiterung
nichts mehr. Nicht in Rosettas Hand: Websuche und andere Erweiterungen in Claude, und was dort selbst eingetippt wird.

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
- Integrität: Pfadprüfungen, Maskierung aller Eingaben, gesperrte Adressarten, Formel-Schutz in CSV;
  Freigabe-Protokoll mit SHA-256-Kette, persönlicher Signatur je Eintrag, Wasserstand und Gegenzeichnung im Team
  (Änderungen, abgeschnittene und gelöschte Protokolle fallen auf); Team-Standard mit ECDSA-Signatur (P-256).
- Nachweisbarkeit (Art. 5 Abs. 2): Freigabe-Protokoll mit Export als PDF und CSV und fertiger Beschreibung für Datenschutzbeauftragte.
- Verfügbarkeit: jede Änderung sofort als Datei; Archiv für gelöschte Vorlagen; Versionen (online);
  Sicherung als Datei jederzeit.
- Datenminimierung und Speicherbegrenzung: Tabellen standardmäßig nicht in Git; Aufbewahrungsfrist
  für das Archiv; Löschfunktionen.
- Datenschutzfreundliche Voreinstellungen (Art. 25): KI aus, Cloud nur nach Freigabe je Ablauf, Pseudonymisierung an,
  Tabellen nicht versioniert, Pakete ohne Personendaten, Update-Abfrage aus, Firmenkonto-Bestätigung aus.
- Integrität der Software: Updates nur mit gültiger Rosetta-Signatur, höherer Version und passender SHA-256-Prüfsumme,
  nur von GitHub; Installation protokolliert.

## 5. Empfehlungen für den Betrieb im Unternehmen

1. **Festplattenverschlüsselung** aktivieren (FileVault auf dem Mac, BitLocker unter Windows).
2. **Verteilung:** Mac-App mit Firmen-Entwicklerzertifikat signieren und notarisieren bzw. Windows-Skripte
   mit Firmen-Codesignatur versehen; zentral über MDM (z. B. Jamf, Intune) verteilen. Dann entfallen
   Systemwarnungen, und die Ausführung ist in verwalteten Umgebungen erlaubt.
3. **Datenordner** nicht in private Cloud-Speicher legen. Wenn ein Netzlaufwerk oder Firmen-Cloud
   genutzt wird, nur mit Zugriffsbeschränkung auf die jeweilige Person. Rosetta warnt, wenn der Ordner
   mit OneDrive, iCloud, Dropbox, Nextcloud o. Ä. abgeglichen wird; „So lassen“ nur wählen, wenn die
   Firma diesen Speicher freigegeben hat.
4. **Git:** Das Repo enthält standardmäßig keine Personendaten. Die Einträge in `.gitignore` nicht entfernen,
   wenn das Repo geteilt wird.
5. **Zwischenablage:** Unter Windows die Synchronisierung des Zwischenablage-Verlaufs über Geräte hinweg
   per Richtlinie deaktivieren, da kopierte Texte Personendaten enthalten können.
6. **Exporte und Sicherungen** wie andere Dateien mit Personendaten behandeln und nach Gebrauch löschen.
7. **Online-Variante** nicht für Personendaten nutzen, solange kein Vertrag zur Auftragsverarbeitung besteht.
8. **Aufbewahrungsfrist** für das Archiv festlegen (z. B. 90 Tage), wenn Tabellen Personendaten enthalten.
9. **Updates:** Entweder die Personen „Neue Versionen anzeigen“ einschalten lassen (Abfrage bei GitHub, siehe
   Abschnitt 2) oder zentral verteilen und die Abfrage abschalten (`ROSETTA_UPDATES=aus` bzw. Richtlinie).
10. **Firmenkonto (SSO):** Wenn genutzt, die App-Registrierung auf das eigene Verzeichnis beschränken, kein Geheimnis
    und keine weiteren Berechtigungen vergeben und die Werte per Richtlinie vorgeben; sonst per Richtlinie
    `Sso` = `aus` abschalten. Anleitung und Vorlagen: [`VERTEILUNG.md`](VERTEILUNG.md).

## 6. Abnahme durch den Datenschutzbeauftragten / die IT-Sicherheit

- [ ] Netzwerkmitschnitt beim Start und bei der Nutzung zeigt keine Verbindungen (z. B. mit Little Snitch,
      LuLu oder Windows-Ressourcenmonitor). Mit eingeschalteter Update-Abfrage höchstens eine Anfrage am Tag an github.com.
- [ ] Datenordner liegt im Benutzerprofil, Festplatte ist verschlüsselt. Startseite zeigt keinen Hinweis auf einen
      Cloud-Abgleich (oder der Abgleich ist bewusst freigegeben).
- [ ] Gefährliche Links werden gesperrt (Test: Schnellzugriff mit `file:///` anlegen → wird abgelehnt).
- [ ] Löschfunktionen geprüft (Zeile, Vorlage, Archiv, Browser-Kopie).
- [ ] `git status` nach Arbeit mit Tabellen zeigt keine Tabellen- oder Archivtabellen-Dateien.
- [ ] Verteilung mit Firmensignatur geklärt (siehe Abschnitt 5, Punkt 2).
- [ ] Freigabe-Protokoll geöffnet: Kette ist in Ordnung, Export als PDF und CSV funktioniert, Aufbewahrungsfrist festgelegt.
- [ ] Bei Team-Standard: Leserechte am Team-Ordner nur für Berechtigte; Schreibrechte nur für Gestaltende.
- [ ] Updates: Entscheidung getroffen, ob Personen die Update-Abfrage einschalten dürfen oder die IT sie abschaltet.
- [ ] KI-Einstellungen geprüft: welche Abläufe dürfen an Anthropic senden, AVV mit Anthropic liegt vor (falls genutzt).
- [ ] Betriebsrat informiert, falls das Freigabe-Protokoll im Team-Ordner gesammelt wird (§ 87 Abs. 1 Nr. 6 BetrVG). Das gilt auch für die Kenntnisnahme wesentlicher Änderungen („Gelesen und verstanden“) und die Liste der noch Offenen.
- [ ] Bei Team-Standard: Frist des Frische-Siegels passend gewählt (Standard 14 Tage; bei längerer Abwesenheit der gestaltenden Person 30 oder 60).
- [ ] Eintrag im Verzeichnis von Verarbeitungstätigkeiten (Vorlage unten).

## 7. Vorlage: Verzeichnis von Verarbeitungstätigkeiten (Art. 30)

| Feld | Inhalt (anpassen) |
|---|---|
| Bezeichnung | Rosetta: geführte Abläufe, Vorlagen und Tabellen für wiederkehrende Aufgaben, Freigabe-Protokoll |
| Verantwortlicher | [Unternehmen, Anschrift] |
| Zweck | Erstellung standardisierter Texte (E-Mails, Notizen, Dateinamen, Prompts), Einhaltung von Unternehmensstandards, Nachweis von Freigaben |
| Kategorien betroffener Personen | [z. B. Teilnehmende, Kundinnen und Kunden, Beschäftigte] |
| Kategorien von Daten | Namen, Termine, Gesprächsthemen, Kontaktdaten, Abwesenheitszeiträume, Vertretungen [anpassen] |
| Empfänger | keine; Verarbeitung lokal auf dem Endgerät. Optional: Anthropic als Auftragsverarbeiter, nur für freigegebene Abläufe bzw. Chats [streichen, wenn nicht genutzt]; Team-Ordner nur für Berechtigte. Die Update-Abfrage (falls eingeschaltet) überträgt keine personenbezogenen Inhalte, nur die IP-Adresse an GitHub |
| Drittlandübermittlung | keine; nur bei freigegebener Nutzung von Anthropic (USA), dann Rechtsgrundlage und AVV prüfen [anpassen] |
| Löschfristen | Tabellenzeilen nach Zweckerfüllung; Archiv nach [90] Tagen; Freigabe-Protokoll nach [6] Jahren ab Jahresende |
| TOM | siehe Abschnitt 4 |
