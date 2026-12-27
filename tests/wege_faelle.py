"""Tor C (Harness Schritt 3 C): Gleiche Eingaben und gleiche Entscheidungen ergeben immer denselben Weg.
Feste und mit festem Startwert gewürfelte Abläufe gehen durch drei Programme: die Oberfläche (web/rosetta.html), den
MCP-Probelauf in Python und den in JavaScript. Verlangt werden dieselben Beanstandungen, derselbe Weg, dieselben geprüften
Bedingungen und dieselben Texte. Gültige Abläufe führt die Oberfläche außerdem wirklich aus, Klick für Klick: Der gelaufene
Weg und die Laufspur müssen dem Probelauf entsprechen. Vorher: Seite bauen. Braucht node mit Playwright."""
import json
import os
import random
import shutil
import subprocess
import sys
import tempfile

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
sys.path.insert(0, os.path.join(ROOT, "mcp"))
sys.dont_write_bytecode = True
import bauen  # noqa: E402
import zipfile  # noqa: E402

NODE = shutil.which("node")
fails = []


def check(cond, msg):
    print(("  ok    " if cond else "  FEHLER ") + msg)
    if not cond:
        fails.append(msg)


# ---------- cases ----------
FELDER = [{"name": "Betrag", "pflicht": False}, {"name": "Land", "auswahl": ["Inland", "Ausland"], "pflicht": False}, {"name": "Notiz", "pflicht": False}]
WERTE = {"Betrag": ["", "4999,99", "5.000", "5000", "5.000,01", "zwölf", "-3", " 12 "], "Land": ["", "Inland", "Ausland"], "Notiz": ["", "x", "Eilig"]}


def fall(schritte, werte=None, entscheidungen=None, fehler=None, lauf=True, felder=None):
    return {"ablauf": {"titel": "Prüffall", "felder": FELDER if felder is None else felder, "schritte": schritte}, "werte": werte or {}, "entscheidungen": entscheidungen or {}, "fehler": fehler or [], "lauf": lauf}


def frage(name, antworten=("Ja", "Nein"), wenn=None):
    return dict({"art": "entscheidung", "text": f"{name}?", "antworten": list(antworten), "ergebnis": name}, **({"wenn": wenn} if wenn else {}))


def bed(feld, art, wert=""):
    return {"feld": feld, "art": art, "wert": wert}


def text(t="Text {{Betrag}}", wenn=None, ergebnis=""):
    return dict({"art": "text", "text": t, "ergebnis": ergebnis}, **({"wenn": wenn} if wenn else {}))


def feste():
    ja = [bed("Freigabe", "ist", "Ja")]
    out = [
        fall([frage("Freigabe"), text(wenn=ja), text("nein", [bed("freigabe", "ist", "nein")])], {"Betrag": "1"}, {"Freigabe": a}) for a in ("Ja", "Nein")]
    for v in WERTE["Betrag"]:
        out.append(fall([text(wenn=[bed("Betrag", k, "5000")]) for k in ("mindestens", "hoechstens", "ist", "ist_nicht")] + [text(wenn=[bed("Betrag", "leer")]), text(wenn=[bed("Betrag", "ausgefuellt")])], {"Betrag": v}))
    weg = {"wiederholen": 2, "dann": "weg", "name": "Panne"}
    for f in ([], ["Panne"]):
        out.append(fall([{"art": "kopieren", "text": "a", "bei_fehler": weg}, text("anders", [bed("Panne", "ist", "ja")]), text("gut", [bed("Panne", "ist", "nein")])], fehler=f))
    out += [
        fall([frage("Freigabe"), frage("Zweite", ("A", "B", "C"), ja), text("nur B", ja + [bed("Zweite", "ist", "B")])], None, {"Freigabe": "Nein"}),
        fall([frage("Freigabe"), text("x", None, "R"), text("{{R}} {{Freigabe}}")], None, {"Freigabe": "Ja"}),
        fall([frage("Freigabe"), text("offen", ja)], lauf=False),                                   # nothing decided yet
        fall([frage("Freigabe"), text("x", ja, "R"), text("{{R}}")], lauf=False),                   # result missing on one way
        fall([frage("A"), frage("a")], lauf=False), fall([frage("X", ("Ja",))], lauf=False), fall([frage("X", ("Ja", "ja"))], lauf=False), fall([frage("X", ("1", "2", "3", "4", "5"))], lauf=False),
        fall([frage("X", ("😀" * 80, "b")), frage("Y", ("😀" * 81, "b"))], lauf=False), fall([frage("Betrag")], lauf=False),
        fall([text(wenn=[bed("Später", "ist", "Ja")]), frage("Später")], lauf=False), fall([text(wenn=[bed("Land", "ist", "Mond")])], lauf=False),
        fall([text(wenn=[bed("Betrag", "mindestens", "viel")])], lauf=False), fall([text(wenn=[bed("Betrag", "etwa", "5")])], lauf=False), fall([text(wenn=["Unsinn", 7, None])], lauf=False),
        fall([text(wenn=[bed("Notiz", "leer")] * 4)], lauf=False), fall([text(wenn=[bed("", "ist", "x")])], lauf=False),
        fall([dict(text(), bei_fehler={"dann": "anhalten"})], lauf=False), fall([{"art": "kopieren", "text": "a", "bei_fehler": {"dann": "egal"}}], lauf=False), fall([{"art": "kopieren", "text": "a", "bei_fehler": {"dann": "weg"}}], lauf=False),
        fall([{"art": "kopieren", "text": "a", "bei_fehler": dict(weg, wiederholen=99)}], lauf=False), fall([{"art": "zaubern"}, frage("X")], lauf=False)]
    return out


def gewuerfelt(r, kaputt):
    """A flow of three to eight steps. kaputt: names, values and answers are also drawn wrongly."""
    schritte, namen, n = [], [], r.randint(3, 8)
    for i in range(n):
        wenn = []
        for _ in range(r.choice((0, 0, 1, 1, 2, 3))):
            quelle = r.choice(namen + [("Betrag", None), ("Land", ["Inland", "Ausland"]), ("Notiz", None)] + ([("Fremd", None), (f"E{i + 1}", ["Ja"])] if kaputt else []))
            art = r.choice(("ist", "ist_nicht", "leer", "ausgefuellt") + (("mindestens", "hoechstens") if quelle[1] is None else ()))
            wert = "" if art in ("leer", "ausgefuellt") else r.choice(quelle[1]) if quelle[1] else r.choice(("5000", "1.200,50", "0")) if art in ("mindestens", "hoechstens") or quelle[0] == "Betrag" else r.choice(("x", "eilig"))
            if kaputt and r.random() < .15:
                wert = r.choice(("", "Quatsch"))
            wenn.append(bed(quelle[0].upper() if r.random() < .2 else quelle[0], art, wert))
        k = r.choice(("entscheidung", "entscheidung", "text", "kopieren", "oeffnen", "aufgabe", "protokoll", "pruefen"))
        if k == "entscheidung":
            a = r.sample(("Ja", "Nein", "Später", "Rückfrage"), r.randint(2, 4))
            s = frage(f"E{i + 1}", a)
            namen.append((f"E{i + 1}", a))
        else:
            s = {"art": k, "text": r.choice(("fest", "{{Betrag}} für {{Land}}", "{{Notiz=nichts}}"))}
            if k == "oeffnen":
                s = {"art": k, "adresse": "https://beispiel.example/?q={{Notiz}}"}
            if k == "pruefen":
                s = {"art": k, "punkte": ["Punkt {{Betrag}}"]}
            if k in ("kopieren", "oeffnen") and r.random() < .5:
                s["bei_fehler"] = {"wiederholen": r.randint(0, 3), "dann": "weg", "name": f"F{i + 1}"}
                namen.append((f"F{i + 1}", ["ja", "nein"]))
        if wenn:
            s["wenn"] = wenn
        schritte.append(s)
    entscheidungen = {s["ergebnis"]: r.choice(s["antworten"]) for s in schritte if s["art"] == "entscheidung"}
    fehler = [s["bei_fehler"]["name"] for s in schritte if s.get("bei_fehler") and r.random() < .4]
    return fall(schritte, {k: r.choice(v) for k, v in WERTE.items()}, entscheidungen, fehler, lauf=not kaputt)


# ---------- the two servers ----------
class Server:
    def __init__(self, cmd, home):
        self.p = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.PIPE, env=dict(os.environ, HOME=home, USERPROFILE=home), bufsize=0)

    def probelauf(self, c):
        args = {"ablauf": c["ablauf"], "werte": c["werte"], "entscheidungen": c["entscheidungen"], "fehler": c["fehler"], "datum": "2026-12-27"}
        self.p.stdin.write(json.dumps({"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": "ablauf_probelauf", "arguments": args}}, ensure_ascii=False).encode() + b"\n")
        res = json.loads(self.p.stdout.readline())["result"]
        t = res["content"][0]["text"]
        return {"fehler": t} if res.get("isError") else json.loads(t[t.index("\n") + 1:])

    def zu(self):
        self.p.stdin.close()
        self.p.stdout.close()
        self.p.wait(10)


def aus_mcp(x):
    """The answer of a server in the words of the page."""
    if "fehler" in x:
        kopf = "Der Ablauf hat Fehler:\n- "
        return {"issues": x["fehler"][x["fehler"].index(kopf) + len(kopf):].split("\n- ") if kopf in x["fehler"] else [x["fehler"]]}
    wort = {"läuft": "ja", "entfällt": "nein", "offen": "offen"}
    return {"issues": [], "schritte": [{"weg": wort[s.get("weg", "läuft")], "tests": [b["erfuellt"] for b in s.get("bedingungen", [])], "wahl": s.get("entschieden", ""), "fehl": s.get("fehlgeschlagen", False),
                                        "text": s.get("adresse") if s["art"] == "oeffnen" else s.get("frage") if s["art"] == "entscheidung" else s.get("text")} for s in x["schritte"]]}


print("\nWege (Tor C)")
r = random.Random(20261227)
FAELLE = feste() + [gewuerfelt(r, False) for _ in range(120)] + [gewuerfelt(r, True) for _ in range(120)]
with tempfile.TemporaryDirectory() as tmp:
    home, daten = os.path.join(tmp, "home"), os.path.join(tmp, "daten")
    os.makedirs(home)
    for sub in ("tools", "vorlagen", "prompts", "ablaeufe", "einstellungen", "auftraege", "vorschlaege", "aufgaben", "protokolle", "anhaenge"):
        os.makedirs(os.path.join(daten, sub))
    with zipfile.ZipFile(bauen.bauen(os.path.join(tmp, "Rosetta.mcpb"))) as z:
        z.extractall(os.path.join(tmp, "erweiterung"))
    ein, aus = os.path.join(tmp, "ein.json"), os.path.join(tmp, "aus.json")
    with open(ein, "w", encoding="utf-8") as fh:
        json.dump(FAELLE, fh, ensure_ascii=False)
    seite = subprocess.Popen([NODE, os.path.join(ROOT, "tests", "wege-seite.js"), ein, aus])
    antworten = []
    for cmd in ([sys.executable, os.path.join(ROOT, "mcp", "rosetta_mcp.py")], [NODE, os.path.join(tmp, "erweiterung", "server.js")]):
        s = Server(cmd + ["--daten", daten], home)
        antworten.append([s.probelauf(c) for c in FAELLE])
        antworten.append([s.probelauf(c) for c in FAELLE[:60]])
        s.zu()
    if seite.wait(600):
        sys.exit("Die Oberfläche hat nicht geantwortet.")
    with open(aus, encoding="utf-8") as fh:
        ui = json.load(fh)

py, py2, js, js2 = antworten
check(py[:60] == py2 and js[:60] == js2, "derselbe Aufruf noch einmal ergibt dieselbe Antwort")
check(py == js, f"{len(FAELLE)} Fälle: beide MCP-Server antworten gleich")
schlecht = []
for i, (c, a, b) in enumerate(zip(FAELLE, ui["faelle"], map(aus_mcp, py))):
    if a["issues"] != b["issues"]:
        schlecht.append((i, "Beanstandungen", a["issues"], b["issues"]))
    elif not a["issues"]:
        for k, (x, y) in enumerate(zip(a["schritte"], b["schritte"])):
            for feld in ("weg", "tests", "wahl", "fehl") + (("text",) if y["text"] is not None and x.get("text") is not None else ()):
                if x[feld] != y[feld]:
                    schlecht.append((i, f"Schritt {k + 1} {feld}", x[feld], y[feld]))
for x in schlecht[:8]:
    print("        ", json.dumps(x, ensure_ascii=False)[:400])
check(not schlecht, "Oberfläche und MCP: dieselben Beanstandungen, derselbe Weg, dieselben Bedingungen und Texte")
gueltig = [i for i, a in enumerate(ui["faelle"]) if not a["issues"]]
beanstandet = len(FAELLE) - len(gueltig)
check(len(gueltig) > 100 and beanstandet > 60, f"beide Seiten sind gut vertreten ({len(gueltig)} gültig, {beanstandet} beanstandet)")
check(all(a["rund"] for a in ui["faelle"]), "Speichern und Laden ändert keinen Ablauf")
spur = {x["lauf"]: x for x in ui["spur"]["laeufe"]}
gelaufen, falsch, entfallen, anders = 0, [], 0, 0
for i in gueltig:
    a = ui["faelle"][i]
    if not FAELLE[i]["lauf"]:
        continue
    gelaufen += 1
    soll = [k + 1 for k, s in enumerate(a["schritte"]) if s["weg"] == "ja"]
    entfallen += len(soll) < len(a["schritte"])
    anders += any(s["fehl"] for s in a["schritte"])
    lauf = a.get("lauf") or {}
    sp = spur.get(lauf.get("nummer"))
    mehrere = any(s.get("wenn") or s["art"] == "entscheidung" or s.get("bei_fehler") for s in FAELLE[i]["ablauf"]["schritte"])
    if lauf.get("ende") != "done" or lauf.get("weg") != soll or bool(sp) != mehrere or (sp and (sp["weg"] != soll or sp["luecken"] or sp["ende"] != "fertig")):
        falsch.append((i, soll, lauf, sp))
for x in falsch[:5]:
    print("        ", json.dumps(x, ensure_ascii=False)[:500])
check(not falsch and gelaufen > 100, f"{gelaufen} Abläufe wirklich ausgeführt: gelaufener Weg und Laufspur wie im Probelauf ({entfallen} mit entfallenen Schritten, {anders} mit anderem Weg nach Fehler)")
check(not ui["spur"]["fehler"] and not ui["errors"], "Laufspur unverändert, keine Fehler in der Oberfläche " + str(ui["errors"])[:200])
print(f"\n{len(fails)} Fehler." if fails else "\nAlles bestanden.")
sys.exit(1 if fails else 0)
