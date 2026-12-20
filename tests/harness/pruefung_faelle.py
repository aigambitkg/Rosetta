#!/usr/bin/env python3
"""Gemeinsame Fälle gegen die Python-Fassung; danach Abgleich aller Fassungen, die sich hier ausführen lassen
(JS mit node, C# mit dotnet): Jede muss für jeden Fall genau dasselbe Ergebnis liefern, Zeichen für Zeichen."""
import json, os, shutil, subprocess, sys, tempfile
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(ROOT, "harness"))
from pruefung import Pruefung  # noqa: E402

R = json.load(open(os.path.join(ROOT, "harness", "regeln.json"), encoding="utf-8"))
F = json.load(open(os.path.join(HERE, "faelle.json"), encoding="utf-8"))["faelle"]
P = Pruefung(R)
out, bad = [P.pruefen(f["text"], f["quelle"], bool(f.get("cloud"))) for f in F], 0
for f, r in zip(F, out):
    ids, why = [t["id"] for t in r["treffer"]], []
    if r["urteil"] != f["urteil"]:
        why.append("urteil %s statt %s" % (r["urteil"], f["urteil"]))
    why += ["Treffer fehlt: " + i for i in f.get("treffer", []) if i not in ids]
    why += ["Treffer zu viel: " + i for i in f.get("ohne", []) if i in ids]
    if f.get("text_ohne") and f["text_ohne"] in r["text"]:
        why.append("Text noch enthalten")
    if why:
        bad += 1
        print("FEHLER", f["name"], "; ".join(why), ids)
if bad:
    sys.exit("%d von %d Fällen falsch (Python)." % (bad, len(F)))
done = ["Python"]
tmp = tempfile.mkdtemp()
try:
    if shutil.which("node"):
        p = os.path.join(tmp, "js.json")
        subprocess.run(["node", os.path.join(HERE, "pruefung_faelle.js"), "--ausgabe", p], check=True)
        js = json.load(open(p, encoding="utf-8"))
        for f, a, b in zip(F, out, js):
            if a != b:
                sys.exit("JS und Python weichen ab bei „%s“:\n  py %r\n  js %r" % (f["name"], a, b))
        done.append("JS")
    cs = os.path.join(HERE, "cs")
    if shutil.which("dotnet") and os.path.isdir(cs) and "--ohne-cs" not in sys.argv:
        p = os.path.join(tmp, "cs.json")
        work = os.path.join(tmp, "cs")
        shutil.copytree(cs, work)
        shutil.copy(os.path.join(ROOT, "harness", "pruefung.cs"), work)
        subprocess.run([sys.executable, os.path.join(ROOT, "harness", "einbauen.py"), "--regeln-cs", os.path.join(work, "Regeln.cs")], check=True)
        r = subprocess.run(["dotnet", "run", "--project", work, "-c", "Release", "--", os.path.join(HERE, "faelle.json"), p], capture_output=True, text=True)
        if r.returncode != 0:
            sys.exit("C#-Fassung ließ sich nicht bauen oder ausführen:\n" + r.stdout[-3000:] + r.stderr[-2000:])
        got = json.load(open(p, encoding="utf-8"))
        for f, a, b in zip(F, out, got):
            if a != b:
                sys.exit("C# und Python weichen ab bei „%s“:\n  py %r\n  cs %r" % (f["name"], a, b))
        done.append("C#")
    # Swift (Mac-App): mit swiftc aus dem PATH oder aus ROSETTA_SWIFTC; unter Linux braucht das Programm die Laufzeit neben dem Compiler
    swiftc = os.environ.get("ROSETTA_SWIFTC") or shutil.which("swiftc")
    if swiftc and "--ohne-swift" not in sys.argv:
        p, work = os.path.join(tmp, "swift.json"), os.path.join(tmp, "swift")
        os.makedirs(work)
        subprocess.run([sys.executable, os.path.join(ROOT, "harness", "einbauen.py"), "--regeln-swift", os.path.join(work, "Regeln.swift")], check=True)
        env = dict(os.environ)
        lib = os.path.join(os.path.dirname(os.path.dirname(os.path.realpath(swiftc))), "lib", "swift", "linux")
        if os.path.isdir(lib):
            env["LD_LIBRARY_PATH"] = lib + os.pathsep + env.get("LD_LIBRARY_PATH", "")
        r = subprocess.run([swiftc, "-O", os.path.join(work, "Regeln.swift"), os.path.join(ROOT, "harness", "pruefung.swift"), os.path.join(HERE, "swift", "main.swift"),
                            "-o", os.path.join(work, "faelle")], capture_output=True, text=True, env=env)
        if r.returncode == 0:
            r = subprocess.run([os.path.join(work, "faelle"), os.path.join(HERE, "faelle.json"), p], capture_output=True, text=True, env=env)
        if r.returncode != 0:
            sys.exit("Swift-Fassung ließ sich nicht bauen oder ausführen:\n" + r.stdout[-3000:] + r.stderr[-2000:])
        got = json.load(open(p, encoding="utf-8"))
        for f, a, b in zip(F, out, got):
            if a != b:
                sys.exit("Swift und Python weichen ab bei „%s“:\n  py %r\n  swift %r" % (f["name"], a, b))
        done.append("Swift")
finally:
    shutil.rmtree(tmp, ignore_errors=True)
print("Eingangsprüfung: %d Fälle ok, Fassungen wortgleich im Ergebnis: %s." % (len(F), ", ".join(done)))
