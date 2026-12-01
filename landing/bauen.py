#!/usr/bin/env python3
"""Baut die Landingpage: build/landing/index.html plus download/ mit den fertigen Paketen.
Aufruf (nach pakete/bauen.py, auf dem Mac nach app/paket.sh):  python3 landing/bauen.py
Impressum und Datenschutzerklärung: ROSETTA_IMPRESSUM und ROSETTA_DATENSCHUTZ als Adresse setzen.
Der Ordner build/landing kann so auf jeden statischen Webspace (z. B. Netlify) gelegt werden."""
import glob
import os
import re
import shutil
import sys

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BUILD = os.path.join(REPO, "build")
OUT = os.path.join(BUILD, "landing")


def main():
    with open(os.path.join(REPO, "web", "quellen", "app.js"), encoding="utf-8") as fh:
        ver = re.search(r'const COCKPIT_VERSION="([^"]+)"', fh.read()).group(1)
    with open(os.path.join(REPO, "web", "quellen", "schrift.css"), encoding="utf-8") as fh:
        fonts = fh.read()
    with open(os.path.join(REPO, "landing", "seite.html"), encoding="utf-8") as fh:
        page = fh.read()
    shutil.rmtree(OUT, ignore_errors=True)
    dl = os.path.join(OUT, "download")
    os.makedirs(dl)
    found = {}
    for key, pattern in (("WIN", "Rosetta-Setup.exe"), ("MAC", "Rosetta.dmg"), ("LINUX", "rosetta_*_all.deb")):
        hits = sorted(glob.glob(os.path.join(BUILD, pattern)))
        name = os.path.basename(hits[-1]) if hits else pattern.replace("*", ver.replace("-", "."))
        if hits:
            shutil.copy2(hits[-1], os.path.join(dl, name))
        else:
            print("fehlt noch:", name)
        found[key] = name
    site = os.environ.get("ROSETTA_SITE", "").rstrip("/")
    common = {"SCHRIFT": fonts, "VERSION": ver, "WIN": found["WIN"], "MAC": found["MAC"], "LINUX": found["LINUX"]}
    langs = {
        "de": {"BASE": "", "OTHER": "en/", "OTHERCODE": "en", "OTHERNAME": "EN",
               "IMPRESSUM": os.environ.get("ROSETTA_IMPRESSUM", "#impressum"),
               "DATENSCHUTZ": os.environ.get("ROSETTA_DATENSCHUTZ", "#datenschutz")},
        "en": {"BASE": "../", "OTHER": "../", "OTHERCODE": "de", "OTHERNAME": "DE",
               "IMPRESSUM": os.environ.get("ROSETTA_IMPRESSUM_EN", os.environ.get("ROSETTA_IMPRESSUM", "#impressum")),
               "DATENSCHUTZ": os.environ.get("ROSETTA_DATENSCHUTZ_EN", os.environ.get("ROSETTA_DATENSCHUTZ", "#datenschutz"))},
    }
    for code, vals in langs.items():
        text = page
        if code == "en":
            sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
            from en import PAIRS
            for de, en in PAIRS:
                if de not in text:
                    raise SystemExit(f"Englisch: Text nicht gefunden: {de[:60]}")
                text = text.replace(de, en)
            left = [w for w in ("ä", "ö", "ü", "ß", "Für ", " und ") if w in re.sub(r"<style>.*?</style>", "", text, flags=re.S)]
            if left:
                raise SystemExit(f"Englisch: noch deutscher Text übrig ({', '.join(left)})")
        for key, value in {**common, **vals, "DEURL": site + "/", "ENURL": site + "/en/"}.items():
            text = text.replace(f"/*@@{key}@@*/", value)
        target = os.path.join(OUT, "index.html" if code == "de" else os.path.join("en", "index.html"))
        os.makedirs(os.path.dirname(target), exist_ok=True)
        with open(target, "w", encoding="utf-8") as fh:
            fh.write(text)
    print("gebaut:", OUT, "(Deutsch und Englisch)")


if __name__ == "__main__":
    main()
