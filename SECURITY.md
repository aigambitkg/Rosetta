# Sicherheit / Security

## Deutsch

### Eine Schwachstelle melden

Bitte melde Sicherheitslücken **nicht** als öffentliches Issue. Schreib stattdessen eine E-Mail an
**kevin.grundmann@ai-gambit.com** mit dem Betreff „Rosetta Sicherheit“.

Hilfreich sind:

- die betroffene Version (steht in der App unter „Speichern und Einstellungen“ und im Fuß der Website),
- das Betriebssystem,
- die Schritte, mit denen sich das Problem zeigen lässt,
- deine Einschätzung, was ein Angreifer damit erreichen könnte.

Bitte schick keine echten Kunden- oder Personendaten mit.

### Was du erwarten kannst

- Wir bestätigen den Eingang und melden uns mit einer ersten Einschätzung.
- Wir sagen dir, ob und wann eine Korrektur geplant ist, und nennen dich auf Wunsch in den Release-Notizen.
- Bitte gib uns Zeit für eine Korrektur, bevor du Einzelheiten veröffentlichst.

Rosetta ist eine Vorabversion eines kleinen Herstellers. Es gibt keine feste Reaktionsfrist und kein Prämienprogramm.

### Welche Version wird gepflegt

Nur die jeweils neueste veröffentlichte Version. Rosetta meldet neue Versionen und aktualisiert sich nach Zustimmung.

### Downloads prüfen

- Jedes Release enthält `SHA256SUMS.txt` mit den Prüfsummen aller Dateien.
- Updates prüft Rosetta selbst gegen die signierte Datei `rosetta-update.json`.
- Die Installer sind noch nicht vom Betriebssystem signiert (in Arbeit). Windows und macOS fragen deshalb beim ersten
  Öffnen nach.

### Weitere Unterlagen

- [Datenschutz und Sicherheit im Detail](docs/DATENSCHUTZ-UND-SICHERHEIT.md) (Prüfbericht, Maßnahmen, bekannte Grenzen)
- Info für Datenschutzbeauftragte (PDF, 2 Seiten):
  [Deutsch](landing/dokumente/Rosetta-Info-Datenschutzbeauftragte-DE.pdf)

## English

### Reporting a vulnerability

Please do **not** report security issues as a public issue. Send an e-mail to **kevin.grundmann@ai-gambit.com** with the
subject “Rosetta security” instead.

Helpful details: the affected version, the operating system, the steps to reproduce, and what you think an attacker
could achieve. Please do not include real customer or personal data.

### What to expect

- We confirm receipt and come back with a first assessment.
- We tell you whether and when a fix is planned and, if you wish, credit you in the release notes.
- Please give us time to fix the issue before publishing details.

Rosetta is a pre-release by a small vendor. There is no fixed response time and no bounty programme.

### Supported versions

Only the latest published version. Rosetta announces new versions and updates itself after consent.

### Verifying downloads

- Every release contains `SHA256SUMS.txt` with the checksums of all files.
- Rosetta verifies updates against the signed file `rosetta-update.json`.
- The installers are not yet signed by the operating system (in progress), so Windows and macOS ask on first launch.

### More documents

- [Privacy and security in detail](docs/DATENSCHUTZ-UND-SICHERHEIT.md) (German: review report, measures, known limits)
- Information for data protection officers (PDF, 2 pages):
  [English](landing/dokumente/Rosetta-Info-Data-Protection-Officers-EN.pdf)
