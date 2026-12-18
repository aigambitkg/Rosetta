"""Lebende Regeln im MCP-Server: Die KI bekommt nur gültige Standards, mit Version. Ist die Kopie des Team-Standards
abgelaufen, steht ein klarer Hinweis dabei. Läuft ohne Netz und ohne App in einem Temp-Ordner."""
import datetime
import json
import os
import sys
import tempfile

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "mcp"))
import rosetta_mcp as m  # noqa: E402

fails = []


def check(cond, msg):
    print(("  ok    " if cond else "  FEHLER ") + msg)
    if not cond:
        fails.append(msg)


def write(root, folder, name, data):
    os.makedirs(os.path.join(root, folder), exist_ok=True)
    with open(os.path.join(root, folder, name), "w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False)


def data(res):
    return json.loads(res.split("\n", 1)[1])


def seal(days):
    now = datetime.datetime.now(datetime.timezone.utc)
    return {"until": (now + datetime.timedelta(days=days)).isoformat().replace("+00:00", "Z"), "renewed": (now - datetime.timedelta(days=20)).isoformat().replace("+00:00", "Z"), "days": 14}


with tempfile.TemporaryDirectory() as root:
    for d in ("tools", "vorlagen", "prompts", "ablaeufe", "auftraege", "einstellungen", "vorschlaege", "aufgaben", "protokolle", "anhaenge"):
        os.makedirs(os.path.join(root, d), exist_ok=True)
    rule = lambda t: [{"text": t, "pflicht": True}]  # noqa: E731
    write(root, "einstellungen", "standards.json", {"standards": [
        {"id": "s-gilt", "art": "prozess", "titel": "Angebote", "ablauf": "f-a", "version": 3, "verantwortlich": "Anna", "naechste_pruefung": "2027-12-01", "regeln": rule("Ab 5.000 € prüft eine zweite Person.")},
        {"id": "s-alt", "art": "prozess", "titel": "Angebote alt", "ablauf": "f-a", "status": "ausgelaufen", "regeln": rule("Alte Regel, gilt nicht mehr.")},
        {"id": "s-entwurf", "art": "prozess", "titel": "Angebote neu", "ablauf": "f-a", "status": "entwurf", "regeln": rule("Entwurf, gilt noch nicht.")},
        {"id": "s-ohne", "art": "prozess", "titel": "Ohne Angaben", "regeln": rule("Standard aus einer älteren Rosetta-Version.")}]})
    write(root, "ablaeufe", "f-a.json", {"id": "f-a", "titel": "Angebot senden", "status": "aktiv", "schritte": [{"art": "text", "text": "Hallo"}]})
    srv = m.Server(root)

    print("\nLebende Regeln (MCP)")
    r = data(srv.call("standards_lesen", {}))
    ids = [x["id"] for x in r["standards"]]
    check(ids == ["s-gilt", "s-ohne"], "standards_lesen nennt nur gültige Standards: Entwurf und ausgelaufener fehlen")
    check([x.get("version") for x in r["standards"]] == [3, 1], "jeder Standard trägt seine Version; ohne Angabe gilt Version 1")
    check("team_standard" not in r, "ohne Team-Standard gibt es keinen Hinweis")

    p = data(srv.call("ablauf_probelauf", {"id": "f-a"}))
    pts = [x for s in p["schritte"] for x in s.get("punkte", [])]
    check(len(pts) == 1 and "zweite Person" in pts[0], "Probelauf fragt nur die Regel des gültigen Standards ab")

    write(root, "einstellungen", "team-stand.json", {"stand": {"version": 4, "files": [], "siegel": seal(3)}})
    check("team_standard" not in data(srv.call("standards_lesen", {})), "Frische-Siegel gültig: kein Hinweis")
    write(root, "einstellungen", "team-stand.json", {"stand": {"version": 4, "files": [], "siegel": seal(-6)}})
    note = data(srv.call("standards_lesen", {})).get("team_standard", "")
    check("nicht mehr als aktuell bestätigt" in note and "geteilten Ordner" in note, "Frische-Siegel abgelaufen: klarer Hinweis an die KI")
    write(root, "einstellungen", "team-stand.json", {"stand": {"version": 4, "files": []}})
    check("team_standard" not in data(srv.call("standards_lesen", {})), "Team ohne Siegel (ältere Version): kein Fehlalarm")

print(("\nLebende Regeln (MCP): alle Prüfungen bestanden." if not fails else f"\nLebende Regeln (MCP): {len(fails)} Prüfung(en) fehlgeschlagen."))
sys.exit(1 if fails else 0)
