"""Wissensbasis (Harness Phase 4, Schritt A): Dateien im Ordner „wissen“ des Datenordners.

Ein Eintrag ist eine Textdatei <kennung>.md mit Dateikopf. Die Oberfläche hält die Einträge nicht im laufenden Speicherstand,
sondern liest sie erst, wenn die Person den Bereich „Wissen“ öffnet, und schreibt jeden Eintrag einzeln. So bleibt der Start
schnell, auch wenn das Wissen groß wird. Diese Funktionen brauchen kein Fenster, damit sie sich für sich prüfen lassen.
Vorbild für windows/app/Wissen.cs und app/Wissen.swift: gleiche Namen-Regel, gleiche Grenzen, gleiche Antworten.

Nichts hiervon sendet etwas. Eine Datei, die die Person aufnimmt, wird nur gelesen und als Bytes an die Oberfläche gegeben;
den Text gewinnt die Oberfläche selbst (web/quellen/lesen.js). Fehler kommen als Kennung zurück, den Wortlaut zeigt die Oberfläche.

EN: knowledge base, step A: files in the folder "wissen" of the data folder. Nothing is sent anywhere."""
import base64
import os
import re

ORDNER = "wissen"
NAME = re.compile(r"\A[a-z0-9][a-z0-9-]{0,62}\.md\Z")
MAX_EINTRAG = 6 * 1024 * 1024       # one entry, in bytes
MAX_ANZAHL = 5000                   # entries read; more than that is named to the person, never dropped silently
MAX_GESAMT = 200 * 1024 * 1024      # all entries together
MAX_DATEI = 25 * 1024 * 1024        # a file the person adds
MAX_TEXT = 4000000                  # characters of text the system's own PDF reader may hand over
ARTEN = ["pdf", "docx", "xlsx", "pptx", "odt", "ods", "odp", "txt", "md", "markdown", "csv", "tsv", "json", "xml", "html", "htm", "log", "yaml", "yml", "ini", "rst", "tex"]


def name_ok(name):
    return isinstance(name, str) and bool(NAME.match(name))


def ordner(data_dir):
    return os.path.join(data_dir, ORDNER)


def lesen(data_dir):
    """All entries. Files that are too large, links and other names are counted under „uebersprungen“."""
    d, out, gesamt, uebersprungen, zuviel = ordner(data_dir), [], 0, 0, False
    try:
        names = sorted(os.listdir(d))
    except OSError:
        names = []
    for n in names:
        if n.startswith(".") or n.endswith(".tmp-rosetta"):
            continue
        p = os.path.join(d, n)
        if not name_ok(n) or os.path.islink(p) or not os.path.isfile(p):
            uebersprungen += 1
            continue
        try:
            size = os.path.getsize(p)
            if size > MAX_EINTRAG:
                uebersprungen += 1
                continue
            if len(out) >= MAX_ANZAHL or gesamt + size > MAX_GESAMT:
                zuviel = True
                break
            with open(p, "rb") as fh:
                out.append({"name": n, "content": fh.read().decode("utf-8", "replace")})
            gesamt += size
        except OSError:
            uebersprungen += 1
    return {"ok": True, "eintraege": out, "zuviel": zuviel, "uebersprungen": uebersprungen}


def speichern(data_dir, name, content):
    if not name_ok(name) or not isinstance(content, str):
        return {"ok": False, "fehler": "name"}
    # half a surrogate pair (possible in what a page sends) becomes U+FFFD, as .NET and Swift write it
    data = content.encode("utf-16-le", "surrogatepass").decode("utf-16-le", "replace").encode("utf-8")
    if len(data) > MAX_EINTRAG:
        return {"ok": False, "fehler": "zu-gross"}
    d = ordner(data_dir)
    p = os.path.join(d, name)
    try:
        os.makedirs(d, exist_ok=True)
        if os.path.islink(p) or os.path.isdir(p):
            return {"ok": False, "fehler": "name"}
        if not os.path.exists(p) and sum(1 for n in os.listdir(d) if name_ok(n)) >= MAX_ANZAHL:
            return {"ok": False, "fehler": "voll"}
        tmp = p + ".tmp-rosetta"
        try:
            with open(tmp, "wb") as fh:
                fh.write(data)
            os.replace(tmp, p)
        except OSError:
            try:
                os.remove(tmp)   # never leave half a file behind
            except OSError:
                pass
            raise
    except OSError:
        return {"ok": False, "fehler": "schreiben"}
    return {"ok": True, "name": name}


def loeschen(data_dir, name):
    if not name_ok(name):
        return {"ok": False, "fehler": "name"}
    p = os.path.join(ordner(data_dir), name)
    if os.path.islink(p) or os.path.isdir(p):
        return {"ok": False, "fehler": "name"}   # a link or a folder in the folder is never read, written or removed
    try:
        os.remove(p)
    except FileNotFoundError:
        pass
    except OSError:
        return {"ok": False, "fehler": "schreiben"}
    return {"ok": True, "name": name}


def datei(path):
    """The bytes of a file the person picked in the dialog of the system, for the reader of the page."""
    try:
        ext = os.path.basename(path).rsplit(".", 1)[-1].lower() if "." in os.path.basename(path) else ""
        if ext not in ARTEN:
            return {"ok": False, "fehler": "unbekannt", "name": os.path.basename(path)[:120]}
        if os.path.getsize(path) > MAX_DATEI:
            return {"ok": False, "fehler": "zu-gross", "name": os.path.basename(path)[:120]}
        with open(path, "rb") as fh:
            data = fh.read()
    except OSError:
        return {"ok": False, "fehler": "lesen", "name": os.path.basename(str(path))[:120]}
    return {"ok": True, "name": os.path.basename(path)[:120], "groesse": len(data), "base64": base64.b64encode(data).decode("ascii")}
