"""Ordner „wissen“: dieselben Schritte gegen alle Fassungen der Regeln, die sich hier bauen lassen: Python
(linux/rosetta_wissen.py, immer), C# (windows/app/Wissen.cs, mit dotnet), Swift (app/Wissen.swift, mit swiftc aus dem PATH
oder aus ROSETTA_SWIFTC). Jede Fassung bekommt denselben vorbereiteten Ordner (mit Verweis nach außen, Unterordner, fremden
Namen, kaputten Zeichen). Verglichen werden jede Antwort und am Ende der Ordner, Byte für Byte.
Aufruf: python3 tests/wissen_faelle.py"""
import hashlib, json, os, shutil, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.join(ROOT, "linux"))
import rosetta_wissen as rw  # noqa: E402

NAMEN = ["a.md", "w-1.md", "0.md", "a" * 63 + ".md", "a" * 64 + ".md", "-a.md", "a-.md", "A.md", "a.MD", "a.txt", ".md", "a.md ", " a.md", "a.md\n", "a..md", "a.b.md", "../a.md", "a/b.md", "a\\b.md",
         "ä.md", "a\u0300.md", "\uff41.md", "a\u200b.md", "con.md", "nul.md", "a_b.md", "a b.md", "", "md", "a.md.md", "😀.md", "a\x00.md"]
F = [{"op": "name", "name": n} for n in NAMEN] + [{"op": "name"}]
F += [{"op": "lesen"},
      {"op": "speichern", "name": "w-a.md", "content": "---\nrosetta_wissen: 1\ntitel: Grüße €\n---\n\nText mit 😀 und Zeilen\r\nund Tab\t.\n"},
      {"op": "speichern", "name": "w-b.md", "content": ""},
      {"op": "speichern", "name": "w-a.md", "content": "zweite Fassung"},
      {"op": "speichern", "name": "../w-x.md", "content": "x"}, {"op": "speichern", "name": "A.md", "content": "x"}, {"op": "speichern", "name": "w-c.md"}, {"op": "speichern", "content": "x"},
      {"op": "speichern", "name": "link.md", "content": "ANGRIFF"}, {"op": "speichern", "name": "ordner.md", "content": "x"}, {"op": "loeschen", "name": "ordner.md"},
      {"op": "speichern", "name": "w-gross.md", "mal": rw.MAX_EINTRAG + 1}, {"op": "speichern", "name": "w-grenze.md", "mal": rw.MAX_EINTRAG},
      {"op": "lesen"},
      {"op": "loeschen", "name": "w-b.md"}, {"op": "loeschen", "name": "w-b.md"}, {"op": "loeschen", "name": "link.md"}, {"op": "loeschen", "name": "../geheim.md"}, {"op": "loeschen", "name": "Gross.MD"}, {"op": "loeschen"},
      {"op": "loeschen", "name": "w-grenze.md"},
      {"op": "datei", "pfad": "ein.pdf"}, {"op": "datei", "pfad": "EIN.PDF"}, {"op": "datei", "pfad": "ein.exe"}, {"op": "datei", "pfad": "ohne"}, {"op": "datei", "pfad": "fehlt.pdf"}, {"op": "datei", "pfad": "leer.txt"},
      {"op": "lesen"}]


def vorbereiten(d):
    w = os.path.join(d, "wissen")
    os.makedirs(w)
    open(os.path.join(d, "geheim.md"), "w").write("GEHEIM")
    os.symlink(os.path.join(d, "geheim.md"), os.path.join(w, "link.md"))
    os.makedirs(os.path.join(w, "ordner.md"))
    for n, b in (("Gross.MD", b"x"), ("notiz.txt", b"x"), (".versteckt.md", b"x"), ("rest.md.tmp-rosetta", b"x"), ("kaputt.md", b"\xff\xfe gut \xc3"), ("bom.md", b"\xef\xbb\xbfmit BOM"), ("von-hand.md", "# Von Hand\r\nÄ".encode("utf-8"))):
        open(os.path.join(w, n), "wb").write(b)
    open(os.path.join(d, "ein.pdf"), "wb").write(bytes(range(256)) * 3)
    open(os.path.join(d, "EIN.PDF"), "wb").write(b"%PDF-1.4")
    open(os.path.join(d, "ein.exe"), "wb").write(b"MZ")
    open(os.path.join(d, "ohne"), "wb").write(b"x")
    open(os.path.join(d, "leer.txt"), "wb").write(b"")


def baum(d):
    out = {}
    for r, ds, fs in os.walk(d):
        for n in ds + fs:
            p = os.path.join(r, n)
            out[os.path.relpath(p, d)] = "verweis" if os.path.islink(p) else "ordner" if os.path.isdir(p) else hashlib.sha256(open(p, "rb").read()).hexdigest()
    return out


def python(d):
    out = []
    for e in F:
        op, content = e["op"], ("x" * e["mal"] if "mal" in e else e.get("content"))
        if op == "name":
            out.append(rw.name_ok(e.get("name")))
        elif op == "speichern":
            out.append(rw.speichern(d, e.get("name"), content))
        elif op == "loeschen":
            out.append(rw.loeschen(d, e.get("name")))
        elif op == "lesen":
            out.append(rw.lesen(d))
        elif op == "datei":
            out.append(rw.datei(os.path.join(d, e["pfad"])))
    return out


tmp = tempfile.mkdtemp(prefix="rosetta-wissen-faelle-")
done = ["Python"]
try:
    faelle = os.path.join(tmp, "faelle.json")
    json.dump(F, open(faelle, "w", encoding="utf-8"))
    py = os.path.join(tmp, "py")
    vorbereiten(py)
    a = json.loads(json.dumps(python(py)))
    ba = baum(py)
    # what must hold, whatever the other versions say
    ok = [n for n, r in zip(NAMEN, a) if r]
    assert ok == ["a.md", "w-1.md", "0.md", "a" * 63 + ".md", "a-.md", "con.md", "nul.md"], ok
    erst, mitte, ende = [r for e, r in zip(F, a) if e["op"] == "lesen"]
    assert [e["name"] for e in erst["eintraege"]] == ["bom.md", "kaputt.md", "von-hand.md"] and erst["uebersprungen"] == 4 and "GEHEIM" not in json.dumps(a), erst
    assert [e["name"] for e in mitte["eintraege"]] == ["bom.md", "kaputt.md", "von-hand.md", "w-a.md", "w-b.md", "w-grenze.md"] and mitte["eintraege"][3]["content"] == "zweite Fassung"
    assert [e["name"] for e in ende["eintraege"]] == ["bom.md", "kaputt.md", "von-hand.md", "w-a.md"]
    assert ba["geheim.md"] == hashlib.sha256(b"GEHEIM").hexdigest() and ba["wissen/link.md"] == "verweis" and ba["wissen/ordner.md"] == "ordner" and "w-x.md" not in ba and "wissen/w-gross.md" not in ba
    assert not [k for k in ba if k.endswith(".tmp-rosetta") and k != "wissen/rest.md.tmp-rosetta"], "Zwischendatei blieb liegen"

    def lauf(name, cmd, env=None):
        o, p = os.path.join(tmp, "o" + name), os.path.join(tmp, name + ".json")
        vorbereiten(o)
        r = subprocess.run(cmd + [faelle, o, p], capture_output=True, text=True, env=env)
        if r.returncode != 0:
            sys.exit(name + " ließ sich nicht bauen oder ausführen:\n" + r.stdout[-3000:] + r.stderr[-2000:])
        b = json.load(open(p, encoding="utf-8"))
        for i, (e, x, y) in enumerate(zip(F, a, b)):
            if x != y:
                sys.exit("%s weicht ab bei Schritt %d %s:\n  Python: %s\n  %s: %s" % (name, i, json.dumps({k: v for k, v in e.items() if k != "content"}), json.dumps(x)[:600], name, json.dumps(y)[:600]))
        if len(b) != len(a) or baum(o) != ba:
            sys.exit(name + ": Ordner am Ende ungleich:\n  " + json.dumps(sorted(set(baum(o).items()) ^ set(ba.items())))[:1500])
        done.append(name)

    if shutil.which("dotnet"):
        work = os.path.join(tmp, "cs")
        shutil.copytree(os.path.join(HERE, "wissen", "cs"), work)
        shutil.copy(os.path.join(ROOT, "windows", "app", "Wissen.cs"), work)
        lauf("C#", ["dotnet", "run", "--project", work, "-c", "Release", "--"])
    swiftc = os.environ.get("ROSETTA_SWIFTC") or shutil.which("swiftc")
    if swiftc:
        env, lib = dict(os.environ), os.path.join(os.path.dirname(os.path.dirname(os.path.realpath(swiftc))), "lib", "swift", "linux")
        if os.path.isdir(lib):
            env["LD_LIBRARY_PATH"] = lib + os.pathsep + env.get("LD_LIBRARY_PATH", "")
        prog = os.path.join(tmp, "wissen")
        r = subprocess.run([swiftc, "-O", "-swift-version", "5", os.path.join(ROOT, "app", "Wissen.swift"), os.path.join(HERE, "wissen", "swift", "main.swift"), "-o", prog], capture_output=True, text=True, env=env)
        if r.returncode != 0:
            sys.exit("Swift ließ sich nicht bauen:\n" + r.stderr[-3000:])
        lauf("Swift", [prog], env)
finally:
    shutil.rmtree(tmp, ignore_errors=True)
print("Wissen-Ordner: %d Schritte ok, Antworten und Dateien gleich: %s." % (len(F), ", ".join(done)))
