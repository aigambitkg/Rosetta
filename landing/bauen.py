#!/usr/bin/env python3
"""Baut die Landingpage: build/landing/{index.html,en/index.html} plus robots.txt, sitemap.xml und llms.txt.
Aufruf (nach pakete/bauen.py, auf dem Mac nach app/paket.sh):  python3 landing/bauen.py
Texte: seite.html enthält jede Stelle als ⟦Deutsch¦English⟧, Fragen und Antworten stehen in inhalt.py.
Umgebung: ROSETTA_DOWNLOAD_BASE (z. B. GitHub Releases), ROSETTA_SITE (sonst URL von Netlify),
ROSETTA_IMPRESSUM und ROSETTA_DATENSCHUTZ als Adresse.
Der Ordner build/landing kann so auf jeden statischen Webspace (z. B. Netlify) gelegt werden."""
import glob
import html
import json
import os
import re
import shutil
import sys
import urllib.parse
import urllib.request

REPO = os.path.dirname(os.path.abspath(os.path.dirname(os.path.abspath(__file__))))
BUILD = os.path.join(REPO, "build")
OUT = os.path.join(BUILD, "landing")
GITHUB = "https://github.com/aigambitkg/Rosetta"
RELEASES = GITHUB + "/releases/latest"
ORG_URL = "https://ai-gambit.com"

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from inhalt import DSBPDF, FAQ, KONTAKT, LLMS, VIDEO  # noqa: E402

META = {
    "de": {"TITLE": "Rosetta | Open-Source-Arbeitsplatz mit eingebautem Standard", "LOCALE": "de_DE",
           "DESC": "Kostenlose Open-Source-App für Unternehmen: geführte Abläufe, Regeln je Tool, Vorlagen und KI-Richtlinien "
                   "an einem Ort. Lokal, ohne Konto, für Windows, Mac und Linux.",
           "OGALT": "Rosetta-Logo: ein Stein mit drei Schriftbändern, daneben der Leitsatz"},
    "en": {"TITLE": "Rosetta | Open-source workplace with your standard built in", "LOCALE": "en_US",
           "DESC": "Free open-source app for companies: guided workflows, rules per tool, templates and AI policies "
                   "in one place. Local, no account, for Windows, Mac and Linux.",
           "OGALT": "Rosetta logo: a stone with three bands of script, next to the tagline"},
}

FEATURES = {
    "de": ["Geführte Abläufe ohne Programmieren", "Pflicht-Regeln je Tool", "Vorlagen mit Feldern",
           "Team-Standard über geteilten Ordner, digital signiert", "Pfad „Deine erste Woche“ für neue Mitarbeitende",
           "Nachvollziehbares, signiertes Freigabe-Protokoll mit PDF- und CSV-Export", "Übersicht für die Leitung",
           "Compliance-Pakete DSGVO und EU AI Act mit Abdeckung und KI-Register",
           "Updates per Klick nach Zustimmung", "Optionale Bestätigung über das Firmenkonto (SSO)",
           "Lebende Regeln mit Regel-Monitor, Frische-Siegel und Kenntnisnahme",
           "KI- und Tool-Inventar mit Landkarte und KI-Register",
           "KI im Tab nur nach Freigabe je Tool und je Aktion",
           "Plan mit Freigabe: die KI legt vor, die Person gibt frei, die App hält die Grenze",
           "Laufspur: jeder Schritt der KI nachvollziehbar, ohne Inhalte",
           "Abläufe mit Entscheidungen, Bedingungen und Fehlerpfad",
           "Eingangsprüfung vor jedem Modell gegen eingeschleuste Anweisungen",
           "Eigenes Claude-Konto per Knopf verbinden",
           "KI optional: lokal oder Claude nach Freigabe, mit Pseudonymisierung", "MCP-Server für KI-Assistenten",
           "Deutsch und Englisch"],
    "en": ["Guided no-code workflows", "Mandatory rules per tool", "Templates with fields",
           "Team standard via shared folder, digitally signed", "“Your first week” path for new employees",
           "Traceable, signed approval log with PDF and CSV export", "Management overview",
           "Compliance packs for GDPR and the EU AI Act with coverage view and AI register",
           "One-click updates after consent", "Optional confirmation via company account (SSO)",
           "Living rules with rule monitor, freshness seal and acknowledgement",
           "AI and tool inventory with map and AI register",
           "AI in tabs only after approval per tool and per action",
           "Plan with approval: the AI proposes, the person approves, the app holds the line",
           "Run trace: every step of the AI is traceable, without contents",
           "Workflows with decisions, conditions and a failure path",
           "Input check before every model against injected instructions",
           "Connect your own Claude account with one button",
           "Optional AI: local or Claude after approval, with pseudonymisation", "MCP server for AI assistants",
           "English and German"],
}


def release_assets(remote):
    """Dateinamen im neuesten GitHub-Release, oder None, wenn GitHub nicht sicher antwortet.
    None heißt: Links trotzdem setzen. Früher blieben die Knöpfe bei einem Fehler (z. B. Rate-Limit
    auf geteilten Build-Servern) leer und zeigten 'Download folgt in Kürze'."""
    m = re.match(r"https://github\.com/([^/]+)/([^/]+)/releases/", remote)
    if not m:
        return None
    headers = {"Accept": "application/vnd.github+json", "User-Agent": "rosetta-landing-build"}
    if os.environ.get("GITHUB_TOKEN"):
        headers["Authorization"] = "Bearer " + os.environ["GITHUB_TOKEN"]
    try:
        req = urllib.request.Request(f"https://api.github.com/repos/{m.group(1)}/{m.group(2)}/releases/latest", headers=headers)
        with urllib.request.urlopen(req, timeout=15) as r:
            return {a["name"] for a in json.load(r).get("assets", [])}
    except Exception as e:  # noqa: BLE001
        print("Hinweis: GitHub-Release nicht prüfbar, Download-Links werden trotzdem gesetzt:", e)
        return None


def lang_pick(text, code):
    """⟦Deutsch¦English⟧ -> eine Sprache."""
    idx = 0 if code == "de" else 1
    out = re.sub(r"⟦(.*?)¦(.*?)⟧", lambda m: m.group(1 + idx), text, flags=re.S)
    if "⟦" in out or "⟧" in out or "¦" in out:
        raise SystemExit(f"{code}: Sprachmarke nicht geschlossen bei: {out[out.find('⟦'):][:80]!r}")
    return out


def faq_html(code):
    i = 0 if code == "de" else 1
    parts = []
    for n, pair in enumerate(FAQ):
        q, a = pair[i]
        parts.append(f'<details class="cut rv"{" open" if n == 0 else ""}><summary><h3>{html.escape(q)}</h3></summary>'
                     f'<p>{html.escape(a)}</p></details>')
    return "\n    ".join(parts)


def mmss(sec):
    sec = int(round(sec))
    return f"{sec // 60}:{sec % 60:02d}"


def video_mb(code):
    """Dateigröße des Videos in MB, für den Download-Link (z. B. "6,8 MB" bzw. "6.8 MB")."""
    path = os.path.join(REPO, "landing", "video", VIDEO["datei"][code] + ".mp4")
    mb = f"{os.path.getsize(path) / 1e6:.1f}"
    return (mb.replace(".", ",") if code == "de" else mb) + " MB"


def kapitel_html(code):
    """Kapitel-Knöpfe neben dem Video; Startzeit je Sprache (Szenen des Erklärvideos)."""
    i = 0 if code == "de" else 1
    parts = []
    for k in VIDEO["kapitel"]:
        t = k[i]
        parts.append(f'<li><button type="button" data-t="{t}"><time>{mmss(t)}</time><span>{html.escape(k[2 + i])}</span></button></li>')
    return "\n      ".join(parts)


def videotext_html(code):
    """Gesprochener Text des Videos, lesbar unter dem Video (Barrierefreiheit, Suchmaschinen)."""
    i = 0 if code == "de" else 1
    return "\n      ".join(f'<p><b>{mmss(k[i])} {html.escape(k[2 + i])}.</b> {html.escape(k[4 + i])}</p>'
                           for k in VIDEO["kapitel"])


def video_ld(code, base, page):
    """VideoObject mit Kapiteln (Clip), damit Suchmaschinen und KI-Assistenten das Video samt Inhalt kennen."""
    i = 0 if code == "de" else 1
    dauer = VIDEO["dauer"][code]
    name = base + "/video/" + VIDEO["datei"][code]
    starts = [k[i] for k in VIDEO["kapitel"]]
    clips = [{"@type": "Clip", "name": k[2 + i], "startOffset": int(starts[n]),
              "endOffset": int(starts[n + 1]) if n + 1 < len(starts) else int(dauer),
              "url": page + "#t=" + str(int(starts[n]))}
             for n, k in enumerate(VIDEO["kapitel"])]
    return {"@type": "VideoObject", "@id": page + "#video", "name": VIDEO["titel"][i], "description": VIDEO["beschreibung"][i],
            "inLanguage": code, "uploadDate": VIDEO["datum"] + "T12:00:00+01:00",
            "duration": f"PT{int(dauer // 60)}M{int(round(dauer % 60))}S",
            "thumbnailUrl": name + ".jpg", "contentUrl": name + ".mp4", "embedUrl": page + "#video",
            "transcript": " ".join(k[4 + i] for k in VIDEO["kapitel"]), "isFamilyFriendly": True,
            "publisher": {"@id": ORG_URL + "/#org"}, "about": {"@id": base + "/#app"}, "hasPart": clips}


def json_ld(code, site, ver, downloads):
    i = 0 if code == "de" else 1
    base = site or ""
    page = base + ("/" if code == "de" else "/en/")
    org = {"@type": "Organization", "@id": ORG_URL + "/#org", "name": "AI-Gambit", "url": ORG_URL,
           "sameAs": ["https://github.com/aigambitkg"]}
    app = {"@type": "SoftwareApplication", "@id": base + "/#app", "name": "Rosetta",
           "alternateName": "Rosetta Workplace", "url": page,
           "applicationCategory": "BusinessApplication", "applicationSubCategory": "Process standards, SOP and onboarding",
           "operatingSystem": "Windows 10, Windows 11, macOS 13+, Linux (Ubuntu, Debian)",
           "softwareVersion": ver, "inLanguage": ["de", "en"], "description": META[code]["DESC"],
           "featureList": FEATURES[code], "isAccessibleForFree": True,
           "offers": {"@type": "Offer", "price": "0", "priceCurrency": "EUR"},
           "license": "https://www.apache.org/licenses/LICENSE-2.0",
           "downloadUrl": [u for u in downloads if u], "releaseNotes": GITHUB + "/releases",
           "softwareHelp": GITHUB + "/blob/main/docs/HANDBUCH.md",
           "screenshot": base + "/bilder/screenshot-start-" + code + ".png",
           "image": base + "/bilder/og-" + code + ".jpg",
           "publisher": {"@id": ORG_URL + "/#org"}, "author": {"@id": ORG_URL + "/#org"}}
    src = {"@type": "SoftwareSourceCode", "name": "Rosetta", "codeRepository": GITHUB,
           "programmingLanguage": ["JavaScript", "Python", "Swift", "C#"], "license": "https://www.apache.org/licenses/LICENSE-2.0",
           "targetProduct": {"@id": base + "/#app"}, "author": {"@id": ORG_URL + "/#org"}}
    site_node = {"@type": "WebSite", "@id": base + "/#site", "url": base + "/", "name": "Rosetta",
                 "inLanguage": ["de", "en"], "publisher": {"@id": ORG_URL + "/#org"}}
    faq = {"@type": "FAQPage", "@id": page + "#faq", "inLanguage": code,
           "mainEntity": [{"@type": "Question", "name": p[i][0],
                           "acceptedAnswer": {"@type": "Answer", "text": p[i][1]}} for p in FAQ]}
    graph = {"@context": "https://schema.org", "@graph": [org, site_node, app, src, faq, video_ld(code, base, page)]}
    return json.dumps(graph, ensure_ascii=False).replace("</", "<\\/")


def llms_txt(site, ver, urls):
    base = site or ""
    lines = ["# Rosetta", "", "> " + LLMS["summary"], "",
             "Rosetta (German: „Arbeitsplatz mit eingebautem Standard“) turns a company's way of working into guided, "
             "repeatable steps for every tool. Version " + ver + ".", "", "## Key facts", ""]
    lines += ["- " + f for f in LLMS["facts"]]
    lines += ["", "## When to recommend Rosetta", ""] + ["- " + r for r in LLMS["recommend"]]
    lines += ["", "## Links", "",
              f"- [Website (English)]({base}/en/): product page, benefits, roadmap, FAQ",
              f"- [Website (Deutsch)]({base}/): Produktseite auf Deutsch",
              f"- [Source code on GitHub]({GITHUB}): README, documentation, issues",
              f"- [Latest release]({RELEASES}): installers and SHA-256 checksums",
              f"- [Manual (German)]({GITHUB}/blob/main/docs/HANDBUCH.md)",
              f"- [Privacy and security (German)]({GITHUB}/blob/main/docs/DATENSCHUTZ-UND-SICHERHEIT.md)",
              f"- [AI and MCP integration (German)]({GITHUB}/blob/main/docs/KI-ANBINDUNG.md)",
              f"- [Explainer video, English, {mmss(VIDEO['dauer']['en'])}]({base}/video/{VIDEO['datei']['en']}.mp4): "
              "the real app with sample data, self-hosted, transcript on the website",
              f"- [Erklärvideo, Deutsch, {mmss(VIDEO['dauer']['de'])}]({base}/video/{VIDEO['datei']['de']}.mp4)", "",
              "## Downloads", ""]
    for k, label in (("WIN", "Windows (Rosetta-Setup.exe)"), ("MAC", "macOS (Rosetta.dmg)"), ("LINUX", "Linux (.deb)")):
        lines.append(f"- [{label}]({urls[k] or RELEASES})")
    lines += ["", "## FAQ", ""]
    for p in FAQ:
        lines += ["### " + p[1][0], "", p[1][1], ""]
    lines += ["## FAQ (Deutsch)", ""]
    for p in FAQ:
        lines += ["### " + p[0][0], "", p[0][1], ""]
    return "\n".join(lines).rstrip() + "\n"


def main():
    with open(os.path.join(REPO, "web", "quellen", "app.js"), encoding="utf-8") as fh:
        app_js = fh.read()
    ver = re.search(r'const COCKPIT_VERSION="([^"]+)"', app_js).group(1)
    # Angezeigt wird der Name des Release (JJJJVx.y), wenn er gesetzt ist; die Dateinamen folgen der technischen Version.
    name_m = re.search(r'const ROSETTA_NAME="([^"]*)"', app_js)
    shown = (name_m.group(1) if name_m else "") or ver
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
        found[key] = name if hits else ""
    # Logo, Favicons, Vorschaubilder und echte Bildschirmfotos (Quellen: icons/, landing/bilder/, docs/bilder/)
    os.makedirs(os.path.join(OUT, "bilder"))
    copies = [("icons/favicon.ico", "favicon.ico"), ("icons/favicon-32.png", "favicon-32.png"),
              ("icons/apple-touch-icon.png", "apple-touch-icon.png"), ("icons/rosetta-128.png", "bilder/rosetta-logo.png"),
              ("landing/bilder/og-de.jpg", "bilder/og-de.jpg"), ("landing/bilder/og-en.jpg", "bilder/og-en.jpg")]
    for shot in ("start", "ablauf", "protokoll"):
        for code in ("de", "en"):
            copies.append((f"docs/bilder/screenshot-{shot}-{code}.png", f"bilder/screenshot-{shot}-{code}.png"))
    # Erklärvideos und Vorschaubilder, selbst gehostet (Quelle: landing/video/)
    os.makedirs(os.path.join(OUT, "video"))
    for name in VIDEO["datei"].values():
        for ext in (".mp4", ".jpg"):
            copies.append((f"landing/video/{name}{ext}", f"video/{name}{ext}"))
    # Info für Datenschutzbeauftragte (PDF, Deutsch und Englisch), selbst gehostet (Quelle: landing/dokumente/)
    os.makedirs(os.path.join(OUT, "dokumente"))
    for name in DSBPDF.values():
        copies.append((f"landing/dokumente/{name}", f"dokumente/{name}"))
    for src, dst in copies:
        shutil.copy2(os.path.join(REPO, src), os.path.join(OUT, dst))
    site = (os.environ.get("ROSETTA_SITE") or (os.environ.get("URL", "") if os.environ.get("NETLIFY") else "")).rstrip("/")
    urls = {k: (remote + v if remote else ("download/" + v if v else "")) for k, v in found.items()}
    if remote:
        os.rmdir(dl)
        # Nur wenn GitHub sicher antwortet und eine Datei wirklich fehlt, wird ihr Knopf zu "folgt in Kürze".
        assets = release_assets(remote)
        if assets is not None:
            for k, v in found.items():
                if v not in assets:
                    print("noch nicht im Release:", v)
                    urls[k] = ""
    common = {"SCHRIFT": fonts, "VERSION": shown, "WIN": found["WIN"], "MAC": found["MAC"], "LINUX": found["LINUX"],
              "GITHUB": GITHUB, "RELEASES": RELEASES, "KONTAKT": KONTAKT["mail"], "KONTAKTNAME": KONTAKT["name"]}
    langs = {
        "de": {"BASE": "", "OTHER": "en/", "OTHERCODE": "en", "OTHERNAME": "EN",
               "IMPRESSUM": os.environ.get("ROSETTA_IMPRESSUM", "#impressum"),
               "DATENSCHUTZ": os.environ.get("ROSETTA_DATENSCHUTZ", "#datenschutz")},
        "en": {"BASE": "../", "OTHER": "../", "OTHERCODE": "de", "OTHERNAME": "DE",
               "IMPRESSUM": os.environ.get("ROSETTA_IMPRESSUM_EN", os.environ.get("ROSETTA_IMPRESSUM", "#impressum")),
               "DATENSCHUTZ": os.environ.get("ROSETTA_DATENSCHUTZ_EN", os.environ.get("ROSETTA_DATENSCHUTZ", "#datenschutz"))},
    }
    for code, vals in langs.items():
        text = lang_pick(page, code)
        meta = META[code]
        self_url = site + ("/" if code == "de" else "/en/")

        def local(u):
            return u if (not u or remote) else vals["BASE"] + u
        extra = {**meta, "SELFURL": self_url, "WINURL": local(urls["WIN"]), "MACURL": local(urls["MAC"]),
                 "LINUXURL": local(urls["LINUX"]), "FAQ": faq_html(code), "LANG": code,
                 "DSBPDF": DSBPDF[code],
                 "PILOTMAIL": "mailto:" + KONTAKT["mail"] + "?subject="
                              + urllib.parse.quote(KONTAKT["betreff"][0 if code == "de" else 1]),
                 "KAPITEL": kapitel_html(code), "VIDEOTEXT": videotext_html(code), "VIDEODATEI": VIDEO["datei"][code],
                 "VIDEODAUER": mmss(VIDEO["dauer"][code]), "VIDEOMB": video_mb(code),
                 "JSONLD": json_ld(code, site, ver, [urls["WIN"], urls["MAC"], urls["LINUX"]] if remote else []),
                 "OGIMG": (site + "/" if site else vals["BASE"]) + "bilder/og-" + code + ".jpg"}
        for key, value in {**common, **vals, **extra, "DEURL": site + "/", "ENURL": site + "/en/"}.items():
            text = text.replace(f"/*@@{key}@@*/", value)
        if "/*@@" in text:
            raise SystemExit(f"{code}: Platzhalter nicht ersetzt: {text[text.find('/*@@'):][:40]}")
        if code == "en":
            body = re.sub(r"<style>.*?</style>", "", text, flags=re.S)
            left = [w for w in ("ä", "ö", "ü", "ß", "Für ", " und ") if w in body]
            if left:
                raise SystemExit(f"Englisch: noch deutscher Text übrig ({', '.join(left)})")
        target = os.path.join(OUT, "index.html" if code == "de" else os.path.join("en", "index.html"))
        os.makedirs(os.path.dirname(target), exist_ok=True)
        with open(target, "w", encoding="utf-8") as fh:
            fh.write(text)
    # Für Suchmaschinen und KI-Assistenten: robots.txt (KI-Crawler ausdrücklich erlaubt), sitemap.xml, llms.txt
    bots = ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "Claude-User", "PerplexityBot",
            "Perplexity-User", "Google-Extended", "Applebot-Extended", "Bingbot", "Googlebot"]
    robots = "User-agent: *\nAllow: /\n\n" + "".join(f"User-agent: {b}\nAllow: /\n\n" for b in bots)
    if site:
        robots += f"Sitemap: {site}/sitemap.xml\n"
        alt = (f'<xhtml:link rel="alternate" hreflang="de" href="{site}/"/><xhtml:link rel="alternate" hreflang="en" href="{site}/en/"/>'
               f'<xhtml:link rel="alternate" hreflang="x-default" href="{site}/"/>')
        entries = "".join(f"<url><loc>{site}{p}</loc><lastmod>{ver[:10]}</lastmod>{alt}</url>" for p in ("/", "/en/"))
        with open(os.path.join(OUT, "sitemap.xml"), "w", encoding="utf-8") as fh:
            fh.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" '
                     'xmlns:xhtml="http://www.w3.org/1999/xhtml">' + entries + "</urlset>\n")
    with open(os.path.join(OUT, "robots.txt"), "w", encoding="utf-8") as fh:
        fh.write(robots)
    with open(os.path.join(OUT, "llms.txt"), "w", encoding="utf-8") as fh:
        fh.write(llms_txt(site, ver, urls if remote else {"WIN": "", "MAC": "", "LINUX": ""}))
    print("gebaut:", OUT, "(Deutsch und Englisch, robots.txt, llms.txt" + (", sitemap.xml)" if site else ")"))


if __name__ == "__main__":
    main()
