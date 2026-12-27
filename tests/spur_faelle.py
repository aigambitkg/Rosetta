#!/usr/bin/env python3
"""Laufspur: dieselben Schritte gegen die drei Fassungen (linux/rosetta_spur.py, windows/app/Spur.cs, app/Spur.swift).
Uhr und Zufallswert sind fest, also müssen Ergebnisse, Live-Zeilen und Dateien Byte für Byte gleich sein. Python läuft immer,
C# mit dotnet, Swift mit swiftc aus dem PATH oder aus ROSETTA_SWIFTC. Aufruf: python3 tests/spur_faelle.py"""
import hashlib, json, os, shutil, subprocess, sys, tempfile
from datetime import datetime, timezone
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(ROOT, "linux"))
import rosetta_spur as rl  # noqa: E402

L1, L2 = "L20261224-120501-0a1b2c", "L20270101-000000-ffffff"
inh = lambda lauf, nr=1, was="frage", iv="A" * 16, ct="QUJD+/==": '{"lauf":"%s","schritt":%d,"was":"%s","iv":"%s","ct":"%s"}' % (lauf, nr, was, iv, ct)
F = [
    {"tu": "datei", "name": "laufspur/2025-10.jsonl", "text": "alt\n"}, {"tu": "datei", "name": "laufspur/2025-12.jsonl", "text": "bleibt\n"},
    {"tu": "datei", "name": "laufspur/notiz.txt", "text": "fremde Datei\n"}, {"tu": "datei", "name": "laufspur/2020-01.jsonl.bak", "text": "x"},
    {"tu": "aufraeumen", "zeit": "2026-12-24T12:05:01.007Z", "monate": 12}, {"tu": "aufraeumen", "monate": 5},
    {"tu": "beginn", "zufall": "0a1b2c", "daten": {"weg": "chat", "modell": "qwen3:8b", "anbieter": "lokal", "ort": "geraet", "pseudonym": True, "inhalte": False}},
    # Eingaben, die nicht in die Spur dürfen: Text mit Umlaut, Zeichen über 16 Bit, Zeilenumbruch, Anführungszeichen, zu lang, unbekanntes Feld, falsche Art
    {"tu": "start", "zeit": "2026-12-24T12:05:02.999Z", "art": "werkzeug", "von": "oberflaeche", "daten": {"werkzeug": "Tools öffnen\n\"x\" 😀e\u0301\\", "ziel": "a" * 200, "geheim": "Text", "seite": 5, "zeichen": "7"}},
    {"tu": "start", "art": "tab", "daten": {"ziel": "😀" * 90, "tab": 3, "zeichen": -1, "texte": True, "regeln": 1.5, "dauer_ms": 10 ** 12, "zeichen_gesendet": 10 ** 12 - 1, "entfernt": 0, "freigabe": 1, "seite": ""}},
    {"tu": "start", "art": "freigabe", "daten": {"frage": "klick", "treffer": ["a", "", 3, None, "b c"], "quellen": [], "werkzeuge": ["w%d" % i for i in range(250)]}},
    {"tu": "ende", "nr": 3, "daten": {"antwort": "ja", "freigabe": False}}, {"tu": "ende", "nr": 3, "daten": {}}, {"tu": "ende", "nr": 99, "daten": {}},
    {"tu": "eintrag", "art": "pruefung", "daten": {"urteil": "frei", "treffer": [], "fassung": "2026-12-20.1"}},
    {"tu": "eintrag", "art": "plan", "daten": {"aktion": "freigegeben", "plan": 1, "planschritte": ["1:tab_tippen:t:crm:2:halt", "2:notiz_anlegen:-:1"], "zweck": "Text", "geaendert": True}},
    {"tu": "eintrag", "art": "plan", "daten": {"aktion": "abgewiesen", "grund": "nicht-im-plan", "abgewiesen": 1, "planschritt": 0, "link": False, "planpflicht": True}},
    {"tu": "eintrag", "art": "weg", "von": "oberflaeche", "daten": {"bedingungen": ["1:ja", "2:nein", 3, "Müller"], "ablaufschritt": 2, "versuch": 1, "aktion": "mail", "ergebnis": "fehler", "grund": "person", "frage": "", "wortlaut": "x"}},
    {"tu": "ende", "nr": 2, "daten": {"ergebnis": "ok"}}, {"tu": "ende", "nr": 1, "daten": {"ergebnis": "ok"}}, {"tu": "eintrag", "art": "pruefung", "von": "oberflaeche"},
    # Stromausfall mitten in der Zeile: die nächste Zeile beginnt neu und schließt an die letzte ganze an
    {"tu": "datei", "name": "laufspur/2026-12.jsonl", "text": '{"v":1,"zeit":"2026-12'}, {"tu": "start", "art": "modell", "daten": {"nachrichten": 4}},
    {"tu": "ende", "nr": 8, "daten": {"zeichen": 12}}, {"tu": "schluss", "daten": {"ergebnis": "ok", "schritte": 999}},
    # neuer Monat: neue Datei, die Kette geht weiter
    {"tu": "beginn", "zeit": "2027-01-01T00:00:00.000Z", "zufall": "ffffff"}, {"tu": "schluss"},
    {"tu": "aufraeumen", "monate": 3}, {"tu": "aufraeumen", "zeit": "2027-04-30T23:59:59.999Z", "monate": 3},
    # Inhalte: nur verschlüsselte Zeilen, 30 Tage
    {"tu": "inhalt", "zeit": "2026-12-01T08:00:00.000Z", "zeile": inh(L1)}, {"tu": "inhalt", "zeile": inh(L2, 2, "antwort")}, {"tu": "inhalt", "zeile": inh(L1, ct="Q" * 300000)},
    {"tu": "inhalt", "zeile": "Klartext"}, {"tu": "inhalt", "zeile": ""}, {"tu": "inhalt", "zeile": inh(L1, ct="")}, {"tu": "inhalt", "zeile": inh(L1, ct="mit Leerzeichen")},
    {"tu": "inhalt", "zeile": inh(L1) + "\n"}, {"tu": "inhalt", "zeile": inh(L1)[:-1] + ',"text":"offen"}'}, {"tu": "inhalt", "zeile": inh(L1, iv="kurz")}, {"tu": "inhalt", "zeile": inh("L1")},
    {"tu": "inhalt", "zeile": inh(L1, ct="ä")}, {"tu": "inhalt", "zeile": inh(L1, ct="Q" * 2000001)},
    {"tu": "inhaltLesen", "lauf": L1}, {"tu": "inhaltLesen", "lauf": "gibt-es-nicht"},
    {"tu": "inhaltAufraeumen", "zeit": "2026-12-31T23:59:00.000Z", "alles": False}, {"tu": "inhaltLesen", "lauf": L2},
    {"tu": "inhalt", "zeit": "2027-01-01T00:00:00.000Z", "zeile": inh(L2)}, {"tu": "inhaltLesen", "lauf": L1}, {"tu": "inhaltAufraeumen", "alles": True}, {"tu": "inhaltLesen", "lauf": L2},
]


def python(ordner):
    uhr, live, aus = {"z": None, "r": ""}, [], []
    s, i, lauf = rl.Spur(ordner, live.append), rl.Inhalte(os.path.join(ordner, "inhalte")), None
    s.jetzt = i.jetzt = lambda: uhr["z"]
    s.zufall = lambda: uhr["r"]
    for f in F:
        d, von, tu, r = f.get("daten") or {}, f.get("von", "app"), f["tu"], "ok"
        uhr["z"] = datetime.strptime(f["zeit"], "%Y-%m-%dT%H:%M:%S.%fZ").replace(tzinfo=timezone.utc) if "zeit" in f else uhr["z"]
        uhr["r"] = f.get("zufall", uhr["r"])
        try:
            if tu == "beginn":
                lauf = s.beginn(d)
                r = lauf["id"]
            elif tu == "start":
                r = s.start(lauf, f["art"], d, von)
            elif tu == "ende":
                s.ende(lauf, f["nr"], d)
            elif tu == "eintrag":
                r = s.eintrag(lauf, f["art"], d, von)
            elif tu == "schluss":
                r = list(s.schluss(lauf, d).values())
            elif tu == "aufraeumen":
                r = s.aufraeumen(f["monate"])
            elif tu == "datei":
                p = os.path.join(ordner, f["name"])
                os.makedirs(os.path.dirname(p), exist_ok=True)
                with open(p, "a", encoding="utf-8") as fh:
                    fh.write(f["text"])
            elif tu == "inhalt":
                r = i.anhaengen(f["zeile"])
            elif tu == "inhaltLesen":
                r = i.lesen(f["lauf"])
            elif tu == "inhaltAufraeumen":
                r = i.aufraeumen(f["alles"])
        except rl.SpurFehler:
            r = "SpurFehler"
        aus.append(r)
    return {"aus": aus, "live": live}


def baum(ordner):
    return {os.path.relpath(os.path.join(w, n), ordner): open(os.path.join(w, n), "rb").read() for w, _, ns in os.walk(ordner) for n in ns}


def pruefe_python(r, b):
    """Was die Fassungen gleich machen, muss auch richtig sein."""
    zeilen = [json.loads(z) for z in r["live"]]
    vor = ""
    for z, roh in zip(zeilen, r["live"]):
        assert z["vorher"] == vor, "Kette unterbrochen"
        vor = z["summe"]
        assert hashlib.sha256((roh[:roh.rindex(',"summe":')] + "}").encode()).hexdigest() == vor, "Prüfsumme falsch"
    text = "\n".join(r["live"])
    assert "Text" not in text and "öffnen" not in text and "😀" not in text, "Inhalt in der Spur"
    assert zeilen[1]["daten"] == {"werkzeug": "Tools__ffnen__x___e__", "ziel": "a" * 80}, zeilen[1]["daten"]
    assert zeilen[2]["daten"] == {"ziel": "_" * 80, "zeichen_gesendet": 10 ** 12 - 1, "entfernt": 0, "tab": 3}, zeilen[2]["daten"]
    assert zeilen[2]["zu"] == 1 and zeilen[3]["daten"]["treffer"] == ["a", "b_c"] and len(zeilen[3]["daten"]["werkzeuge"]) == 200
    aus = dict(zip(range(len(F)), r["aus"]))
    assert aus[4] == ["2025-10.jsonl"] and aus[5] == [], (aus[4], aus[5])
    assert [aus[n] for n, f in enumerate(F) if f["tu"] == "inhalt"] == [True] * 3 + [False] * 10 + [True], "Inhaltszeilen"
    assert "laufspur/notiz.txt" in b and "laufspur/2020-01.jsonl.bak" in b and "laufspur/2026-12.jsonl" not in b and "laufspur/2027-01.jsonl" in b, sorted(b)


def vergleiche(name, a, ba, b, bb):
    for n, (x, y) in enumerate(zip(a["aus"], b["aus"])):
        if x != y:
            sys.exit("%s weicht ab bei Schritt %d %s:\n  py %.300r\n  %s %.300r" % (name, n, F[n]["tu"], x, name, y))
    for x, y in zip(a["live"], b["live"]):
        if x != y:
            sys.exit("%s schreibt eine andere Zeile:\n  py %s\n  %s %s" % (name, x, name, y))
    if len(a["aus"]) != len(b["aus"]) or len(a["live"]) != len(b["live"]) or ba != bb:
        sys.exit("%s: andere Dateien oder Anzahl: %s / %s" % (name, {k: len(v) for k, v in ba.items()}, {k: len(v) for k, v in bb.items()}))


tmp, done = tempfile.mkdtemp(), ["Python"]
try:
    py, faelle = os.path.join(tmp, "py"), os.path.join(tmp, "faelle.json")
    os.makedirs(py)
    json.dump(F, open(faelle, "w", encoding="utf-8"))
    a = python(py)
    ba = baum(py)
    pruefe_python(a, ba)

    def lauf(name, cmd, env=None):
        o, p = os.path.join(tmp, "o" + name), os.path.join(tmp, name + ".json")
        os.makedirs(o)
        r = subprocess.run(cmd + [faelle, o, p], capture_output=True, text=True, env=env)
        if r.returncode != 0:
            sys.exit(name + " ließ sich nicht bauen oder ausführen:\n" + r.stdout[-3000:] + r.stderr[-2000:])
        vergleiche(name, a, ba, json.load(open(p, encoding="utf-8")), baum(o))
        done.append(name)

    if shutil.which("dotnet"):
        work = os.path.join(tmp, "cs")
        shutil.copytree(os.path.join(HERE, "spur", "cs"), work)
        shutil.copy(os.path.join(ROOT, "windows", "app", "Spur.cs"), work)
        lauf("C#", ["dotnet", "run", "--project", work, "-c", "Release", "--"])
    swiftc = os.environ.get("ROSETTA_SWIFTC") or shutil.which("swiftc")
    if swiftc:
        env, lib = dict(os.environ), os.path.join(os.path.dirname(os.path.dirname(os.path.realpath(swiftc))), "lib", "swift", "linux")
        if os.path.isdir(lib):
            env["LD_LIBRARY_PATH"] = lib + os.pathsep + env.get("LD_LIBRARY_PATH", "")
        prog = os.path.join(tmp, "spur")
        r = subprocess.run([swiftc, "-O", "-swift-version", "5", os.path.join(ROOT, "app", "Spur.swift"), os.path.join(HERE, "spur", "swift", "main.swift"), "-o", prog], capture_output=True, text=True, env=env)
        if r.returncode != 0:
            sys.exit("Swift ließ sich nicht bauen:\n" + r.stderr[-3000:])
        lauf("Swift", [prog], env)
finally:
    shutil.rmtree(tmp, ignore_errors=True)
print("Laufspur: %d Schritte ok, Dateien Byte für Byte gleich: %s." % (len(F), ", ".join(done)))
