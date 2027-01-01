#!/usr/bin/env python3
"""Release-Werkzeug für automatische Updates: Schlüssel erzeugen, öffentlichen Schlüssel einbauen, Update-Datei signieren.

Einmalig (auf dem Rechner, der Releases anlegt; der private Schlüssel verlässt ihn nie und kommt nie ins Repo):
  python3 pakete/update_signieren.py schluessel
      legt ~/.rosetta/update-schluessel.json an (nur für dich lesbar) und baut den öffentlichen Schlüssel ein
      (pakete/update-schluessel.pub, linux/rosetta_update.py, app/Update.swift, windows/app/Update.cs).
      Diese vier Dateien committen. Ab der nächsten Version können die Apps Updates prüfen.
  python3 pakete/update_signieren.py einbauen <öffentlicher Schlüssel>
      nur einbauen (z. B. wenn der Schlüssel auf einem anderen Rechner erzeugt wurde)

Bei jedem Release, nachdem exe, dmg und deb gebaut sind:
  python3 pakete/update_signieren.py signieren --version 2027.01.01.1 --ordner <Ordner mit den Dateien>
      Version wie im Tag ohne "v": bisher JJJJ.MM.TT.N, ab dem Release nach 2027V0.35 der Name selbst (JJJJVx.y).
      Apps bis einschließlich 2026V0.34 (2026.12.20.1) nehmen nur die Datumsform an.
      schreibt <Ordner>/rosetta-update.json; diese Datei mit ins GitHub-Release laden.
      Notizen kommen aus docs/releases/<version>.md (Abschnitt "Neu in dieser Version" und Zeile "**New:**").
      Optional: --hinweis-de/--hinweis-en für einen Sicherheitshinweis, den die Apps hervorheben.
  python3 pakete/update_signieren.py pruefen <Ordner>/rosetta-update.json
      zeigt, was die Apps daraus lesen würden.

Schlüssel anderswo ablegen: Umgebungsvariable ROSETTA_UPDATE_KEY=<Pfad>."""
import argparse
import datetime
import json
import os
import re
import stat
import sys

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(REPO, "linux"))
import rosetta_update as ru  # noqa: E402

KEY_FILE = os.environ.get("ROSETTA_UPDATE_KEY") or os.path.join(os.path.expanduser("~"), ".rosetta", "update-schluessel.json")
PUB_FILE = os.path.join(REPO, "pakete", "update-schluessel.pub")
# Stellen im Quelltext, an denen der öffentliche Schlüssel steht (je eine Zeile, Wert in Anführungszeichen)
EMBED = [("linux/rosetta_update.py", r'^UPDATE_KEY = "[^"]*"$', 'UPDATE_KEY = "{}"'),
         ("app/Update.swift", r'^let updateKey = "[^"]*"$', 'let updateKey = "{}"'),
         ("windows/app/Update.cs", r'^(\s*)static readonly string UpdateKey = "[^"]*";$', r'\g<1>static readonly string UpdateKey = "{}";')]
FILES = {"windows": "Rosetta-Setup.exe", "mac": "Rosetta.dmg", "linux": "rosetta_{v}_all.deb"}


def load_private():
    try:
        with open(KEY_FILE, encoding="utf-8") as fh:
            k = json.load(fh)
        d = int(k["d"], 16)
        pub = ru.public_of(d)
        if ru.public_to_b64(pub) != k["oeffentlich"]:
            raise ValueError
        return d, k["oeffentlich"]
    except (OSError, ValueError, KeyError):
        sys.exit(f"Kein gültiger Update-Schlüssel in {KEY_FILE}. Erst: python3 pakete/update_signieren.py schluessel")


def embed(pub_b64):
    ru.public_from_b64(pub_b64)  # prüft den Schlüssel
    for rel, pattern, repl in EMBED:
        path = os.path.join(REPO, rel)
        with open(path, encoding="utf-8") as fh:
            text = fh.read()
        new, n = re.subn(pattern, repl.replace("{}", pub_b64), text, count=1, flags=re.M)
        if n != 1:
            sys.exit(f"Stelle für den Schlüssel in {rel} nicht gefunden.")
        with open(path, "w", encoding="utf-8", newline="") as fh:
            fh.write(new)
    with open(PUB_FILE, "w", encoding="utf-8") as fh:
        fh.write(pub_b64 + "\n")
    print("Öffentlicher Schlüssel eingebaut in:", ", ".join(r for r, _, _ in EMBED), "und pakete/update-schluessel.pub")


def cmd_key(_a):
    if os.path.exists(KEY_FILE):
        sys.exit(f"{KEY_FILE} gibt es schon. Ein neuer Schlüssel macht Updates für alle bisherigen Installationen unmöglich. "
                 "Wenn das wirklich gewollt ist (z. B. Verdacht auf Diebstahl), die Datei vorher selbst wegsichern.")
    d = ru.new_private()
    pub = ru.public_to_b64(ru.public_of(d))
    os.makedirs(os.path.dirname(KEY_FILE), exist_ok=True)
    fd = os.open(KEY_FILE, os.O_WRONLY | os.O_CREAT | os.O_EXCL, stat.S_IRUSR | stat.S_IWUSR)
    with os.fdopen(fd, "w", encoding="utf-8") as fh:
        json.dump({"art": "rosetta-update-schluessel", "kurve": "P-256", "d": format(d, "064x"), "oeffentlich": pub,
                   "erzeugt": datetime.date.today().isoformat(),
                   "hinweis": "Privat. Nie weitergeben, nie ins Repo. Sicher aufbewahren (z. B. verschlüsselte Sicherung)."}, fh, indent=1)
    print("Privater Schlüssel:", KEY_FILE, "(nur für dich lesbar, bitte zusätzlich sicher sichern)")
    print("Öffentlicher Schlüssel:", pub)
    embed(pub)


def notes(version):
    path = os.path.join(REPO, "docs", "releases", version + ".md")
    try:
        with open(path, encoding="utf-8") as fh:
            text = fh.read()
    except OSError:
        return {"de": f"Rosetta {version}", "en": f"Rosetta {version}"}
    de = re.search(r"### Neu in dieser Version\s*\n(.*?)(\n###|\n---|\Z)", text, re.S)
    en = re.search(r"\*\*New:\*\*\s*(.+)", text)
    clean = lambda s: re.sub(r"\*\*|`", "", s).strip()
    de_items = [clean(re.sub(r"^\s*-\s*", "", ln)) for ln in (de.group(1).splitlines() if de else []) if ln.strip().startswith("-")]
    return {"de": "\n".join("• " + x for x in de_items)[:ru.NOTE_LIMIT] or f"Rosetta {version}",
            "en": ("• " + "\n• ".join(clean(x) for x in en.group(1).split(" · ")))[:ru.NOTE_LIMIT] if en else f"Rosetta {version}"}


def cmd_sign(a):
    if not ru.VERSION_RE.match(a.version):
        sys.exit("Version bitte als JJJJ.MM.TT.N (z. B. 2027.01.01.1) oder JJJJVx.y (z. B. 2027V0.36)")
    d, pub = load_private()
    if ru.UPDATE_KEY != pub:
        sys.exit("Der eingebaute öffentliche Schlüssel passt nicht zu deinem privaten Schlüssel. Erst einbauen und neu bauen.")
    files = {}
    for plat, pattern in FILES.items():
        name = pattern.format(v=a.version)
        path = os.path.join(a.ordner, name)
        if not os.path.isfile(path):
            print(f"Hinweis: {name} fehlt, {plat} bekommt dieses Update nicht automatisch.")
            continue
        files[plat] = {"name": name, "sha256": ru.sha256_file(path), "groesse": os.path.getsize(path)}
    if not files:
        sys.exit("Keine Release-Dateien gefunden.")
    hinweis = {k: v for k, v in (("de", a.hinweis_de), ("en", a.hinweis_en)) if v}
    out = ru.make_manifest(d, a.version, files, notes(a.version), hinweis or None, datetime.date.today().isoformat())
    target = os.path.join(a.ordner, "rosetta-update.json")
    with open(target, "w", encoding="utf-8") as fh:
        fh.write(out)
    for plat in files:
        got = ru.check_manifest(out.encode(), pub, "0.0.0.0", plat)
        assert got and got["version"] == a.version
    print("geschrieben:", target, "für", ", ".join(files))


def cmd_check(a):
    with open(a.datei, "rb") as fh:
        raw = fh.read()
    for plat in ru.PLATFORMS:
        try:
            print(plat, json.dumps(ru.check_manifest(raw, ru.UPDATE_KEY, "0.0.0.0", plat), ensure_ascii=False, indent=1))
        except ru.UpdateFehler as e:
            print(plat, "abgelehnt:", e)


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("schluessel").set_defaults(fn=cmd_key)
    e = sub.add_parser("einbauen")
    e.add_argument("oeffentlich")
    e.set_defaults(fn=lambda a: embed(a.oeffentlich))
    s = sub.add_parser("signieren")
    s.add_argument("--version", required=True)
    s.add_argument("--ordner", required=True)
    s.add_argument("--hinweis-de", default="")
    s.add_argument("--hinweis-en", default="")
    s.set_defaults(fn=cmd_sign)
    c = sub.add_parser("pruefen")
    c.add_argument("datei")
    c.set_defaults(fn=cmd_check)
    a = p.parse_args()
    a.fn(a)


if __name__ == "__main__":
    main()
