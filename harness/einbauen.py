#!/usr/bin/env python3
"""Baut das Tab-Skript (harness/tab-skript.js) und die Eingangsprüfung (harness/regeln.json, harness/pruefung.*) in die Programme ein.

Eingangsprüfung: eine Regeldatei und ein Prüfkern je Sprache. Daraus entstehen linux/rosetta_pruefung.py,
windows/app/Pruefung.cs, app/Pruefung.swift und der Block @@PRUEFUNG_ANFANG@@ in mcp/rosetta_mcp.py.
Die Oberfläche bekommt Regeln und harness/pruefung.js über web/quellen/build.py.

Das Skript, mit dem die KI in einem Tab liest, klickt und tippt, ist Teil der Programme und kommt nie von der Oberfläche.
Es gibt genau eine Quelle (harness/tab-skript.js). Dieses Werkzeug schreibt sie zwischen die Marken
@@TAB_SKRIPT_ANFANG@@ und @@TAB_SKRIPT_ENDE@@ in linux/rosetta_app.py, app/Rosetta.swift und windows/app/Rosetta.cs.

Aufruf:  python3 harness/einbauen.py           schreibt die drei Dateien
         python3 harness/einbauen.py --pruefen  ändert nichts, meldet Abweichungen (für tests/)"""
import json, os, re, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
SRC = os.path.join(ROOT, "harness", "tab-skript.js")


def script():
    js = open(SRC, encoding="utf-8").read().strip()
    assert js.startswith("(function(op,a){") and js.endswith("})"), "Das Tab-Skript muss ein einzelner Funktionsausdruck sein."
    for bad in ("'''", '"""', "\r"):
        assert bad not in js, "Zeichenfolge im Tab-Skript, die das Einbauen bricht: " + repr(bad)
    assert not js.endswith("\\") and "eval(" not in js and "Function(" not in js
    return js


def blocks(js):
    return {
        os.path.join("linux", "rosetta_app.py"): "TAB_SCRIPT = r'''" + js + "'''\n",
        os.path.join("app", "Rosetta.swift"): 'let tabScript = #"""\n' + js + '\n"""#\n',
        os.path.join("windows", "app", "Rosetta.cs"): '        const string TabScript = @"' + js.replace('"', '""') + '";\n',
    }


# ---------- Eingangsprüfung: harness/regeln.json und der Prüfkern je Sprache ----------
REGELN = os.path.join(ROOT, "harness", "regeln.json")
KOPF = "Erzeugt von harness/einbauen.py aus harness/regeln.json und harness/pruefung.%s. Nicht von Hand ändern."


def regeln():
    R = json.load(open(REGELN, encoding="utf-8"))
    for m in R["muster"]:
        re.compile(m["re"], re.I if "i" in m.get("flags", "") else 0)
        assert m["sicht"] in ("normal", "kompakt", "roh") and m["art"] and set(m.get("flags", "")) <= {"i"}, m["id"]
        assert set(m["urteil"]) <= {"person", "fremd", "person_cloud", "fremd_cloud"} and set(m["urteil"].values()) <= {"frei", "markiert", "gestoppt"}, m["id"]
    assert len({m["id"] for m in R["muster"]}) == len(R["muster"]), "Muster-Kennung doppelt"
    return R


def cs_str(x):
    return "null" if x is None else json.dumps(x, ensure_ascii=True)


def regeln_cs(R):
    rng = lambda k: "new[] { " + ", ".join("new[] { %d, %d }" % (a, b) for a, b in R[k]) + " }"
    G, M = R["grenzen"], R["marken"]
    out = ["// " + KOPF % "cs", "using System;", "using System.Collections.Generic;", "using System.Text;", "using System.Text.RegularExpressions;", "", "namespace Rosetta", "{", "    public static class PruefRegeln", "    {",
           "        public const string Fassung = %s;" % cs_str(R["fassung"]),
           "        public const int PersonZeichen = %d, FremdZeichen = %d, VerstecktAb = %d, TrefferHoechstens = %d, Rand = %d;" % (G["person_zeichen"], G["fremd_zeichen"], G["versteckt_ab"], G["treffer_hoechstens"], G["rand"]),
           "        public const string MarkeInjektion = %s, MarkeGeheimnis = %s, MarkeVersteckt = %s, MarkeGekuerzt = %s;" % tuple(cs_str(M[k]) for k in ("injektion", "geheimnis", "versteckt", "gekuerzt"))]
    for name, key in (("Unsichtbar", "unsichtbar"), ("MarkenZeichen", "marken_zeichen"), ("ZusatzZeichen", "zusatz_zeichen"), ("Still", "still"), ("Akzente", "akzente")):
        out.append("        public static readonly int[][] %s = %s;" % (name, rng(key)))
    out.append("        public static readonly Dictionary<char, char> Ziffern = new Dictionary<char, char> { " + ", ".join("{ '%s', '%s' }" % kv for kv in R["ziffern"].items()) + " };")
    out.append("        public static readonly Dictionary<string, string> Gleich = new Dictionary<string, string> {")
    out += ["            { %s, %s }," % (cs_str(k), cs_str(v)) for k, v in R["gleich"].items()]
    out += ["        };", "        public static readonly PruefMuster[] Muster = {"]
    for m in R["muster"]:
        u = m["urteil"]
        out.append("            new PruefMuster(%s, %s, %s, %s, %s, %s, %s, %s, %s)," % (cs_str(m["id"]), cs_str(m["art"]), cs_str(m["sicht"]), cs_str(m["re"]),
                   "true" if "i" in m.get("flags", "") else "false", cs_str(u.get("person")), cs_str(u.get("fremd")), cs_str(u.get("person_cloud")), cs_str(u.get("fremd_cloud"))))
    out += ["        };", "    }", "}", ""]
    return "\n".join(out)


def sw_str(x):
    if x is None:
        return "nil"
    out = []
    for ch in x:
        o = ord(ch)
        out.append("\\\\" if ch == "\\" else '\\"' if ch == '"' else ch if 32 <= o < 127 else "\\u{%X}" % o)
    return '"' + "".join(out) + '"'


def regeln_swift(R):
    rng = lambda k: "[" + ", ".join("[%d, %d]" % (a, b) for a, b in R[k]) + "]"
    G, M = R["grenzen"], R["marken"]
    out = ["// " + KOPF % "swift", "import Foundation", "", "enum PruefRegeln {",
           "    static let fassung = %s" % sw_str(R["fassung"]),
           "    static let personZeichen = %d, fremdZeichen = %d, verstecktAb = %d, trefferHoechstens = %d, rand = %d" % (G["person_zeichen"], G["fremd_zeichen"], G["versteckt_ab"], G["treffer_hoechstens"], G["rand"])]
    out += ["    static let marke%s = %s" % (k.capitalize(), sw_str(M[k])) for k in ("injektion", "geheimnis", "versteckt", "gekuerzt")]
    for name, key in (("unsichtbar", "unsichtbar"), ("markenZeichen", "marken_zeichen"), ("zusatzZeichen", "zusatz_zeichen"), ("still", "still"), ("akzente", "akzente")):
        out.append("    static let %s: [[UInt32]] = %s" % (name, rng(key)))
    out.append("    static let ziffern: [UInt16: UInt16] = [" + ", ".join("%d: %d" % (ord(k), ord(v)) for k, v in R["ziffern"].items()) + "]")
    out.append("    static let gleich: [UInt32: String] = [")
    for k, v in R["gleich"].items():
        assert len(k) == 1, "gleich: nur einzelne Zeichen als Schlüssel"
        out.append("        %d: %s," % (ord(k), sw_str(v)))
    out += ["    ]", "    static let muster: [PruefMuster] = ["]
    for m in R["muster"]:
        u = m["urteil"]
        out.append("        PruefMuster(%s, %s, %s, %s, %s, %s, %s, %s, %s)," % (sw_str(m["id"]), sw_str(m["art"]), sw_str(m["sicht"]), sw_str(m["re"]),
                   "true" if "i" in m.get("flags", "") else "false", sw_str(u.get("person")), sw_str(u.get("fremd")), sw_str(u.get("person_cloud")), sw_str(u.get("fremd_cloud"))))
    out += ["    ]", "}", ""]
    return "\n".join(out)


def py_block(R):
    core = open(os.path.join(ROOT, "harness", "pruefung.py"), encoding="utf-8").read()
    data = json.dumps(R, ensure_ascii=True, separators=(",", ":"))
    assert "'''" not in data and not data.endswith("\\")
    return "# " + KOPF % "py" + "\nimport json as _json\n\nPRUEF_REGELN = _json.loads(r'''" + data + "''')\n\n\n" + core + "\n\nPRUEFUNG = Pruefung(PRUEF_REGELN)\n"


def generated():
    """Whole files and marked blocks that come from harness/: path -> (text, marker or None)."""
    R = regeln()
    src = lambda n: open(os.path.join(ROOT, "harness", n), encoding="utf-8").read()
    return {
        os.path.join("linux", "rosetta_pruefung.py"): (py_block(R), None),
        os.path.join("mcp", "rosetta_mcp.py"): (py_block(R), "PRUEFUNG"),
        os.path.join("windows", "app", "Pruefung.cs"): (regeln_cs(R) + "\n" + "\n".join(l for l in src("pruefung.cs").split("\n") if not l.startswith("using ")), None),
        os.path.join("app", "Pruefung.swift"): (regeln_swift(R) + "\n" + src("pruefung.swift"), None),
    }


def marked(text, name):
    return re.search(r"(?m)^([ \t]*(?:#|//) @@%s_ANFANG@@[^\n]*\n)(.*?)(^[ \t]*(?:#|//) @@%s_ENDE@@)" % (name, name), text, re.S)


def main():
    for flag, make in (("--regeln-cs", regeln_cs), ("--regeln-swift", regeln_swift)):
        if flag in sys.argv:
            open(sys.argv[sys.argv.index(flag) + 1], "w", encoding="utf-8").write(make(regeln()))
            return
    check, bad = "--pruefen" in sys.argv, []
    for rel, (block, name) in generated().items():
        path = os.path.join(ROOT, rel)
        text = open(path, encoding="utf-8").read() if os.path.exists(path) else ""
        if name:
            m = marked(text, name)
            if not m:
                bad.append(rel + ": Marken @@%s_ANFANG@@ / @@%s_ENDE@@ fehlen" % (name, name))
                continue
            new = text[:m.start(2)] + block + text[m.end(2):]
        else:
            new = block
        if new == text:
            continue
        if check:
            bad.append(rel + ": weicht von harness/regeln.json oder harness/pruefung.* ab (python3 harness/einbauen.py)")
        else:
            open(path, "w", encoding="utf-8").write(new)
            print("eingebaut:", rel)
    for rel, block in blocks(script()).items():
        path = os.path.join(ROOT, rel)
        text = open(path, encoding="utf-8").read()
        m = marked(text, "TAB_SKRIPT")
        if not m:
            bad.append(rel + ": Marken fehlen")
            continue
        if m.group(2) == block:
            continue
        if check:
            bad.append(rel + ": eingebautes Tab-Skript weicht von harness/tab-skript.js ab (python3 harness/einbauen.py)")
        else:
            open(path, "w", encoding="utf-8").write(text[:m.start(2)] + block + text[m.end(2):])
            print("eingebaut:", rel)
    if bad:
        print("FEHLER\n  " + "\n  ".join(bad))
        sys.exit(1)


if __name__ == "__main__":
    main()
