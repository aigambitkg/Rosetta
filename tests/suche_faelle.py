#!/usr/bin/env python3
"""Tor A der Wissensbasis: Der Suchkern liefert in JavaScript (Oberfläche der drei Apps) und Python dasselbe.

1. tests/suche/faelle.json: feste Fälle mit erwarteten Treffern (Reihenfolge der Einträge und Abschnitte).
2. Dieselben Fälle und ein großer, fest erzeugter Bestand mit vielen Anfragen gegen beide Fassungen: Wörter, Abschnitte und
   Treffer müssen Zeichen für Zeichen gleich sein (gleiche Reihenfolge, gleiche Punkte, gleiche Ausschnitte).
Ohne Node.js wird nur die Python-Fassung gegen die erwarteten Treffer geprüft; das steht dann in der Ausgabe."""
import json, os, random, shutil, subprocess, sys, tempfile

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
sys.path.insert(0, os.path.join(ROOT, "harness"))
from suche import Suche  # noqa: E402

R = json.load(open(os.path.join(ROOT, "harness", "suche.json"), encoding="utf-8"))
S = Suche(R)
FAELLE = json.load(open(os.path.join(ROOT, "tests", "suche", "faelle.json"), encoding="utf-8"))
fehler = []


def bestand():
    """A fixed stock of entries and queries: always the same, whatever the machine."""
    rnd = random.Random(20270101)
    silben = ["ur", "laub", "an", "trag", "rest", "reise", "kosten", "daten", "schutz", "frei", "gabe", "kund", "en", "ver", "trag", "rech", "nung", "ab",
              "lauf", "prü", "fung", "ge", "schäft", "füh", "rung", "straße", "maß", "über", "öff", "nung", "zeit", "café", "naïve", "Ελλη", "νικά", "Кири", "ллица", "2027", "30", "§"]
    trenn = [" ", " ", " ", " ", "\n", ", ", ". ", "-", "\t", " – ", "/", "\n\n", "\u00a0", " (", ") ", "’", "\u0308", "\r\n", "😀", "\ud83d"]
    def wort():
        w = "".join(rnd.choice(silben) for _ in range(rnd.randint(1, 3)))
        return w.capitalize() if rnd.random() < 0.4 else w.upper() if rnd.random() < 0.05 else w
    def text(n):
        out = []
        for _ in range(n):
            out.append(wort())
            out.append(rnd.choice(trenn))
            if rnd.random() < 0.03:
                out.append("\n" + "#" * rnd.randint(1, 7) + rnd.choice([" ", "", "\t"]) + wort() + " " + wort() + "\n")
            if rnd.random() < 0.01:
                out.append("x" * rnd.randint(1100, 2600))
        return "".join(out)
    eintraege = [{"id": "w-%04d" % i, "titel": " ".join(wort() for _ in range(rnd.randint(0, 4))), "text": text(rnd.choice([0, 5, 40, 300, 1500]))} for i in range(120)]
    anfragen = [" ".join(wort() for _ in range(rnd.randint(1, 4))) for _ in range(160)] + ["", "der die das", "urlaub", "URLAUB antrag", "strasse", "Straße", "a", "§ 30", "ελλη", "кири", "x" * 50]
    return eintraege, anfragen


def rechne_py(eintraege, anfragen, texte):
    liste = [S.vorbereiten(e) for e in eintraege]
    return {"worte": [S.worte(t) for t in texte], "abschnitte": [S.abschnitte(t) for t in texte], "suchen": [S.suchen(liste, a) for a in anfragen]}


JS = """
const fs=require("fs"),path=require("path");
const S=require(path.join(process.argv[2],"harness","suche.js"))(JSON.parse(fs.readFileSync(path.join(process.argv[2],"harness","suche.json"),"utf8")));
const inp=JSON.parse(fs.readFileSync(process.argv[3],"utf8")),liste=inp.eintraege.map(S.vorbereiten);
fs.writeFileSync(process.argv[4],JSON.stringify({worte:inp.texte.map(S.worte),abschnitte:inp.texte.map(S.abschnitte),suchen:inp.anfragen.map(a=>S.suchen(liste,a))}));
"""


def rechne_js(eintraege, anfragen, texte):
    with tempfile.TemporaryDirectory() as d:
        json.dump({"eintraege": eintraege, "anfragen": anfragen, "texte": texte}, open(os.path.join(d, "ein.json"), "w", encoding="utf-8"))
        open(os.path.join(d, "lauf.js"), "w", encoding="utf-8").write(JS)
        r = subprocess.run(["node", os.path.join(d, "lauf.js"), ROOT, os.path.join(d, "ein.json"), os.path.join(d, "aus.json")], capture_output=True, text=True)
        if r.returncode != 0:
            raise SystemExit("JavaScript-Fassung: " + r.stderr[-2000:])
        return json.load(open(os.path.join(d, "aus.json"), encoding="utf-8"))


# 1. feste Fälle gegen die Erwartung
for f in FAELLE["faelle"]:
    liste = [S.vorbereiten(e) for e in FAELLE["bestaende"][f["bestand"]]]
    res = S.suchen(liste, f["anfrage"])
    hat = [[t["id"], t["nr"]] for t in res["treffer"]]
    if "treffer" in f and hat[:len(f["treffer"])] != f["treffer"]:
        fehler.append("Fall „%s“: erwartet %s, bekommen %s" % (f["name"], f["treffer"], hat[:len(f["treffer"]) + 2]))
    if "genau" in f and hat != f["genau"]:
        fehler.append("Fall „%s“: erwartet genau %s, bekommen %s" % (f["name"], f["genau"], hat))
    if "worte" in f and res["worte"] != f["worte"]:
        fehler.append("Fall „%s“: Wörter der Anfrage %s statt %s" % (f["name"], res["worte"], f["worte"]))
for w in FAELLE["worte"]:
    hat = [x[0] for x in S.worte(w["text"])]
    if hat != w["worte"]:
        fehler.append("Wörter von %r: %s statt %s" % (w["text"], hat, w["worte"]))

# 2. beide Fassungen gegeneinander
verglichen = 0
if shutil.which("node"):
    eintraege, anfragen = bestand()
    for name, liste in FAELLE["bestaende"].items():
        eintraege = eintraege + [dict(e, id=name + "-" + e["id"]) for e in liste]
    anfragen = anfragen + [f["anfrage"] for f in FAELLE["faelle"]]
    texte = [e["text"] for e in eintraege] + [w["text"] for w in FAELLE["worte"]]
    a, b = rechne_py(eintraege, anfragen, texte), rechne_js(eintraege, anfragen, texte)
    for teil in ("worte", "abschnitte", "suchen"):
        for i, (x, y) in enumerate(zip(a[teil], b[teil])):
            verglichen += 1
            if x != y:
                fehler.append("%s Nr. %d: Python und JavaScript weichen ab\n  py: %s\n  js: %s" % (teil, i, json.dumps(x, ensure_ascii=False)[:300], json.dumps(y, ensure_ascii=False)[:300]))
                break
    treffer = sum(len(x["treffer"]) for x in a["suchen"])
    print("Suchkern: %d Vergleiche Python gegen JavaScript (%d Einträge, %d Anfragen, %d Treffer)" % (verglichen, len(eintraege), len(anfragen), treffer))
else:
    print("Suchkern: Node.js fehlt, nur die Python-Fassung gegen die erwarteten Treffer geprüft")

if fehler:
    print("\n".join(fehler[:20]))
    raise SystemExit("suche_faelle: %d Abweichung(en)" % len(fehler))
print("suche_faelle: %d feste Fälle, %d Wortfälle, alles gleich" % (len(FAELLE["faelle"]), len(FAELLE["worte"])))
