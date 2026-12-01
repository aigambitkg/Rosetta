#!/usr/bin/env python3
"""Baut die Landingpage: build/landing/index.html plus download/ mit den fertigen Paketen.
Aufruf (nach pakete/bauen.py, auf dem Mac nach app/paket.sh):  python3 landing/bauen.py
Impressum und Datenschutzerklärung: ROSETTA_IMPRESSUM und ROSETTA_DATENSCHUTZ als Adresse setzen.
Der Ordner build/landing kann so auf jeden statischen Webspace (z. B. Netlify) gelegt werden."""
import glob
import json
import urllib.request
import os
import re
import shutil
import sys

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BUILD = os.path.join(REPO, "build")
OUT = os.path.join(BUILD, "landing")


META = {
    "de": {"TITLE": "Rosetta | Dein Arbeitsplatz mit eingebautem Standard", "LOCALE": "de_DE",
           "DESC": "Rosetta ist der Arbeitsplatz mit eingebautem Standard: Abläufe, Tools und Regeln an einem Ort. Läuft auf deinem Rechner, deine Daten bleiben bei dir.",
           "OGALT": "Rosetta-Logo: ein Stein mit drei Schriftbändern, daneben der Leitsatz"},
    "en": {"TITLE": "Rosetta | Your workplace with the standard built in", "LOCALE": "en_US",
           "DESC": "Rosetta is the workplace with the standard built in: workflows, tools and rules in one place. Runs on your computer, your data stays with you.",
           "OGALT": "Rosetta logo: a stone with three bands of script, next to the tagline"},
}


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
    # ROSETTA_DOWNLOAD_BASE gesetzt (z. B. GitHub Releases): Links zeigen dorthin, nichts wird kopiert.
    remote = os.environ.get("ROSETTA_DOWNLOAD_BASE", "").strip()
    if remote and not remote.endswith("/"):
        remote += "/"
    for key, pattern in (("WIN", "Rosetta-Setup.exe"), ("MAC", "Rosetta.dmg"), ("LINUX", "rosetta_*_all.deb")):
        if remote:
            found[key] = pattern.replace("*", ver.replace("-", "."))
            continue
        hits = sorted(glob.glob(os.path.join(BUILD, pattern)))
        name = os.path.basename(hits[-1]) if hits else pattern.replace("*", ver.replace("-", "."))
        if hits:
            shutil.copy2(hits[-1], os.path.join(dl, name))
        else:
            print("fehlt noch:", name)
        found[key] = name
    # Logo, Favicons und Vorschaubilder (Quellen: icons/, landing/bilder/)
    os.makedirs(os.path.join(OUT, "bilder"))
    for src, dst in (("icons/favicon.ico", "favicon.ico"), ("icons/favicon-32.png", "favicon-32.png"),
                     ("icons/apple-touch-icon.png", "apple-touch-icon.png"), ("icons/rosetta-128.png", "bilder/rosetta-logo.png"),
                     ("landing/bilder/og-de.jpg", "bilder/og-de.jpg"), ("landing/bilder/og-en.jpg", "bilder/og-en.jpg")):
        shutil.copy2(os.path.join(REPO, src), os.path.join(OUT, dst))
    site = (os.environ.get("ROSETTA_SITE") or (os.environ.get("URL", "") if os.environ.get("NETLIFY") else "")).rstrip("/")
    urls = {k: (remote + v if remote else "download/" + v) for k, v in found.items()}
    if remote:
        os.rmdir(dl)
        # GitHub Releases: nur Dateien verlinken, die im neuesten Release wirklich liegen (sonst "Download folgt")
        m = re.match(r"https://github\.com/([^/]+)/([^/]+)/releases/", remote)
        if m:
            assets = set()
            try:
                req = urllib.request.Request(f"https://api.github.com/repos/{m.group(1)}/{m.group(2)}/releases/latest",
                                             headers={"Accept": "application/vnd.github+json", "User-Agent": "rosetta-landing-build"})
                with urllib.request.urlopen(req, timeout=15) as r:
                    assets = {a["name"] for a in json.load(r).get("assets", [])}
            except Exception as e:
                print("GitHub-Release nicht erreichbar (Repo privat oder noch kein Release):", e)
            for k, v in found.items():
                if v not in assets:
                    print("noch nicht im Release:", v)
                    urls[k] = ""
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
        meta = META[code]
        self_url = site + ("/" if code == "de" else "/en/")
        ld = {"@context": "https://schema.org", "@type": "SoftwareApplication", "name": "Rosetta",
              "applicationCategory": "BusinessApplication", "operatingSystem": "Windows, macOS, Linux",
              "softwareVersion": ver, "inLanguage": ["de", "en"], "description": meta["DESC"],
              "offers": {"@type": "Offer", "price": "0", "priceCurrency": "EUR"},
              "license": "https://www.apache.org/licenses/LICENSE-2.0",
              "codeRepository": "https://github.com/aigambitkg/Rosetta",
              "publisher": {"@type": "Organization", "name": "AI-Gambit"},
              "image": site + "/bilder/og-" + code + ".jpg" if site else "bilder/og-" + code + ".jpg"}
        extra = {**meta, "SELFURL": self_url, "WINURL": urls["WIN"] and (urls["WIN"] if remote else vals["BASE"] + urls["WIN"]),
                 "MACURL": urls["MAC"] and (urls["MAC"] if remote else vals["BASE"] + urls["MAC"]),
                 "LINUXURL": urls["LINUX"] and (urls["LINUX"] if remote else vals["BASE"] + urls["LINUX"]), "JSONLD": json.dumps(ld, ensure_ascii=False).replace("</", "<\\/"),
                 "OGIMG": (site + "/" if site else vals["BASE"]) + "bilder/og-" + code + ".jpg"}
        for key, value in {**common, **vals, **extra, "DEURL": site + "/", "ENURL": site + "/en/"}.items():
            text = text.replace(f"/*@@{key}@@*/", value)
        target = os.path.join(OUT, "index.html" if code == "de" else os.path.join("en", "index.html"))
        os.makedirs(os.path.dirname(target), exist_ok=True)
        with open(target, "w", encoding="utf-8") as fh:
            fh.write(text)
    if site:
        with open(os.path.join(OUT, "robots.txt"), "w", encoding="utf-8") as fh:
            fh.write(f"User-agent: *\nAllow: /\nSitemap: {site}/sitemap.xml\n")
        alt = f'<xhtml:link rel="alternate" hreflang="de" href="{site}/"/><xhtml:link rel="alternate" hreflang="en" href="{site}/en/"/>'
        urls = "".join(f"<url><loc>{site}{p}</loc><lastmod>{ver[:10]}</lastmod>{alt}</url>" for p in ("/", "/en/"))
        with open(os.path.join(OUT, "sitemap.xml"), "w", encoding="utf-8") as fh:
            fh.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">' + urls + "</urlset>\n")
    print("gebaut:", OUT, "(Deutsch und Englisch)")


if __name__ == "__main__":
    main()
