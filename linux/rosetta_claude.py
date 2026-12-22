"""Rosetta für Linux: Verbindung mit Claude Desktop (gleiche Regeln wie app/Claude.swift und windows/app/Claude.cs).
Rosetta meldet sich nirgends bei Anthropic an und sendet selbst nichts. Claude Desktop startet die Erweiterung
Rosetta.mcpb auf diesem Rechner; sie liest den Datenordner nur, solange ~/.rosetta/verbindung.json besteht:
  verbinden   schreibt die Datei (nur nach Klick und Aufklärung in der Oberfläche) und öffnet die Erweiterung in Claude
  trennen     löscht sie; der Server prüft sie vor jedem Aufruf, darum wirkt das sofort
  nachziehen  trägt einen umgezogenen Datenordner ein, legt aber nie selbst eine Verbindung an
Ob die Verbindung steht, zeigt das Protokoll einstellungen/mcp-protokoll.jsonl (Startzeile der Erweiterung, keine Inhalte)."""
import json
import os
import shutil
from datetime import datetime

DATEI = "Rosetta.mcpb"
LOG_TAIL = 1024 * 1024


def zeiger():
    return os.path.join(os.path.expanduser("~"), ".rosetta", "verbindung.json")


def lesen():
    try:
        with open(zeiger(), encoding="utf-8") as fh:
            d = json.load(fh)
        return d if isinstance(d, dict) and isinstance(d.get("daten"), str) else None
    except (OSError, ValueError):
        return None


def schreiben(daten, seit):
    p = zeiger()
    os.makedirs(os.path.dirname(p), mode=0o700, exist_ok=True)
    tmp = p + ".neu"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump({"daten": os.path.abspath(daten), "seit": seit}, fh, ensure_ascii=False)
    os.replace(tmp, p)


def verbinden(daten):
    schreiben(daten, datetime.now().isoformat(timespec="seconds"))


def trennen():
    try:
        os.remove(zeiger())
    except FileNotFoundError:
        pass


def nachziehen(daten):
    d = lesen()
    if d and d["daten"] != os.path.abspath(daten):
        try:
            schreiben(daten, str(d.get("seit") or ""))
        except OSError:
            pass


def letzte_nutzung(daten, seit):
    """(time of the last line, version of the last start) since the connection was switched on; ("", "") if Claude never started it."""
    try:
        with open(os.path.join(daten, "einstellungen", "mcp-protokoll.jsonl"), "rb") as fh:
            fh.seek(max(0, os.fstat(fh.fileno()).st_size - LOG_TAIL))
            lines = fh.read().decode("utf-8", "replace").split("\n")
    except OSError:
        return "", ""
    last, version = "", ""
    for line in lines:
        try:
            d = json.loads(line)
        except ValueError:
            continue
        if not isinstance(d, dict) or not isinstance(d.get("zeit"), str) or d["zeit"] < seit:
            continue
        last = d["zeit"]
        if d.get("werkzeug") == "verbunden":
            version = str(d.get("version") or "")[:40]
    return (last, version) if version else ("", "")


def erweiterung(app_dir):
    """The file that ships with Rosetta; in the repo it lies next to the server."""
    for p in (os.path.join(app_dir, "mcp", DATEI), os.path.join(app_dir, "..", "mcp", DATEI)):
        if os.path.isfile(p):
            return os.path.abspath(p)
    return ""


def zustand(daten, app_dir, programm):
    d = lesen()
    seit = str(d.get("seit") or "") if d else ""
    zuletzt, version = letzte_nutzung(daten, seit) if d else ("", "")
    return {"an": bool(d), "seit": seit, "zuletzt": zuletzt, "version": version, "programm": bool(programm), "datei": bool(erweiterung(app_dir))}


def ablegen(app_dir, ordner):
    """Copies the file to the downloads folder, for people who install it by hand in Claude."""
    os.makedirs(ordner, exist_ok=True)
    ziel = os.path.join(ordner, DATEI)
    shutil.copyfile(erweiterung(app_dir), ziel)
    return ziel
