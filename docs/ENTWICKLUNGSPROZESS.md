# Entwicklungsprozess: PDCA mit PACE-Plan

**Gilt ab:** 03.12.2026 (nach Release 2026.12.01.9) · **Für:** jede Änderung an App, Installern, MCP-Server, Landingpage und Doku

**Hauptziel:** Jede Änderung ist **geplant, geprüft, umkehrbar und dokumentiert**. Rosetta verspricht Unternehmen
Standards und Nachweisbarkeit. Dasselbe gilt für die Entwicklung von Rosetta selbst.

Zwei Werkzeuge, die zusammenarbeiten:

- **PDCA** (Plan, Do, Check, Act; deutsch: Planen, Umsetzen, Prüfen, Handeln) ist der Kreislauf, den jede Änderung durchläuft.
- **PACE** (PACE-Framework: Primary, Alternate, Contingency, Emergency; deutsch: Primär, Alternative, Notfallplan, Not-Aus)
  ist der gestufte Rückfallplan, der in **Plan** festgelegt wird: Was tun wir, wenn der geplante Weg nicht klappt?
  Bestätigt von Kev am 03.12.2026.

[English version below](#english)

---

## Auf einen Blick

| Phase | Frage | Ergebnis | Wer gibt frei |
|---|---|---|---|
| **Plan** | Was genau, warum, woran messen wir es, wie kommen wir zurück? | Änderungskarte mit Ziel, Scope, Kriterien, Risiko, PACE | Kev bei mittel und hoch |
| **Do** | Klein, auf einem Branch, mit Doku im selben Schritt | Pull Request | – |
| **Check** | Erfüllt es die Kriterien? Ist der Datenschutz unverändert oder dokumentiert? | ausgefüllte Prüfliste im Pull Request | Kev (Merge) |
| **Act** | Veröffentlichen, Unterlagen nachziehen, Lehren festhalten | Release, Changelog, Roadmap, Lernpunkt | Kev (Release, Push) |

## 1. Plan: Planen

Jede Änderung beginnt mit einer kurzen **Änderungskarte** (als Issue oder als Beschreibung des Pull Requests):

1. **Ziel in einem Satz** und welches Problem es für wen löst.
2. **Scope-Prüfung.** Passt es zum Hauptziel „Standards leicht einhalten“ und zur Reihenfolge
   **Operations, Compliance, Management, IT**? Wenn nicht: nicht umsetzen, sondern in die Roadmap als Idee.
3. **Die drei Prüffragen** aus [`ROSETTA-KONZEPT.md`](ROSETTA-KONZEPT.md):
   versteht es eine Person ohne IT-Wissen in 30 Sekunden? Ist es deterministisch? Bleibt alles lokal?
4. **Abnahmekriterien:** zwei bis fünf prüfbare Sätze („Ein Ablauf mit Pflicht-Regel lässt sich ohne Haken nicht abschließen“).
5. **Risiko einstufen:**

   | Stufe | Beispiele | Freigabe vor Beginn |
   |---|---|---|
   | **klein** | Tippfehler, Texte, Doku, Darstellung ohne neue Logik | keine |
   | **mittel** | neue Funktion, geändertes Datenformat (nur neue Felder), neue MCP-Werkzeuge | Kev |
   | **hoch** | neuer Datenfluss nach außen, Rechte der KI, Freigabe-Protokoll, Signatur, Installer, Kosten | Kev, plus Eintrag in `DATENSCHUTZ-UND-SICHERHEIT.md` |

6. **PACE-Plan** festlegen (Abschnitt 5). Bei „klein“ genügt eine Zeile.

## 2. Do: Umsetzen

- Ein **Branch je Änderung**, kleine Schritte, aussagekräftige Commits auf Deutsch.
- **Neue Funktionen hinter einem Schalter:** Die Apps melden ihre Funktionen über `features`
  (z. B. `ki`, `chat`, `team`, `protokoll`). Neues kommt so, dass es abschaltbar ist, ohne den Rest zu berühren.
- **Datenformat nur erweitern:** neue Felder ja, bestehende Felder nie umbenennen oder anders deuten.
  Ältere Versionen müssen die Dateien weiter lesen können (Voraussetzung für die Rückkehr zur Vorversion).
- **Deutsch und Englisch** gleichzeitig (App: `sprache-en.json`, Landingpage: `⟦Deutsch¦English⟧`).
- **Doku im selben Pull Request:** Changelog-Eintrag unter „Unveröffentlicht“, betroffene Dokumente in `docs/`.
- **Nie** Schlüssel, Zertifikate, Kundendaten oder persönliche Dateien committen (siehe `.gitignore`).

## 3. Check: Prüfen

Die Prüfliste steht in der Vorlage für Pull Requests (`.github/pull_request_template.md`). Mindestens:

- **Bauen ohne Fehler:** `python3 web/quellen/build.py`, bei App-Änderungen `python3 pakete/bauen.py`
  (Windows, Linux) und `bash app/paket.sh` (Mac), bei der Landingpage `python3 landing/bauen.py`.
- **Abnahmekriterien** aus Plan einzeln vorgeführt, in Deutsch und Englisch.
- **Sicherheit unverändert:** Content Security Policy (`web/quellen/csp.txt`) nicht gelockert (Skripte nur per
  SHA-256 aus dem Bau, kein `unsafe-inline`), kein Code aus der Oberfläche in Tabs (nur die feste Aktionsliste der
  Apps, Tab-Skript aus `harness/tab-skript.js`), Eingangsprüfung nicht umgangen (jeder neue Weg, auf dem Text zu einem
  Modell kommt, läuft durch die Prüfung in der App; Regeln nur in `harness/regeln.json`; `tests/angriffe.test.js`
  bleibt bei 0 Aktionen mit Wirkung ohne Ja), kein neuer Netzwerkzugriff der Oberfläche, KI-Rechte nicht erweitert, Flags wie `ohne_klick` und `cloud_erlaubt` weiterhin nur durch Menschen setzbar.
- **Nachweis:** Neue freigabepflichtige Aktionen erzeugen einen Eintrag im Freigabe-Protokoll.
- **Info für Datenschutzbeauftragte noch aktuell:** Die zweiseitige Info (Deutsch und Englisch, PDF, wird außerhalb
  des Repos gepflegt) beschreibt, was Rosetta verarbeitet, was den Rechner verlässt und welche Grenzen bekannt sind.
  Bei jeder Änderung prüfen, ob sie noch stimmt: neuer oder geänderter Datenfluss, neue Voreinstellung, neue Richtlinie,
  geänderte Aufbewahrung oder Löschung, eine gelöste oder neue Grenze. Wenn nicht, im selben Zug neu erstellen;
  Gelöstes kommt aus „Bekannte Grenzen“ heraus.
- **Rückweg getestet** bei mittel und hoch: Daten der neuen Version mit der Vorversion öffnen.
- **Automatische Prüfungen:** `tests/bauen-und-pruefen.sh` baut und prüft Freigabe-Protokoll und Regeln im
  echten Browser (Playwright). Alle Prüfungen müssen bestehen; neue Funktionen in diesen Bereichen bringen ihre
  Prüfung mit. Alles andere prüft weiter die Person, die den Pull Request erstellt, von Hand und schreibt das
  Ergebnis in den Pull Request.

## 4. Act: Handeln

- **Merge** durch Kev. **Release** und **Push** nur nach Kevs OK.
- **Release:** Version in `web/quellen/app.js` (`COCKPIT_VERSION`) erhöhen, Pakete bauen, `SHA256SUMS.txt`,
  Release Notes in `docs/releases/<Version>.md`, Changelog-Abschnitt „Unveröffentlicht“ zur Version machen,
  Badge im README, Roadmap auf der Landingpage und intern nachziehen; in der Info für Datenschutzbeauftragte Stand und
  Hinweis zur Version anpassen.
- **Update-Datei:** nach dem Bauen von exe, dmg und deb auf dem Release-Rechner
  `python3 pakete/update_signieren.py signieren --version <Version> --ordner <Ordner mit den Dateien>` und
  `rosetta-update.json` mit ins GitHub-Release laden. Ohne diese Datei sehen installierte Apps das Release nicht
  (bewusst nutzbar als PACE C). Sicherheitshinweis an alle: `--hinweis-de`/`--hinweis-en`.
- **Nachschau (24 Stunden nach Release):** Landingpage lädt die richtigen Dateien, Prüfsummen stimmen, keine neuen Issues mit Fehlern.
- **Lernen:** Was hat nicht geklappt? Ein Satz in den Pull Request; wenn es den Prozess betrifft, diese Datei anpassen
  (die Änderung durchläuft selbst PDCA, Stufe „klein“).

## 5. PACE: der Rückfallplan je Änderung

Für jede Änderung stehen vor Beginn vier Wege fest. Bei Stufe „klein“ genügt meist „C: Commit zurücknehmen“.

| | Bedeutung | Standard für Rosetta |
|---|---|---|
| **P – Primär** | der geplante Weg | Branch, Pull Request, Merge, Release über GitHub, Landingpage baut automatisch |
| **A – Alternative** | wenn der Primärweg hakt, aber die Richtung stimmt | Funktion per Schalter aus (`features`) und als Nachbesserung `.N+1` veröffentlichen; nur betroffenes System ausliefern |
| **C – Notfallplan** | wenn die neue Version zurück muss | Vorversion bleibt als GitHub-Release herunterladbar; Landingpage in Netlify auf den letzten guten Stand zurücksetzen; Daten bleiben lesbar, weil das Format nur erweitert wird |
| **E – Not-Aus** | bei Sicherheits- oder Datenschutzproblem | Dateien aus dem Release nehmen (die Landingpage zeigt dann „Download folgt“), Sicherheitshinweis auf GitHub (Security Advisory) und auf der Landingpage, Nutzende auf „KI aus“ bzw. Vorversion hinweisen, Kev sofort informieren |

Auslöser festlegen: Wann wechseln wir von P zu A, C oder E? Beispiel: „Ein bestätigter Fehler, der Daten verliert
oder Pflicht-Regeln überspringbar macht, löst sofort C aus. Ein Abfluss von Daten löst E aus.“

## 6. Vorlage: Änderungskarte

```markdown
**Ziel:** …
**Für wen / Problem:** …
**Scope:** Operations | Compliance | Management | IT · passt zur Roadmap-Phase …
**Prüffragen:** 30 Sekunden ✔/✘ · deterministisch ✔/✘ · lokal ✔/✘
**Abnahmekriterien:**
1. …
**Risiko:** klein | mittel | hoch – Begründung
**PACE:**
- P: …
- A: …
- C: …
- E: …
- Auslöser: …
```

---

<a id="english"></a>
## English: PDCA with a PACE plan

**Applies from:** 3 Dec 2026 (after release 2026.12.01.9) · **Scope:** every change to the app, installers, MCP server, landing page and docs.

**Main goal:** every change is **planned, checked, reversible and documented**. Rosetta promises companies standards
and accountability; the same applies to how Rosetta itself is built.

- **PDCA** (Plan, Do, Check, Act) is the cycle every change goes through.
- **PACE** (the PACE framework: Primary, Alternate, Contingency, Emergency) is the layered fallback plan, fixed during **Plan**.

**Plan.** Write a short change card: goal in one sentence, scope check against the main goal and the priority order
(operations, compliance, management, IT), the three product questions (understood in 30 seconds, deterministic, local),
two to five acceptance criteria, a risk level and the PACE plan. Risk *small* (texts, docs, layout) needs no approval;
*medium* (new feature, new data fields, new MCP tools) needs Kev's approval; *high* (new outbound data flow, AI permissions,
approval log, signing, installers, costs) needs Kev's approval and an entry in `DATENSCHUTZ-UND-SICHERHEIT.md`.

**Do.** One branch per change, small steps. New features sit behind a switch (`features`). Data formats are only extended,
never renamed, so older versions can still read the files. German and English together. Changelog and docs in the same pull request.
Never commit keys, certificates, customer data or personal files.

**Check.** Builds pass (`web/quellen/build.py`, `pakete/bauen.py`, `app/paket.sh`, `landing/bauen.py` as relevant);
acceptance criteria shown in both languages; CSP not loosened, input check not bypassed (every new path of text to a model runs through the check in the app, rules only in `harness/regeln.json`), no new network access from the UI, AI permissions not widened;
new approvals appear in the approval log; for medium and high risk, data from the new version opens in the previous version.
`tests/bauen-und-pruefen.sh` builds and runs the automated checks for the approval log and rules (Playwright); all must pass.
Everything else is still checked by hand and recorded in the pull request. Every change also checks whether the two-page
information for data protection officers (German and English PDF, kept outside the repository) is still correct: data
flows, defaults, policies, retention, known limits. If not, it is rebuilt with the change; resolved limits are removed.

**Act.** Kev merges, releases and approves every push. A release bumps `COCKPIT_VERSION`, builds packages and checksums,
adds release notes, turns "Unreleased" in the changelog into the version, updates the README badge and both roadmaps.
After building, `pakete/update_signieren.py signieren` writes the signed `rosetta-update.json`, which goes into the release
(without it, installed apps do not see the release).
24 hours later: check downloads and checksums. Record one lesson learned; process changes go through PDCA themselves.

**PACE defaults.**
- **Primary:** branch, pull request, merge, GitHub release, landing page rebuilds automatically.
- **Alternate:** switch the feature off and ship a fix as `.N+1`, or ship only the affected platform.
- **Contingency:** the previous GitHub release stays downloadable; roll the landing page back in Netlify; data stays readable.
- **Emergency:** remove the release files (the landing page then shows "download coming soon"), publish a GitHub security
  advisory and a note on the landing page, tell users to switch AI off or return to the previous version, inform Kev at once.
- Define the trigger for each step in advance, e.g. "data loss or skippable mandatory rules → Contingency; any data leak → Emergency".
