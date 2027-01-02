#!/usr/bin/env python3
"""Baut die Pakete aus diesem Repo:
  Rosetta-Setup.exe     Windows-App mit Installer (wenn dotnet und makensis vorhanden sind)
  rosetta_<v>_all.deb   Linux-Paket für Ubuntu/Pop!_OS (wenn dpkg-deb vorhanden ist)
  Rosetta-Linux/ und Rosetta-Windows/ (plus ZIP) wie bisher, ohne Installation per Skript
Die Mac-App (Rosetta.dmg) baut app/paket.sh auf einem Mac.
Aufruf: python3 pakete/bauen.py [Zielordner]   (Standard: build/)

Signieren (später, sobald ein Zertifikat da ist): Umgebungsvariable ROSETTA_WIN_SIGN als Befehl mit {datei},
z. B. "osslsigncode sign -pkcs12 firma.pfx -pass $PW -t http://timestamp.digicert.com -in {datei} -out {datei}.sig"
(der Befehl muss {datei}.sig erzeugen; dann wird sie übernommen)."""
import json
import os
import re
import shutil
import subprocess
import sys
import zipfile

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(REPO, "build")
DOCS = [("docs/DATENSCHUTZ-UND-SICHERHEIT.md", "DATENSCHUTZ-UND-SICHERHEIT.md"), ("docs/MCP-Konzept.md", "MCP-Konzept.md"),
        ("docs/ROSETTA-KONZEPT.md", "ROSETTA-KONZEPT.md"), ("docs/KI-ANBINDUNG.md", "KI-ANBINDUNG.md"), ("docs/CLAUDE-DESKTOP-ABO.md", "CLAUDE-DESKTOP-ABO.md"),
        ("LICENSE", "LIZENZ-Apache-2.0.txt"), ("LICENSES/THIRD-PARTY.md", "DRITTSOFTWARE-LIZENZEN.md")]
SEED = ["tools", "vorlagen", "prompts", "schnellzugriffe", "einstellungen", "ablaeufe"]
# personal or machine-specific files never go into a package
NEVER = {"meine-angaben.json", "nutzung.json", "mcp-protokoll.jsonl", "start.json", "team.json", "team-schluessel.json", "protokoll-schluessel.json",
         "team-stand.json", "ki.json", "ki-protokoll.jsonl"}
WEBVIEW2 = ("microsoft.web.webview2", "1.0.3240.44")


def cp(src, dst):
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    shutil.copy2(os.path.join(REPO, src), dst)


def crlf(path):
    with open(path, encoding="utf-8") as fh:
        text = fh.read().replace("\r\n", "\n").replace("\n", "\r\n")
    with open(path, "w", encoding="utf-8-sig", newline="") as fh:
        fh.write(text)


def common(root, setup):
    for sub in SEED:
        src = os.path.join(REPO, "daten", sub)
        for n in sorted(os.listdir(src)) if os.path.isdir(src) else []:
            if not n.startswith(".") and n not in NEVER:
                cp(f"daten/{sub}/{n}", os.path.join(setup, "daten", sub, n))
    cp("web/rosetta.html", os.path.join(setup, "rosetta.html"))
    cp("mcp/rosetta_mcp.py", os.path.join(setup, "mcp", "rosetta_mcp.py"))
    subprocess.run([sys.executable, os.path.join(REPO, "mcp", "bauen.py"), os.path.join(setup, "mcp", "Rosetta.mcpb")], check=True, stdout=subprocess.DEVNULL)
    for src, name in DOCS:
        cp(src, os.path.join(root, "dokumente", name))


def zipdir(folder):
    z = folder + ".zip"
    with zipfile.ZipFile(z, "w", zipfile.ZIP_DEFLATED) as zf:
        for base, _, files in os.walk(folder):
            for n in sorted(files):
                p = os.path.join(base, n)
                info = zipfile.ZipInfo.from_file(p, os.path.relpath(p, os.path.dirname(folder)))
                info.compress_type = zipfile.ZIP_DEFLATED
                if n == "Rosetta installieren" or n.endswith(".py"):
                    info.external_attr = (0o100755 << 16)
                with open(p, "rb") as fh:
                    zf.writestr(info, fh.read())
    return z


def version():
    with open(os.path.join(REPO, "web", "quellen", "app.js"), encoding="utf-8") as fh:
        m = re.search(r'const COCKPIT_VERSION="([^"]+)"', fh.read())
    return m.group(1) if m else "0"


def sign(path):
    cmd = os.environ.get("ROSETTA_WIN_SIGN")
    if not cmd:
        return
    subprocess.run(cmd.replace("{datei}", path), shell=True, check=True)
    if os.path.exists(path + ".sig"):
        os.replace(path + ".sig", path)


def webview2_dir():
    """The WebView2 SDK (NuGet package, BSD licence) is only needed to build; it is downloaded once into build/cache."""
    name, ver = WEBVIEW2
    target = os.path.join(OUT, "cache", f"{name}.{ver}")
    if os.path.exists(os.path.join(target, "lib", "net462", "Microsoft.Web.WebView2.Core.dll")):
        return target
    os.makedirs(target, exist_ok=True)
    pkg = target + ".nupkg"
    url = f"https://api.nuget.org/v3-flatcontainer/{name}/{ver}/{name}.{ver}.nupkg"
    subprocess.run(["curl", "-sSfL", "-o", pkg, url], check=True)
    with zipfile.ZipFile(pkg) as zf:
        zf.extractall(target)
    return target


def windows_setup(ver):
    if not (shutil.which("dotnet") and shutil.which("makensis")):
        print("übersprungen: Rosetta-Setup.exe (dotnet und makensis fehlen)")
        return None
    wv = webview2_dir()
    bin_dir = os.path.join(OUT, "win-app")
    shutil.rmtree(bin_dir, ignore_errors=True)
    nums = [int(x) for x in re.findall(r"\d+", ver)][:4]
    nums += [0] * (4 - len(nums))
    subprocess.run(["dotnet", "build", os.path.join(REPO, "windows", "app", "Rosetta.csproj"), "-c", "Release", "-nologo",
                    "-v", "q", f"-p:WebView2Dir={wv}", f"-o", bin_dir], check=True)
    app = os.path.join(OUT, "win-setup")
    shutil.rmtree(app, ignore_errors=True)
    os.makedirs(app)
    for n in ("Rosetta.exe", "Rosetta.exe.config", "Microsoft.Web.WebView2.Core.dll", "Microsoft.Web.WebView2.WinForms.dll", "WebView2Loader.dll"):
        if os.path.exists(os.path.join(bin_dir, n)):
            shutil.copy2(os.path.join(bin_dir, n), os.path.join(app, n))
    sign(os.path.join(app, "Rosetta.exe"))
    common(app, app)
    cp("icons/rosetta.ico", os.path.join(app, "rosetta.ico"))
    cp("pakete/LIESMICH-windows-app.txt", os.path.join(app, "LIESMICH.txt"))
    crlf(os.path.join(app, "LIESMICH.txt"))
    exe = os.path.join(OUT, "Rosetta-Setup.exe")
    subprocess.run(["makensis", "-V2", f"-DVERSION={'.'.join(map(str, nums))}", f"-DSRC={app}", f"-DOUTFILE={exe}",
                    os.path.join(REPO, "windows", "setup", "rosetta.nsi")], check=True)
    sign(exe)
    return exe


def linux_deb(ver):
    if not shutil.which("dpkg-deb"):
        print("übersprungen: .deb (dpkg-deb fehlt)")
        return None
    # Datumsversion: 2027-01-01.1 -> 2027.01.01.1. Name nach JJJJVx.y bleibt, wie er ist; im Paket steht er mit Epoche 1,
    # damit apt ihn über jede Datumsversion stellt (sonst gälte "2027V0.36" als älter als "2027.01.01.1").
    vform = re.fullmatch(r"\d{4}V\d{1,3}\.\d{1,3}", ver)
    debver = ver if vform else re.sub(r"[^0-9.]", ".", ver)
    pkgver = "1:" + debver if vform else debver
    root = os.path.join(OUT, "deb")
    shutil.rmtree(root, ignore_errors=True)
    opt = os.path.join(root, "opt", "rosetta")
    common(opt, opt)
    shutil.rmtree(os.path.join(opt, "dokumente"), ignore_errors=True)
    for n in ("rosetta_app.py", "rosetta_update.py", "rosetta_sso.py", "rosetta_claude.py", "rosetta_pruefung.py", "rosetta_plan.py", "rosetta_spur.py", "rosetta_wissen.py"):
        cp(f"linux/{n}", os.path.join(opt, n))
    cp("icons/rosetta.png", os.path.join(opt, "rosetta.png"))
    cp("icons/rosetta-512.png", os.path.join(root, "usr", "share", "icons", "hicolor", "512x512", "apps", "rosetta.png"))
    for src, name in DOCS:
        cp(src, os.path.join(root, "usr", "share", "doc", "rosetta", name))
    os.makedirs(os.path.join(root, "usr", "bin"))
    with open(os.path.join(root, "usr", "bin", "rosetta"), "w") as fh:
        fh.write('#!/bin/sh\nexec /usr/bin/python3 /opt/rosetta/rosetta_app.py "$@"\n')
    os.chmod(os.path.join(root, "usr", "bin", "rosetta"), 0o755)
    os.makedirs(os.path.join(root, "usr", "share", "applications"))
    with open(os.path.join(root, "usr", "share", "applications", "rosetta.desktop"), "w") as fh:
        fh.write("[Desktop Entry]\nType=Application\nName=Rosetta\nComment=Workflows, tools and rules in one place\n"
                 "Comment[de]=Abläufe, Tools und Regeln an einem Ort\n"
                 "Exec=rosetta\nIcon=rosetta\nTerminal=false\nCategories=Office;\nStartupWMClass=rosetta\n")
    os.makedirs(os.path.join(root, "DEBIAN"))
    size = sum(os.path.getsize(os.path.join(b, n)) for b, _, fs in os.walk(root) for n in fs) // 1024
    with open(os.path.join(root, "DEBIAN", "control"), "w") as fh:
        fh.write(f"Package: rosetta\nVersion: {pkgver}\nSection: office\nPriority: optional\nArchitecture: all\n"
                 f"Depends: python3 (>= 3.8), python3-gi, gir1.2-gtk-3.0, gir1.2-webkit2-4.1 | gir1.2-webkit2-4.0\n"
                 f"Installed-Size: {size}\nMaintainer: AI-Gambit <rosetta@ai-gambit.com>\n"
                 "Homepage: https://rosetta.ing\n"
                 "Description: Rosetta - Arbeitsplatz mit eingebautem Standard\n"
                 " Abläufe, Tools, Regeln und Vorlagen an einem Ort. Läuft lokal, Daten bleiben auf dem Rechner\n"
                 " (Dokumente/Rosetta/daten).\n")
    for b, ds, fs in os.walk(root):
        for d in ds:
            os.chmod(os.path.join(b, d), 0o755)
        for n in fs:
            p = os.path.join(b, n)
            if not p.endswith("/usr/bin/rosetta"):
                os.chmod(p, 0o644)
    deb = os.path.join(OUT, f"rosetta_{debver}_all.deb")
    subprocess.run(["dpkg-deb", "--root-owner-group", "-Zxz", "--build", root, deb], check=True, capture_output=True)
    return deb


def main():
    subprocess.run([sys.executable, os.path.join(REPO, "web", "quellen", "build.py")], check=True)
    shutil.copy2(os.path.join(REPO, "web", "quellen", "rosetta-offline.html"), os.path.join(REPO, "web", "rosetta.html"))
    # Linux
    lin = os.path.join(OUT, "Rosetta-Linux")
    shutil.rmtree(lin, ignore_errors=True)
    setup = os.path.join(lin, "setup")
    common(lin, setup)
    for n in ("rosetta_app.py", "rosetta_update.py", "rosetta_sso.py", "rosetta_claude.py", "rosetta_pruefung.py", "rosetta_plan.py", "rosetta_spur.py", "rosetta_wissen.py", "installer.py", "deinstallieren.py"):
        cp(f"linux/{n}", os.path.join(setup, n))
    cp("icons/rosetta.png", os.path.join(setup, "rosetta.png"))
    cp("linux/Rosetta installieren", os.path.join(lin, "Rosetta installieren"))
    os.chmod(os.path.join(lin, "Rosetta installieren"), 0o755)
    cp("pakete/LIESMICH-linux.txt", os.path.join(lin, "LIESMICH.txt"))
    # Windows
    win = os.path.join(OUT, "Rosetta-Windows")
    shutil.rmtree(win, ignore_errors=True)
    setup = os.path.join(win, "setup")
    common(win, setup)
    for n in ("installer.ps1", "deinstallieren.ps1"):
        cp(f"windows/{n}", os.path.join(setup, n))
    cp("icons/rosetta.ico", os.path.join(setup, "rosetta.ico"))
    cp("windows/Rosetta installieren.cmd", os.path.join(win, "Rosetta installieren.cmd"))
    cp("pakete/LIESMICH-windows.txt", os.path.join(win, "LIESMICH.txt"))
    crlf(os.path.join(win, "LIESMICH.txt"))
    for folder in (lin, win):
        print("gebaut:", zipdir(folder))
    ver = version()
    for built in (linux_deb(ver), windows_setup(ver)):
        if built:
            print("gebaut:", built)


if __name__ == "__main__":
    main()
