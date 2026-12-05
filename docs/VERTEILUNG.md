# Rosetta zentral verteilen und das Firmenkonto anbinden

Für die IT. Rosetta braucht keinen Server und kein Konto. Dieses Dokument beschreibt, wie eine Firma Rosetta über
Intune, Jamf oder ein anderes Verwaltungswerkzeug verteilt, per Richtlinie einstellt und optional die Bestätigung
über das Firmenkonto (SSO) einrichtet. *English summary at the end.*

## 1. Richtlinien

Die Namen sind auf allen Systemen gleich. Eine Richtlinie hat Vorrang vor dem Team-Standard und vor der Einstellung
der Person; die Felder in der App sind dann gesperrt.

| Name | Wert | Wirkung |
|---|---|---|
| `Updates` | `aus` | Rosetta fragt nie bei GitHub nach neuen Versionen. Sinnvoll bei zentraler Verteilung. |
| `Sso` | `aus` | Die Bestätigung über das Firmenkonto ist abgeschaltet; Rosetta verbindet sich mit keinem Anmeldedienst. |
| `SsoAussteller` | Adresse (https) | Aussteller des Anmeldedienstes nach OpenID Connect. |
| `SsoClientId` | Text | Client-ID der App-Registrierung der Firma. |
| `SsoDomain` | z. B. `firma.de` | Nur Konten dieser Domain zählen. Bei Google Workspace Pflicht. |
| `SsoClientGeheimnis` | Text | Nur, wenn der Anmeldedienst es verlangt. |
| `SsoPort` | 1024 bis 65535 | Nur, wenn der Anmeldedienst einen festen Port für die Rückgabe verlangt. |

Als „aus“ gelten: `aus`, `off`, `0`, `nein`, `no`, `false`. Fehlt ein Name, entscheidet die Person (Updates) bzw. der
Team-Standard oder die Einstellung in der App (Firmenkonto).

| System | Ort | Vorlage |
|---|---|---|
| Windows | `HKLM\Software\Policies\Rosetta` (vor `HKCU\Software\Policies\Rosetta`), Zeichenfolgen | [`verteilung/windows/Rosetta.admx`](../verteilung/windows/Rosetta.admx) mit `de-DE` und `en-US` |
| macOS | Konfigurationsprofil für `local.rosetta.app` | [`verteilung/mac/rosetta-richtlinien.mobileconfig`](../verteilung/mac/rosetta-richtlinien.mobileconfig) |
| Linux | `/etc/rosetta/richtlinien.json` (gehört root) | [`verteilung/linux/richtlinien.json`](../verteilung/linux/richtlinien.json) |

Auf allen Systemen gehen ersatzweise Umgebungsvariablen: `ROSETTA_UPDATES`, `ROSETTA_SSO`, `ROSETTA_SSO_AUSSTELLER`,
`ROSETTA_SSO_CLIENT_ID`, `ROSETTA_SSO_DOMAIN`, `ROSETTA_SSO_CLIENT_GEHEIMNIS`, `ROSETTA_SSO_PORT`. Die Orte oben haben Vorrang.

## 2. Windows (Intune, Gruppenrichtlinie)

- **Installieren ohne Fragen:** `Rosetta-Setup.exe /S`. Die Installation gilt je Benutzer
  (`%LOCALAPPDATA%\Programs\Rosetta`), braucht keine Administratorrechte und muss deshalb im **Benutzerkontext** laufen
  (Intune: Win32-App, Installationsverhalten „Benutzer“).
- **Entfernen ohne Fragen:** `"%LOCALAPPDATA%\Programs\Rosetta\Rosetta entfernen.exe" /S`. Die Daten der Person
  (`%USERPROFILE%\Rosetta\daten`) bleiben dabei immer erhalten.
- **Erkennung:** Datei `Rosetta.exe` im Installationsordner oder Wert `DisplayVersion` unter
  `HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\Rosetta`. Weil Intune Erkennungsregeln je nach Einstellung
  als SYSTEM auswertet, ist ein Erkennungsskript mit „Skript mit den Anmeldeinformationen des Benutzers ausführen“ der
  sichere Weg: `if (Test-Path "$env:LOCALAPPDATA\Programs\Rosetta\Rosetta.exe") { "ok" }`.
- **Voraussetzung:** WebView2-Laufzeit (in Windows 11 enthalten, unter Windows 10 über Edge oder das Evergreen-Paket).
- **Richtlinien:** In Intune `Rosetta.admx` und `de-DE\Rosetta.adml` bzw. `en-US\Rosetta.adml` unter Geräte >
  Konfiguration > ADMX importieren, dann ein Profil „Importierte administrative Vorlagen“ anlegen. Für die klassische
  Gruppenrichtlinie die Dateien in den `PolicyDefinitions`-Ordner legen. Bei zentraler Verteilung `Updates` deaktivieren.
- **Hinweis:** Das Setup ist noch nicht signiert. In verwalteten Umgebungen mit App-Kontrolle muss die Datei per Hash
  erlaubt oder mit dem Firmenzertifikat signiert werden.

## 3. macOS (Jamf, Intune, Kandji)

- **Paket bauen:** `bash app/paket.sh`, dann `bash app/pkg.sh`. Ergebnis: `build/Rosetta.pkg`, installiert
  `Rosetta.app` nach `/Applications`. Für die Verteilung ohne Warnung signieren und beglaubigen:
  `ROSETTA_SIGN_ID` (App), `ROSETTA_PKG_SIGN_ID` (Paket, „Developer ID Installer“) und `ROSETTA_NOTARY_PROFILE` setzen.
  Solange AI-Gambit keine signierten Pakete ausliefert, kann die Firma mit dem eigenen Entwicklerzertifikat signieren.
- **Richtlinien:** Die Beispieldatei anpassen (nicht benötigte Schlüssel löschen, beide `PayloadUUID` neu erzeugen)
  und als Konfigurationsprofil hochladen. In Jamf geht auch „Programm- und eigene Einstellungen“ mit der
  Einstellungs-Domain `local.rosetta.app`.
- **Entfernen:** `Rosetta.app` löschen. Die Daten liegen in `~/Rosetta/daten` und bleiben erhalten.

## 4. Linux

- **Installieren:** `sudo apt install ./rosetta_<version>_all.deb` (auch über Ansible, Landscape o. Ä.).
- **Richtlinien:** Beispieldatei nach `/etc/rosetta/richtlinien.json` kopieren, anpassen, Rechte `644`, Eigentümer root.

## 5. Bestätigung über das Firmenkonto (SSO)

**Was es ist:** Eine Person lässt einmal vom Anmeldedienst der Firma bestätigen, dass ihr Name im Freigabe-Protokoll
zu ihrem Firmenkonto gehört. Die Bestätigung ist an ihren persönlichen Protokoll-Schlüssel gebunden und steht als
Eintrag im Freigabe-Protokoll. Wer das Team gestaltet, kann neue Mitglieder damit per Klick bestätigen, statt
Schlüssel-Codes am Telefon zu vergleichen. Der Vergleich der Codes bleibt immer möglich.

**Was es nicht ist:** keine Anmeldung an Rosetta. Rosetta arbeitet weiter ohne Konto und ohne Server. Ohne
Anmeldedienst (offline, Störung) läuft alles weiter.

**Was dabei nach außen geht:** Nur wenn die Person auf „Über Firmenkonto bestätigen“ klickt, öffnet sich der
Standard-Browser mit der Anmeldeseite der Firma. Rosetta fragt nur `openid profile email` an, erhält Name, Adresse
und Konto-Kennung, speichert kein Anmelde-Token und kein Passwort und sieht das Passwort nie. Beim Bestätigen eines
Mitglieds ruft Rosetta einmal die öffentlichen Schlüssel des Anmeldedienstes ab. AI-Gambit ist nicht beteiligt: Die
App-Registrierung gehört der Firma.

### Microsoft Entra ID

1. Entra Admin Center > App-Registrierungen > Neue Registrierung. Name „Rosetta“, Kontotyp „Nur Konten in diesem
   Organisationsverzeichnis“.
2. Authentifizierung > Plattform hinzufügen > **Mobilgerät- und Desktopanwendungen** > eigene Umleitungs-URI
   `http://localhost` (ohne Port, ohne Schrägstrich am Ende; Entra ignoriert den Port bei localhost).
3. Kein Geheimnis anlegen. API-Berechtigungen: nur die Standardberechtigung für die Anmeldung, keine weiteren.
4. Richtlinie: `SsoAussteller` = `https://login.microsoftonline.com/<Verzeichnis-ID>/v2.0` (mit der Verzeichnis-ID, nicht
   `common` oder `organizations`), `SsoClientId` = Anwendungs-ID (Client). `SsoDomain` optional.

### Google Workspace

1. Google Cloud Console > APIs und Dienste > OAuth-Zustimmungsbildschirm: Nutzertyp **Intern**.
2. Anmeldedaten > OAuth-Client-ID erstellen > Anwendungstyp **Desktop-App**.
3. Richtlinie: `SsoAussteller` = `https://accounts.google.com`, `SsoClientId` = Client-ID, `SsoDomain` = Firmen-Domain
   (Pflicht, weil der Aussteller für alle Google-Konten gleich ist). Verlangt Google beim Abruf das Client-Geheimnis,
   `SsoClientGeheimnis` eintragen; bei Desktop-Apps gilt es laut Google nicht als geheim.

### Andere Anmeldedienste (Okta, Keycloak, Authentik …)

Voraussetzungen: OpenID Connect mit Discovery (`/.well-known/openid-configuration`), Authorization Code mit PKCE
(S256) für einen öffentlichen Client, ID-Token mit RS256, Rückgabe an `http://127.0.0.1:<Port>`. Lässt der Dienst
keinen freien Port zu, `SsoPort` setzen und genau `http://127.0.0.1:<Port>` registrieren.

### Abschalten

`Sso` = `aus` schaltet die Funktion für alle ab. Ohne Aussteller und Client-ID ist sie ohnehin unsichtbar. Bereits
geschriebene Bestätigungen bleiben im Protokoll lesbar.

### Stand der Prüfung (05.12.2026)

Geprüft mit einem nachgebauten Anmeldedienst (automatische Tests) und live in der Linux-App. **Noch nicht geprüft:**
echte Anmeldung gegen Entra ID und Google Workspace, Lauf der Windows- und der Mac-App, Import der ADMX-Datei in
Intune. Bitte vor dem breiten Einsatz mit einem Testkonto probieren.

---

## English summary

Rosetta needs no server and no account. For central distribution:

- **Policies** (same names everywhere): `Updates` = `aus` stops the update check; `Sso` = `aus` switches off company
  account confirmation; `SsoAussteller`, `SsoClientId`, `SsoDomain` (required for Google Workspace),
  `SsoClientGeheimnis` and `SsoPort` set the company sign-in service. Off words: `aus`, `off`, `0`, `nein`, `no`, `false`.
  Windows: `HKLM\Software\Policies\Rosetta` (ADMX/ADML in `verteilung/windows`). macOS: configuration profile for
  `local.rosetta.app` (sample in `verteilung/mac`). Linux: `/etc/rosetta/richtlinien.json` (sample in `verteilung/linux`).
  Environment variables `ROSETTA_UPDATES`, `ROSETTA_SSO`, `ROSETTA_SSO_…` work as a fallback.
- **Windows:** `Rosetta-Setup.exe /S` in **user context** (per-user install in `%LOCALAPPDATA%\Programs\Rosetta`);
  silent uninstall `"…\Rosetta entfernen.exe" /S` always keeps the person's data. Detect with a script run with the
  user's credentials that tests for `Rosetta.exe`. Needs the WebView2 runtime.
- **macOS:** `bash app/paket.sh && bash app/pkg.sh` builds `build/Rosetta.pkg` (installs to `/Applications`); sign and
  notarise with `ROSETTA_SIGN_ID`, `ROSETTA_PKG_SIGN_ID`, `ROSETTA_NOTARY_PROFILE`.
- **Linux:** `sudo apt install ./rosetta_<version>_all.deb`.
- **Company account confirmation (SSO):** optional and off by default. It is not a login to Rosetta. A person clicks
  once; the system browser opens the company sign-in page (OpenID Connect, authorization code with PKCE, scope
  `openid profile email`); the signed confirmation is bound to the person's own log key and stored as an entry in the
  approval log. No token or password is stored, and AI-Gambit is not involved because the app registration belongs
  to the company. **Entra ID:** platform "Mobile and desktop applications", redirect URI `http://localhost`, no
  secret, issuer `https://login.microsoftonline.com/<directory ID>/v2.0`. **Google Workspace:** consent screen
  "Internal", client type "Desktop app", issuer `https://accounts.google.com`, domain required. **Others:** OIDC
  discovery, PKCE S256 for a public client, RS256 ID tokens, redirect to `http://127.0.0.1:<port>`.
- **Not yet verified (5 Dec 2026):** real sign-in against Entra ID and Google Workspace, running the Windows and Mac
  apps, importing the ADMX into Intune.
