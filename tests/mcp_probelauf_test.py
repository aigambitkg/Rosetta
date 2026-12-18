"""MCP-Probelauf: zeigt den Schritt "Pflicht-Regeln bestätigen" wie der echte Lauf in Rosetta (runResolve in ablauf-ui.js).
Läuft ohne Netz und ohne App: legt einen Datenordner in einem Temp-Ordner an und ruft den Server direkt auf."""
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


def probe(srv, **a):
    res = srv.call("ablauf_probelauf", a)
    return json.loads(res.split("\n", 1)[1])


with tempfile.TemporaryDirectory() as root:
    for d in ("tools", "vorlagen", "prompts", "ablaeufe", "auftraege", "einstellungen", "vorschlaege", "aufgaben", "protokolle", "anhaenge"):
        os.makedirs(os.path.join(root, d), exist_ok=True)
    write(root, "tools", "crm.json", {"id": "crm", "name": "CRM", "adresse": "https://crm.example.com/",
                                     "regeln": [{"text": "Jeder Kontakt bekommt eine Quelle.", "pflicht": True}, {"text": "Notiz kurz halten.", "pflicht": False}]})
    write(root, "einstellungen", "standards.json", {"standards": [
        {"id": "s-angebot", "art": "prozess", "titel": "Angebote", "ablauf": "f-angebot", "verweise": [{"regelwerk": "HGB", "stelle": "§ 257"}],
         "regeln": [{"text": "Ab 5.000 € netto prüft eine zweite Person.", "pflicht": True}, {"text": "Nach 5 Werktagen nachfassen.", "pflicht": False}]},
        {"id": "s-fremd", "art": "prozess", "titel": "Fremd", "ablauf": "anderer", "regeln": [{"text": "Gehört nicht hierher.", "pflicht": True}]}]})
    write(root, "ablaeufe", "f-ohne.json", {"id": "f-ohne", "titel": "Kontakt anlegen", "status": "aktiv",
                                            "felder": [{"name": "Firma", "pflicht": True}], "schritte": [{"art": "oeffnen", "tool": "crm"}]})
    write(root, "ablaeufe", "f-angebot.json", {"id": "f-angebot", "titel": "Angebot senden", "status": "aktiv", "felder": [{"name": "Kunde"}, {"name": "Betrag netto"}],
                                               "schritte": [{"art": "text", "titel": "Dateiname", "text": "Angebot_{{Kunde}}"},
                                                            {"art": "pruefen", "titel": "Vor dem Versand", "punkte": ["Gültig bis steht drin"], "toolregeln": "crm"}]})
    write(root, "ablaeufe", "f-frei.json", {"id": "f-frei", "titel": "Ohne Regeln", "status": "aktiv", "schritte": [{"art": "text", "text": "Hallo"}]})
    srv = m.Server(root)

    print("\nMCP-Probelauf")
    r = probe(srv, id="f-ohne", werte={"Firma": "Muster GmbH"})
    last = r["schritte"][-1]
    check([s["titel"] for s in r["schritte"]][-1] == "Pflicht-Regeln bestätigen", "Tool mit Pflicht-Regel ohne Checkliste: Pflicht-Schritt steht am Ende")
    check(last["art"] == "pruefen" and last["automatisch"] is False and last["von_rosetta_ergaenzt"] is True, "Schritt ist eine Checkliste für einen Menschen")
    check(any("Jeder Kontakt bekommt eine Quelle." in p for p in last["punkte"]) and not any("Notiz kurz" in p for p in last["punkte"]), "nur Pflicht-Regeln, keine Empfehlungen")

    r = probe(srv, id="f-angebot", werte={"Kunde": "Beispiel AG", "Betrag netto": "6000"})
    last = r["schritte"][-1]
    check(last["titel"] == "Pflicht-Regeln bestätigen" and len(last["punkte"]) == 1 and "zweite Person" in last["punkte"][0],
          "Standard am Ablauf: Regel kommt dazu; Tool-Regel aus der Checkliste wird nicht doppelt genannt")
    check(last.get("dient") == ["HGB § 257"], "Compliance-Verweise des Standards stehen am Schritt (dient)")
    check(not any("Gehört nicht hierher" in p for s in r["schritte"] for p in s.get("punkte", [])), "Standards anderer Abläufe zählen nicht")

    r = probe(srv, id="f-frei")
    check(all(s["titel"] != "Pflicht-Regeln bestätigen" for s in r["schritte"]), "Ablauf ohne Regeln: kein zusätzlicher Schritt")

    r = probe(srv, ablauf={"titel": "Neu", "schritte": [{"art": "oeffnen", "tool": "crm"}]})
    check(r["schritte"][-1]["titel"] == "Pflicht-Regeln bestätigen", "Auch ein ungespeicherter Entwurf zeigt den Pflicht-Schritt")

    # Auswahlwerte mit Komma (DSGVO-Paket: "Nein, alles kann gelöscht werden") gelten als ein Wert
    fk = m.norm_flow({"id": "f-komma", "titel": "Komma", "status": "aktiv", "felder": [{"name": "Pflicht", "pflicht": True, "auswahl": ["Nein, alles kann gelöscht werden", "Ja, ein Teil muss aufbewahrt werden"]}],
                      "schritte": [{"art": "text", "text": "{{Pflicht}}"}]})
    check(m.value_issues(None, fk, {m.norm_key("Pflicht"): "Nein, alles kann gelöscht werden"}) == [], "Auswahlwert mit Komma wird angenommen")
    check(len(m.value_issues(None, fk, {m.norm_key("Pflicht"): "Nein"})) == 1, "Teil eines Auswahlwerts wird abgelehnt")

    # Inventar: tools_auflisten nennt den Steckbrief, tool_vorschlagen nimmt einen Steckbrief mit, unbekannte Werte fallen weg
    write(root, "tools", "notion.json", {"id": "notion", "name": "Notion", "steckbrief": {"art": "kifunktion", "ki_funktion": "Notion AI", "speicherort": "USA", "datenarten": ["intern", "geheim"], "status": "erfunden"}})
    srv = m.Server(root)
    tools = json.loads(srv.call("tools_auflisten", {}).split("\n", 1)[1])
    nt = [t for t in tools if t["id"] == "notion"][0]
    check(nt.get("steckbrief") == {"art": "kifunktion", "ki_funktion": "Notion AI", "speicherort": "USA", "datenarten": ["intern"]}, "tools_auflisten nennt den Steckbrief ohne unbekannte Werte")
    check("steckbrief" not in [t for t in tools if t["id"] == "crm"][0], "Tool ohne Steckbrief bleibt, wie es war")
    srv.call("tool_vorschlagen", {"name": "Perplexity", "steckbrief": {"art": "ki", "anbieter": "Perplexity AI", "speicherort": "USA", "ki_risikoklasse": "keine", "stand": "2026-01-01"}})
    prop = [json.load(open(os.path.join(root, "vorschlaege", n), encoding="utf-8")) for n in os.listdir(os.path.join(root, "vorschlaege"))]
    check(len(prop) == 1 and prop[0]["daten"].get("steckbrief") == {"art": "ki", "anbieter": "Perplexity AI", "speicherort": "USA"}, "tool_vorschlagen legt den Steckbrief nur als Vorschlag ab")

print(("\nMCP-Probelauf: alle Prüfungen bestanden." if not fails else f"\nMCP-Probelauf: {len(fails)} Prüfung(en) fehlgeschlagen."))
sys.exit(1 if fails else 0)
