<!-- Ablauf: docs/ENTWICKLUNGSPROZESS.md (PDCA mit PACE-Plan) · Process: docs/ENTWICKLUNGSPROZESS.md -->

## Plan

**Ziel / Goal:**

**Scope:** Operations | Compliance | Management | IT

**Prüffragen / Product questions:** 30 Sekunden verständlich ☐ · deterministisch ☐ · lokal ☐

**Abnahmekriterien / Acceptance criteria:**
1.

**Risiko / Risk:** klein | mittel | hoch

**PACE:**
- P (Primär / Primary):
- A (Alternative / Alternate):
- C (Notfallplan / Contingency):
- E (Not-Aus / Emergency):
- Auslöser / Trigger:

## Do

Was wurde geändert? / What changed?

## Check

- [ ] Baut ohne Fehler / builds pass (`web/quellen/build.py`, ggf. `pakete/bauen.py`, `app/paket.sh`, `landing/bauen.py`)
- [ ] Automatische Prüfungen bestanden / automated checks pass (`tests/bauen-und-pruefen.sh`)
- [ ] Abnahmekriterien vorgeführt, Deutsch und Englisch / acceptance criteria shown in DE and EN
- [ ] CSP nicht gelockert, kein neuer Netzwerkzugriff der Oberfläche / CSP not loosened, no new network access
- [ ] KI-Rechte nicht erweitert, `ohne_klick` und `cloud_erlaubt` nur durch Menschen / AI permissions unchanged
- [ ] Neue Freigaben stehen im Freigabe-Protokoll / new approvals are logged
- [ ] Bei mittel/hoch: Daten mit der Vorversion geöffnet / medium/high: data opens in previous version
- [ ] Changelog („Unveröffentlicht“) und betroffene Doku aktualisiert / changelog and docs updated
- [ ] Info für Datenschutzbeauftragte (PDF, DE und EN) geprüft, bei Bedarf neu erstellt / DPO information sheet checked, rebuilt if needed
- [ ] Keine Schlüssel, Zertifikate, Kunden- oder Personendaten / no secrets or personal data

## Act

Lernpunkt / Lesson learned:
