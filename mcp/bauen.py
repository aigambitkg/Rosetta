#!/usr/bin/env python3
"""Baut die Claude-Erweiterung mcp/Rosetta.mcpb: eine Datei für Mac, Windows und Linux, gleich für alle Personen.

Inhalt: manifest.json, icon.png, server.js + daten.js (Claude Desktop bringt Node.js auf allen drei Systemen mit). Kein
eigener Startbefehl je System: Claude Desktop wählt die Startart am Grundbefehl und bricht bei "node" plus
platform_overrides mit python3 ab. Texte, Werkzeugliste und Konstanten für server.js kommen aus
rosetta_mcp.py, der Prüfkern aus harness/. So gibt es jede Aussage nur einmal.
Persönliches steht nie in der Datei: Den Datenordner liest der Server aus ~/.rosetta/verbindung.json, die Rosetta erst
schreibt, wenn die Person "Mit Claude verbinden" wählt. Gleiche Quellen ergeben byte-gleiche Dateien.

Aufruf:  python3 mcp/bauen.py [Zieldatei]        Standard: mcp/Rosetta.mcpb
         python3 mcp/bauen.py --ordner <Ordner>   nur die einzelnen Dateien, für Prüfungen"""
import html.entities
import json
import os
import re
import sys
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True
import rosetta_mcp as m  # noqa: E402

CONST = ("VERSION", "PROTOCOL", "MAX_OUT", "MAX_PROPOSALS", "MAX_AUTO_ORDERS", "TOOLS", "ANLEITUNG", "INSTRUCTIONS", "NOT_LINKED", "DENIED", "STEP_KINDS", "STEP_ORDER",
         "FIELD_PATTERNS", "RESULT_KINDS", "AI_PROVIDERS", "HEADLESS_KINDS", "COND_KINDS", "COND_LABEL", "MAX_CONDS", "MAX_RETRY", "MAX_ANSWERS", "ANSWER_LEN", "FAIL_KINDS", "FLOW_FORMAT", "FLOW_ENVELOPE", "WEEK_SHIFT", "PROFILE_OPTS", "PROFILE_DATA", "PSEUDO_DEFAULTS", "PSEUDO_SENSITIVE", "PSEUDO_FIRST")


def read(*p):
    with open(os.path.join(ROOT, *p), encoding="utf-8") as fh:
        return fh.read()


def daten_js():
    d = {k: getattr(m, k) for k in CONST}
    d["PSEUDO_VAR_AUTO"] = m.PSEUDO_VAR_AUTO.pattern
    d["HTML5"] = html.entities.html5
    d["REGELN"] = json.loads(read("harness", "regeln.json"))
    return ("/* Erzeugt von mcp/bauen.py aus rosetta_mcp.py und harness/. Nicht von Hand ändern. */\n\"use strict\";\nconst D = "
            + json.dumps(d, ensure_ascii=True, separators=(",", ":")) + ";\n" + read("harness", "pruefung.js") + "\nmodule.exports = { D, rosettaPruefung };\n")


def manifest():
    y, mo, d, n = map(int, re.fullmatch(r"(\d{4})-(\d\d)-(\d\d)\.(\d+)", m.VERSION).groups())
    return {
        "manifest_version": "0.3", "name": "rosetta", "display_name": "Rosetta", "version": f"{y}.{mo * 100 + d}.{n}",
        "description": "Claude arbeitet mit deinen Standards, Abläufen und Vorlagen aus Rosetta. / Claude works with your standards, workflows and templates from Rosetta.",
        "long_description": "Claude liest Standards, Tools, Abläufe und Vorlagen aus Rosetta und macht Vorschläge. Übernehmen, freigeben und ausführen bleibt bei dir. "
                            "Aufgaben, Notizen und Anhänge sieht Claude nur, wenn du sie in Rosetta freigibst. Die Verbindung schaltest du in Rosetta ein und aus.\n\n"
                            "Claude reads standards, tools, workflows and templates from Rosetta and makes suggestions. Accepting, approving and running stays with you. "
                            "Claude sees tasks, notes and attachments only if you allow it in Rosetta. You switch the connection on and off in Rosetta.",
        "author": {"name": "AI-Gambit", "url": "https://rosetta.ing"}, "homepage": "https://rosetta.ing", "license": "Apache-2.0", "icon": "icon.png",
        "server": {"type": "node", "entry_point": "server.js",
                   "mcp_config": {"command": "node", "args": ["${__dirname}/server.js", "--verbindung"]}},
        "tools": [{"name": t["name"], "description": t["description"]} for t in m.TOOLS],
        "compatibility": {"platforms": ["darwin", "win32", "linux"]},
    }


def dateien():
    with open(os.path.join(ROOT, "icons", "rosetta-512.png"), "rb") as fh:
        icon = fh.read()
    return {"manifest.json": (json.dumps(manifest(), ensure_ascii=False, indent=2) + "\n").encode("utf-8"), "icon.png": icon, "server.js": read("mcp", "server.js").encode("utf-8"),
            "daten.js": daten_js().encode("utf-8"), "LICENSE": read("LICENSE").encode("utf-8")}


def bauen(ziel):
    os.makedirs(os.path.dirname(os.path.abspath(ziel)), exist_ok=True)
    with zipfile.ZipFile(ziel, "w", zipfile.ZIP_DEFLATED) as z:
        for name, data in dateien().items():
            info = zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0))
            info.compress_type, info.external_attr, info.create_system = zipfile.ZIP_DEFLATED, 0o644 << 16, 3
            z.writestr(info, data)
    return ziel


if __name__ == "__main__":
    if "--ordner" in sys.argv:
        out = sys.argv[sys.argv.index("--ordner") + 1]
        os.makedirs(out, exist_ok=True)
        for n, data in dateien().items():
            with open(os.path.join(out, n), "wb") as fh:
                fh.write(data)
        print(out)
    else:
        print(bauen(sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "Rosetta.mcpb")))
