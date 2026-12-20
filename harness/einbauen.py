#!/usr/bin/env python3
"""Baut das Tab-Skript (harness/tab-skript.js) in die drei Programme ein.

Das Skript, mit dem die KI in einem Tab liest, klickt und tippt, ist Teil der Programme und kommt nie von der Oberfläche.
Es gibt genau eine Quelle (harness/tab-skript.js). Dieses Werkzeug schreibt sie zwischen die Marken
@@TAB_SKRIPT_ANFANG@@ und @@TAB_SKRIPT_ENDE@@ in linux/rosetta_app.py, app/Rosetta.swift und windows/app/Rosetta.cs.

Aufruf:  python3 harness/einbauen.py           schreibt die drei Dateien
         python3 harness/einbauen.py --pruefen  ändert nichts, meldet Abweichungen (für tests/)"""
import os, re, sys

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


def main():
    check, bad = "--pruefen" in sys.argv, []
    for rel, block in blocks(script()).items():
        path = os.path.join(ROOT, rel)
        text = open(path, encoding="utf-8").read()
        m = re.search(r"(?m)^([ \t]*(?:#|//) @@TAB_SKRIPT_ANFANG@@[^\n]*\n)(.*?)(^[ \t]*(?:#|//) @@TAB_SKRIPT_ENDE@@)", text, re.S)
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
