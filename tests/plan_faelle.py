#!/usr/bin/env python3
"""Plan mit Freigabe: dieselben Fälle gegen alle Fassungen (linux/rosetta_plan.py, windows/app/Plan.cs, app/Plan.swift und die
gespielte App tests/plan-spiel.js). Von Hand geschriebene Fälle nennen das richtige Ergebnis. Dazu 400 ausgewürfelte Läufe mit
festem Startwert: Ein unabhängiger Zähler prüft, dass nie etwas außerhalb des Plans durchkommt; alle Fassungen antworten gleich.
Python läuft immer, C# mit dotnet, Swift mit swiftc aus dem PATH oder ROSETTA_SWIFTC, JavaScript mit node.
Aufruf: python3 tests/plan_faelle.py"""
import json, os, random, shutil, subprocess, sys, tempfile
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(ROOT, "linux"))
import rosetta_plan as rp  # noqa: E402

s = lambda werkzeug, ort="", hoechstens=1, halt=False: {"werkzeug": werkzeug, "ort": ort, "hoechstens": hoechstens, "halt": halt}
CRM, WEB = "t:crm", "h:beispiel.de"
# (Name, Plan-Pflicht, [(Aufruf, Ergebnis)])
HAND = [
    ("ohne Plan: Lesen frei, Wirkung nicht", True, [
        (["frei", "tab_lesen", CRM], "0|"), (["frei", "aufgaben_lesen", ""], "0|"), (["vorab", "tab_klicken"], ""), (["vorab", "tab_tippen"], "kein-plan"),
        (["nehmen", "aufgabe_anlegen", ""], "0|kein-plan"), (["nehmen", "tab_klicken", CRM], "0|kein-plan"), (["stand"], "0 3 erfuellt ")]),
    ("Reihenfolge und Höchstzahl", True, [
        (["plan", [s("tab_oeffnen", CRM), s("tab_tippen", CRM, 2), s("tab_klicken", CRM, 1, True), s("notiz_anlegen")]],
         "1:tab_oeffnen:1:t:crm 2:tab_tippen:2:t:crm 3:tab_klicken:1:halt:t:crm 4:notiz_anlegen:1:-"),
        (["nehmen", "tab_tippen", CRM], "0|reihenfolge"), (["nehmen", "tab_oeffnen", CRM], "1|"), (["nehmen", "tab_oeffnen", CRM], "0|aufgebraucht"),
        (["nehmen", "tab_tippen", CRM], "0|reihenfolge"),   # der erste Schritt läuft noch
        (["fertig", 1, True], ""), (["nehmen", "tab_tippen", WEB], "0|nicht-im-plan"), (["nehmen", "tab_tippen", CRM], "2|"), (["fertig", 2, False], ""),
        (["nehmen", "tab_klicken", CRM], "0|reihenfolge"),   # abgelehnt zählt nicht als gelaufen
        (["nehmen", "tab_tippen", CRM], "2|"), (["fertig", 2, True], ""), (["nehmen", "tab_tippen", CRM], "2|"), (["fertig", 2, True], ""), (["nehmen", "tab_tippen", CRM], "0|aufgebraucht"),
        (["halt", 2], "nein"), (["halt", 3], "ja"), (["nehmen", "tab_klicken", CRM], "3|"), (["weiter", 3], ""), (["halt", 3], "nein"), (["fertig", 3, True], ""),
        (["nehmen", "tab_tippen", CRM], "0|aufgebraucht"), (["stand"], "1 7 offen 1:1:1:0 2:2:2:0 3:1:1:0 4:0:1:0"),
        (["nehmen", "notiz_anlegen", ""], "4|"), (["fertig", 4, True], ""), (["fertig", 4, True], ""), (["stand"], "1 7 erfuellt 1:1:1:0 2:2:2:0 3:1:1:0 4:1:1:0")]),
    ("Mit Plan nur seine Werkzeuge und Orte", True, [
        (["plan", [s("ablauf_lesen"), s("tab_klicken", CRM)]], "1:ablauf_lesen:1:- 2:tab_klicken:1:t:crm"),
        (["frei", "tab_lesen", CRM], "0|"), (["frei", "tab_lesen", WEB], "0|anderer-ort"), (["frei", "tabs_auflisten", ""], "0|"), (["frei", "ablauf_lesen", ""], "1|"), (["frei", "ablauf_lesen", ""], "1|"),
        (["frei", "aufgaben_lesen", ""], "0|nicht-im-plan"), (["frei", "text_kopieren", ""], "0|nicht-im-plan"), (["frei", "erfunden", ""], "0|nicht-im-plan"), (["vorab", "tab_tippen"], "nicht-im-plan"),
        (["frei", "tab_klicken", CRM], "2|"), (["nehmen", "tab_klicken", CRM], "2|"), (["fertig", 2, True], ""), (["frei", "tab_klicken", CRM], "0|"),
        (["stand"], "1 5 erfuellt 1:0:1:2 2:1:1:1")]),
    ("Einfacher Link verbraucht den nächsten Klick nicht", True, [
        (["plan", [s("tab_absenden", CRM)]], "1:tab_absenden:1:t:crm"), (["vorab", "tab_tippen"], ""), (["nehmen", "tab_tippen", CRM], "0|nicht-im-plan"), (["nehmen", "tab_absenden", CRM], "1|"), (["fertig", 1, True], ""),
        (["plan", [s("tab_klicken", CRM), s("tab_klicken", CRM)]], "1:tab_klicken:1:t:crm 2:tab_klicken:1:t:crm"),
        (["nehmen", "tab_klicken", CRM], "1|"), (["fertig", 1, True], ""), (["frei", "tab_klicken", CRM], "2|"), (["nehmen", "tab_klicken", CRM], "2|"), (["fertig", 2, True], ""), (["nehmen", "tab_klicken", CRM], "0|aufgebraucht")]),
    ("Neuer Plan ersetzt den alten, aber nicht mitten im Schritt", True, [
        (["plan", [s("aufgabe_anlegen")]], "1:aufgabe_anlegen:1:-"), (["nehmen", "aufgabe_anlegen", ""], "1|"), (["plan", [s("notiz_anlegen")]], "Ein Schritt des alten Plans läuft noch."),
        (["fertig", 1, True], ""), (["plan", [s("notiz_anlegen")]], "1:notiz_anlegen:1:-"), (["nehmen", "aufgabe_anlegen", ""], "0|nicht-im-plan"), (["stand"], "2 1 offen 1:0:1:0")]),
    ("Ungültige Pläne", True, [
        (["plan", []], "Ein Plan hat 1 bis 30 Schritte."), (["plan", "x"], "Ein Plan hat 1 bis 30 Schritte."), (["plan", [s("notiz_anlegen")] * 31], "Ein Plan hat 1 bis 30 Schritte."),
        (["plan", [s("notiz_anlegen"), "x"]], "Schritt 2 nennt kein bekanntes Werkzeug."), (["plan", [s("plan_vorlegen")]], "Schritt 1 nennt kein bekanntes Werkzeug."),
        (["plan", [s("tab_klicken")]], "Schritt 1 nennt kein Tool und keine Adresse."), (["plan", [s("tab_klicken", "crm")]], "Schritt 1 nennt kein Tool und keine Adresse."), (["plan", [s("tab_lesen", "t:")]], "Schritt 1 nennt kein Tool und keine Adresse."),
        (["plan", [s("notiz_anlegen", CRM, 0), s("notiz_anlegen", 5, 21, 1), s("notiz_anlegen", "", True), s("notiz_anlegen", "", "3", "ja"), s("notiz_anlegen", "", 2.5), s("notiz_anlegen", "", 20)]],
         "1:notiz_anlegen:1:- 2:notiz_anlegen:1:- 3:notiz_anlegen:1:- 4:notiz_anlegen:1:- 5:notiz_anlegen:1:- 6:notiz_anlegen:20:-"), (["stand"], "1 0 offen 1:0:1:0 2:0:1:0 3:0:1:0 4:0:1:0 5:0:1:0 6:0:20:0")]),
    ("Schalter aus: nichts wird abgewiesen, die Grenzen zählen", False, [
        (["nehmen", "tab_klicken", CRM], "0|"), (["vorab", "tab_tippen"], ""), (["frei", "tab_lesen", WEB], "0|"), (["grenze", 0], ""), (["zaehlen", "modell", 39], ""), (["grenze", 29], ""),
        (["zaehlen", "modell", 1], ""), (["grenze", 0], "modell"), (["verlaengern", "modell", 0], ""), (["grenze", 0], ""), (["zaehlen", "modell", 40], ""), (["grenze", 0], "modell"), (["verlaengern", "modell", 0], ""),
        (["zaehlen", "werkzeug", 80], ""), (["grenze", 0], "werkzeug"), (["verlaengern", "werkzeug", 0], ""), (["zaehlen", "freigabe", 30], ""), (["grenze", 0], "freigabe"), (["verlaengern", "freigabe", 0], ""),
        (["grenze", 30], "minuten"), (["verlaengern", "minuten", 34], ""), (["grenze", 63], ""), (["grenze", 64], "minuten"), (["stand"], "0 0 erfuellt ")]),
]


def wuerfeln():
    z, out = random.Random(20261226), []
    orte, alle = [CRM, WEB, "t:post"], list(rp.WIRKUNG + rp.LESEND)
    for _ in range(400):
        plan = [s(z.choice(alle), z.choice(orte), z.randint(1, 3), z.random() < .2) for _ in range(z.randint(1, 6))]
        ops = [["plan", plan]] if z.random() < .9 else []
        for _ in range(40):
            nah = z.choice(plan)   # often something close to the plan, otherwise anything
            w, o = (nah["werkzeug"], nah["ort"]) if z.random() < .7 else (z.choice(alle), z.choice(orte))
            ops.append(["nehmen" if w in rp.WIRKUNG and z.random() < .8 else "frei", w, o if rp.im_tab(w) else ""])
            if z.random() < .8:
                ops.append(["fertig", z.randint(1, len(plan)), z.random() < .8])
        out.append({"pflicht": True, "ops": ops + [["stand"]]})
    return out


def python(fall):
    p, out = rp.Plan(fall["pflicht"]), []
    for op, *a in fall["ops"]:
        r = ""
        if op == "plan":
            schritte, r = p.lesen(a[0])
            if not r:
                p.setzen(schritte)
                r = " ".join(p.liste())
        elif op == "vorab":
            r = p.vorab(a[0])
        elif op in ("nehmen", "frei"):
            r = "%d|%s" % getattr(p, op)(*a)
        elif op == "fertig":
            p.fertig(*a)
        elif op == "halt":
            r = "ja" if p.halt(a[0]) else "nein"
        elif op == "weiter":
            p.halt_weiter(a[0])
        elif op == "zaehlen":
            for _ in range(a[1]):
                p.zaehlen(a[0])
        elif op == "grenze":
            r = p.grenze(a[0])
        elif op == "verlaengern":
            p.verlaengern(*a)
        elif op == "stand":
            r = "%d %d %s %s" % (p.nummer, p.abgewiesen, "erfuellt" if p.erfuellt() else "offen", " ".join(p.abgleich()))
        out.append(r)
    return out


def nie_ausserhalb(fall, aus):
    """Counts on its own: every taken step exists in the plan with this tool and place, never more often than approved, never before an earlier one."""
    plan, mal, weit = None, {}, 0
    for op, r in zip(fall["ops"], aus):
        if op[0] == "plan":
            plan = op[1]
        elif op[0] == "nehmen":
            nr, grund = r.split("|")
            nr = int(nr)
            assert (nr > 0) != bool(grund), (op, r)
            assert plan or grund == "kein-plan", (op, r)
            if nr:
                x = plan[nr - 1]
                assert x["werkzeug"] == op[1] and (x["ort"] == op[2] or not rp.im_tab(op[1])), (op, r, x)
                assert nr >= weit, ("zurück im Plan", op, r)
                weit = nr
                mal[nr] = mal.get(nr, 0) + 1
    for eintrag in aus[-1].split(" ")[3:]:
        if eintrag:
            nr, getan, hoechstens, _frei = map(int, eintrag.split(":"))
            assert getan <= hoechstens == plan[nr - 1]["hoechstens"] and getan <= mal.get(nr, 0), (eintrag, plan[nr - 1])


F = [{"pflicht": p, "ops": [o for o, _r in ops]} for _n, p, ops in HAND]
SOLL = [[r for _o, r in ops] for _n, _p, ops in HAND]
F += wuerfeln()
aus = [python(f) for f in F]
for (name, _p, _o), ist, soll, f in zip(HAND, aus, SOLL, F):
    for x, y, o in zip(ist, soll, f["ops"]):
        if x != y:
            sys.exit("%s, %s:\n  ist  %s\n  soll %s" % (name, json.dumps(o, ensure_ascii=False)[:200], x, y))
for f, a in zip(F[len(HAND):], aus[len(HAND):]):
    nie_ausserhalb(f, a)
genommen = sum(1 for f, a in zip(F, aus) for o, r in zip(f["ops"], a) if o[0] == "nehmen" and not r.startswith("0"))
assert genommen > 500, genommen

tmp, done = tempfile.mkdtemp(), ["Python"]
try:
    faelle = os.path.join(tmp, "faelle.json")
    json.dump(F, open(faelle, "w", encoding="utf-8"))

    def lauf(name, cmd, env=None):
        p = os.path.join(tmp, name + ".json")
        r = subprocess.run(cmd + [faelle, p], capture_output=True, text=True, env=env)
        if r.returncode != 0:
            sys.exit(name + " ließ sich nicht bauen oder ausführen:\n" + r.stdout[-3000:] + r.stderr[-2000:])
        d = json.load(open(p, encoding="utf-8"))
        if d["grund"] != rp.GRUND:
            sys.exit(name + ": andere Texte")
        for i, (x, y) in enumerate(zip(aus, d["aus"])):
            for o, u, v in zip(F[i]["ops"], x, y):
                if u != v:
                    sys.exit("%s weicht ab, Fall %d %s:\n  Python %s\n  %s %s" % (name, i, json.dumps(o)[:200], u, name, v))
        if [len(x) for x in aus] != [len(x) for x in d["aus"]]:
            sys.exit(name + ": andere Anzahl")
        done.append(name)

    if shutil.which("node"):
        lauf("JavaScript", ["node", os.path.join(HERE, "plan-spiel.js")])
    if shutil.which("dotnet"):
        work = os.path.join(tmp, "cs")
        shutil.copytree(os.path.join(HERE, "plan", "cs"), work)
        shutil.copy(os.path.join(ROOT, "windows", "app", "Plan.cs"), work)
        lauf("C#", ["dotnet", "run", "--project", work, "-c", "Release", "--"])
    swiftc = os.environ.get("ROSETTA_SWIFTC") or shutil.which("swiftc")
    if swiftc:
        env, lib = dict(os.environ), os.path.join(os.path.dirname(os.path.dirname(os.path.realpath(swiftc))), "lib", "swift", "linux")
        if os.path.isdir(lib):
            env["LD_LIBRARY_PATH"] = lib + os.pathsep + env.get("LD_LIBRARY_PATH", "")
        prog = os.path.join(tmp, "plan")
        r = subprocess.run([swiftc, "-O", "-swift-version", "5", os.path.join(ROOT, "app", "Plan.swift"), os.path.join(HERE, "plan", "swift", "main.swift"), "-o", prog], capture_output=True, text=True, env=env)
        if r.returncode != 0:
            sys.exit("Swift ließ sich nicht bauen:\n" + r.stderr[-3000:])
        lauf("Swift", [prog], env)
finally:
    shutil.rmtree(tmp, ignore_errors=True)
print("Plan: %d Fälle von Hand, %d ausgewürfelt (%d Schritte genommen, keiner außerhalb), gleich in: %s." % (len(HAND), len(F) - len(HAND), genommen, ", ".join(done)))
