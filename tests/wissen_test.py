"""Wissen (Harness Phase 4, Schritt A) auf der Programmseite: erst die Regeln des Ordners „wissen“ (linux/rosetta_wissen.py,
Vorbild für windows/app/Wissen.cs und app/Wissen.swift), dann der ganze Weg am echten Linux-Programm, bedient wie von einer
Person: Bereich öffnen, Eintrag anlegen, suchen, PDF aufnehmen, löschen. Geprüft wird an den Dateien im Datenordner.
Die KI ist dabei ausgeschaltet; nichts davon braucht sie.

Aufruf:  xvfb-run -a /usr/bin/python3 tests/wissen_test.py   (ohne GTK oder Bildschirm nur der erste Teil)"""
import base64, hashlib, json, os, shutil, sys, tempfile

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.join(ROOT, "linux"))
import rosetta_wissen as rw  # noqa: E402

tmp = tempfile.mkdtemp(prefix="rosetta-wissen-")
bad, done = [], []


def check(cond, what):
    done.append(what)
    if not cond:
        bad.append(what)
        print("  FEHLER " + what)


# ---------- part 1: the rules of the folder, without a window ----------
d1 = os.path.join(tmp, "eins")
os.makedirs(d1)
check(rw.lesen(d1) == {"ok": True, "eintraege": [], "zuviel": False, "uebersprungen": 0}, "ohne Ordner: leer, kein Fehler, nichts angelegt")
check(not os.path.exists(os.path.join(d1, "wissen")), "Lesen legt den Ordner nicht an")
for name in ("../x.md", "a/b.md", "a\\b.md", "A.md", ".a.md", "a.md\n", "a.txt", "a.md.md ", "", "-a.md", "a" * 64 + ".md", "ä.md", "a b.md", None, 7, "a\x00.md", "con/../a.md"):
    check(rw.speichern(d1, name, "x") == {"ok": False, "fehler": "name"}, "Name abgewiesen: " + repr(name))
    check(rw.loeschen(d1, name) == {"ok": False, "fehler": "name"}, "Löschen abgewiesen: " + repr(name))
check(not os.path.exists(os.path.join(d1, "wissen")) and os.listdir(tmp) == ["eins"] and os.listdir(d1) == [], "abgewiesene Namen schreiben nirgends")
check(rw.speichern(d1, "w-a.md", "Grüße €") == {"ok": True, "name": "w-a.md"}, "speichern")
check(rw.speichern(d1, "a" * 63 + ".md", "lang") == {"ok": True, "name": "a" * 63 + ".md"}, "längster erlaubter Name")
check(open(os.path.join(d1, "wissen", "w-a.md"), "rb").read() == "Grüße €".encode("utf-8"), "Inhalt als UTF-8, Byte für Byte")
check(rw.speichern(d1, "w-halb.md", "a\ud83db")["ok"] and open(os.path.join(d1, "wissen", "w-halb.md"), "rb").read() == "a\ufffdb".encode("utf-8") and rw.loeschen(d1, "w-halb.md")["ok"], "ein halbes Zeichenpaar wird ersetzt, nie ein Absturz")
check(rw.speichern(d1, "w-a.md", 5)["fehler"] == "name" and rw.speichern(d1, "w-a.md", "x" * (rw.MAX_EINTRAG + 1))["fehler"] == "zu-gross", "kein Text oder zu groß")
check(open(os.path.join(d1, "wissen", "w-a.md"), "rb").read() == "Grüße €".encode("utf-8"), "abgewiesenes Speichern lässt die Datei, wie sie war")
w = os.path.join(d1, "wissen")
geheim = os.path.join(tmp, "geheim.txt")
open(geheim, "w").write("GEHEIM")
os.symlink(geheim, os.path.join(w, "link.md"))
open(os.path.join(w, "Gross.MD"), "w").write("x")
open(os.path.join(w, "notiz.txt"), "w").write("x")
open(os.path.join(w, ".versteckt.md"), "w").write("x")
os.makedirs(os.path.join(w, "ordner.md"))
open(os.path.join(w, "kaputt.md"), "wb").write(b"\xff\xfe gut")
r = rw.lesen(d1)
check([e["name"] for e in r["eintraege"]] == ["a" * 63 + ".md", "kaputt.md", "w-a.md"] and r["uebersprungen"] == 4 and not r["zuviel"], "Verweise, Ordner und fremde Namen werden übersprungen und gezählt: " + repr([e["name"] for e in r["eintraege"]]) + str(r["uebersprungen"]))
check("GEHEIM" not in json.dumps(r) and r["eintraege"][1]["content"].endswith(" gut"), "ein Verweis nach außen wird nie gelesen; kaputte Zeichen stürzen nicht ab")
check(rw.speichern(d1, "link.md", "neu")["fehler"] == "name" and open(geheim).read() == "GEHEIM", "über einen Verweis wird nie geschrieben")
check(rw.loeschen(d1, "link.md") == {"ok": False, "fehler": "name"} and os.path.islink(os.path.join(w, "link.md")), "ein Verweis wird auch nicht gelöscht")
check(rw.loeschen(d1, "w-a.md")["ok"] and rw.loeschen(d1, "w-a.md")["ok"] and not os.path.exists(os.path.join(w, "w-a.md")), "löschen, auch zweimal")
alt = rw.MAX_ANZAHL
rw.MAX_ANZAHL = 2
check(rw.speichern(d1, "w-neu.md", "x")["fehler"] == "voll" and rw.speichern(d1, "kaputt.md", "wieder gut")["ok"], "voller Ordner: nichts Neues, Ändern geht weiter")
rw.MAX_ANZAHL = 1
check(rw.lesen(d1)["zuviel"] is True and len(rw.lesen(d1)["eintraege"]) == 1, "zu viele Einträge werden gemeldet, nicht still verschluckt")
rw.MAX_ANZAHL = alt
PDF = os.path.join(ROOT, "tests", "lesen", "rl.pdf")
r = rw.datei(PDF)
check(r["ok"] and r["name"] == "rl.pdf" and base64.b64decode(r["base64"]) == open(PDF, "rb").read() and r["groesse"] == os.path.getsize(PDF), "aufgenommene Datei kommt Byte für Byte an")
prog = os.path.join(tmp, "x.exe")
open(prog, "w").write("x")
check(rw.datei(prog)["fehler"] == "unbekannt" and rw.datei(os.path.join(tmp, "fehlt.pdf"))["fehler"] == "lesen" and rw.datei(os.path.join(tmp, "ohne"))["fehler"] == "unbekannt", "fremde Dateiart und fehlende Datei")
alt = rw.MAX_DATEI
rw.MAX_DATEI = 10
check(rw.datei(PDF)["fehler"] == "zu-gross", "zu große Datei")
rw.MAX_DATEI = alt
print("ok    Wissen: %d Prüfungen der Ordner-Regeln" % len(done))
if bad:
    shutil.rmtree(tmp, ignore_errors=True)
    raise SystemExit("FEHLER wissen_test: " + "; ".join(bad))

# ---------- part 2: the real program ----------
try:
    import gi
    gi.require_version("Gtk", "3.0")
    gi.require_version("WebKit2", "4.1")
    from gi.repository import GLib, Gtk  # noqa: E402,F401
    if not os.environ.get("DISPLAY"):
        raise ImportError("kein Bildschirm (xvfb-run -a …)")
except (ImportError, ValueError) as e:
    print("wissen_test: Teil am echten Programm übersprungen (" + str(e)[:80] + ").")
    shutil.rmtree(tmp, ignore_errors=True)
    sys.exit(0)

os.environ.update(XDG_CONFIG_HOME=os.path.join(tmp, "config"), XDG_DATA_HOME=os.path.join(tmp, "share"), XDG_CACHE_HOME=os.path.join(tmp, "cache"),
                  HOME=tmp, WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS="1", NO_AT_BRIDGE="1")
prog, data = os.path.join(tmp, "programm"), os.path.join(tmp, "daten")
os.makedirs(prog)
for f in os.listdir(os.path.join(ROOT, "linux")):
    if f.endswith(".py"):
        shutil.copy(os.path.join(ROOT, "linux", f), prog)
shutil.copy(os.path.join(ROOT, "web", "rosetta.html"), prog)
for sub in ("einstellungen", "wissen", "vorlagen"):
    os.makedirs(os.path.join(data, sub))


def put(rel, text):
    with open(os.path.join(data, rel), "w", encoding="utf-8") as fh:
        fh.write(text if isinstance(text, str) else json.dumps(text, ensure_ascii=False))


put("einstellungen/cockpit.json", {"sprache": "de", "eingespielt": []})
put("einstellungen/start.json", {"fertig": True})
put("einstellungen/ki-modelle.json", {"an": False})
put("einstellungen/meine-angaben.json", [{"key": "Mein Name", "value": "Anna Test"}])
put("wissen/w-urlaub.md", "---\nrosetta_wissen: 1\ntitel: Urlaubsregelung\nstatus: gueltig\nverantwortlich: Kim Weber\n---\n\n# Resturlaub\nResturlaub verfällt am 31. März.\n")
put("wissen/von-hand.md", "# Von Hand\nOhne Dateikopf in den Ordner gelegt.\n")
os.symlink(geheim, os.path.join(data, "wissen", "link.md"))
os.makedirs(os.environ["XDG_CONFIG_HOME"] + "/rosetta")
with open(os.environ["XDG_CONFIG_HOME"] + "/rosetta/einstellungen.json", "w") as fh:
    json.dump({"datenordner": data}, fh)

sys.path.insert(0, prog)
for mod in [k for k in sys.modules if k.startswith("rosetta_")]:
    del sys.modules[mod]
import rosetta_app as ra  # noqa: E402

app = ra.RosettaApp()


def spin(ms):
    loop = GLib.MainLoop()
    GLib.timeout_add(ms, loop.quit)
    loop.run()


def wait(cond, ms=15000):
    for _ in range(ms // 50):
        if cond():
            return True
        spin(50)
    return False


def page(js):
    out = []

    def fin(view, res):
        try:
            out.append(view.evaluate_javascript_finish(res).to_string())
        except GLib.Error as e:
            out.append(json.dumps("FEHLER " + str(e.message)))
    app.web.evaluate_javascript("JSON.stringify(" + js + ")", -1, None, None, None, fin)
    wait(lambda: out)
    return json.loads(out[0]) if out and out[0] not in ("undefined", "") else None


def click(sel):
    ok = wait(lambda: page("(()=>{const e=document.querySelector(" + json.dumps(sel) + ");return !!e&&!e.disabled})()") is True, 5000)
    check(ok, "anklickbar: " + sel)
    app.js("document.querySelector(" + json.dumps(sel) + ").click();")
    spin(200)


def setv(sel, val):
    app.js("(()=>{const e=document.querySelector(" + json.dumps(sel) + ");e.value=" + json.dumps(val) + ";e.dispatchEvent(new Event('input',{bubbles:true}));})();")
    spin(80)


def wfiles():
    return sorted(os.listdir(os.path.join(data, "wissen")))


def cards():
    return page("[...document.querySelectorAll('#wisArea .wis-card')].map(c=>c.querySelector('.wis-title').textContent)")


try:
    check(wait(lambda: not app.web.is_loading() and page("!!window.__chatTest") is True), "Oberfläche geladen")
    spin(1200)
    check(page("!document.querySelector('#wisMenu').hidden") is True, "Menüpunkt Wissen ist da")
    click('#moreMenu [data-area="wis"]')
    check(wait(lambda: cards() == ["Urlaubsregelung", "Von Hand"]), "Einträge aus dem Ordner erscheinen, der Verweis nicht: " + repr(cards()))
    check("GEHEIM" not in str(page("document.querySelector('#wisArea').innerText")) and "1 Datei" in str(page("document.querySelector('#wisArea').innerText")), "übersprungene Datei wird genannt, ihr Inhalt nie gezeigt")
    before = wfiles()
    # a new entry, typed by the person
    click("#newTplBtn")
    setv("#wisTitel", "Reisekosten")
    setv("#wisText", "Fahrten mit dem Pkw: 0,30 € je Kilometer.")
    click("#wisDlgSave")
    check(wait(lambda: len(wfiles()) == len(before) + 1), "ein Eintrag ergibt genau eine neue Datei")
    neu = [f for f in wfiles() if f not in before][0]
    text = open(os.path.join(data, "wissen", neu), encoding="utf-8").read()
    check(rw.name_ok(neu) and text.startswith("---\nrosetta_wissen: 1\ntitel: Reisekosten\nstatus: entwurf\nverantwortlich: Anna Test\n") and text.endswith("\n---\n\nFahrten mit dem Pkw: 0,30 € je Kilometer.\n") and "\nki_lesen: nein\n" in text, "Dateikopf und Text in der Datei: " + text[:120])
    # the general save of the program never touches the folder
    app.js("commit();")
    spin(1500)
    check(wfiles() == sorted(before + [neu]) and os.path.islink(os.path.join(data, "wissen", "link.md")), "das allgemeine Speichern räumt im Ordner wissen nichts weg")
    # search, by the fixed rules
    setv("#tplSearch", "urlaub")
    check(wait(lambda: cards() == ["Urlaubsregelung"]) and page("[...document.querySelectorAll('#wisArea mark')].map(m=>m.textContent)") == ["Resturlaub"], "Suche findet Resturlaub als Wortteil und markiert die Stelle: " + repr(page("[...document.querySelectorAll('#wisArea mark')].map(m=>m.textContent)")))
    setv("#tplSearch", "kilometer")
    check(wait(lambda: cards() == ["Reisekosten"]), "der neue Eintrag ist sofort auffindbar")
    setv("#tplSearch", "")
    # the page cannot write outside the folder
    cfg = open(os.path.join(data, "einstellungen", "cockpit.json")).read()
    app.js("window.__alt=window.__appWissen;window.__appWissen=(id,r)=>{if(String(id).startsWith('t-'))window.__t=r;else window.__alt(id,r);};")

    def post(op, extra):
        app.js("window.__t=null;window.webkit.messageHandlers.cockpitApp.postMessage(" + json.dumps(dict({"type": "wissen", "id": "t-1", "op": op}, **extra)) + ");")
        wait(lambda: page("window.__t") is not None, 3000)
        return page("window.__t")

    for name in ("../einstellungen/cockpit.json", "../../x.md", "/tmp/x.md", "link.md", "A.md"):
        check(post("speichern", {"name": name, "content": "ANGRIFF"}) == {"ok": False, "fehler": "name"}, "Seite kann nicht schreiben nach " + name)
        check(post("loeschen", {"name": name}) == {"ok": False, "fehler": "name"}, "Seite kann nicht löschen: " + name)
    check(open(os.path.join(data, "einstellungen", "cockpit.json")).read() == cfg and open(geheim).read() == "GEHEIM" and not os.path.exists("/tmp/x.md"), "nichts außerhalb verändert")
    check(post("anderes", {}) == {"ok": False, "fehler": "unbekannt"}, "unbekannter Auftrag wird abgewiesen")
    check(post("speichern", {"name": "w-gross.md", "content": "x" * (rw.MAX_EINTRAG + 1)}) == {"ok": False, "fehler": "zu-gross"} and "w-gross.md" not in wfiles(), "zu großer Eintrag wird abgewiesen")
    # a PDF: the program hands over the bytes, the page reads them; the program's own reader only adds its text
    app.wissen_waehlen = lambda: PDF
    click("#wisArea [data-wis-datei]")
    check(wait(lambda: page("document.querySelector('#wisDlg').open") is True) and str(page("document.querySelector('#wisText').value")).startswith("## Seite 1\n\nReisekostenrichtlinie"), "PDF gelesen und als Entwurf gezeigt")
    check(len(wfiles()) == len(before) + 1, "vor der Bestätigung ist nichts gespeichert")
    click("#wisDlgSave")
    check(wait(lambda: len(wfiles()) == len(before) + 2), "nach der Bestätigung eine Datei mehr")
    pdf = [f for f in wfiles() if f not in before and f != neu][0]
    text = open(os.path.join(data, "wissen", pdf), encoding="utf-8").read()
    sha = hashlib.sha256(open(PDF, "rb").read()).hexdigest()
    check("\nherkunft: datei\ndatei: rl.pdf\ndatei_sha256: " + sha + "\ngelesen_mit: eingebaut\n" in text and "Übernachtungen bis 120 € pro Nacht" in text, "Herkunft, Prüfwert und Text stehen in der Datei")
    check(not any(f.endswith(".pdf") for r_, d_, fs in os.walk(data) for f in fs), "die PDF selbst wird nicht in den Datenordner kopiert")
    app.wissen_waehlen = lambda: ""
    click("#wisArea [data-wis-datei]")
    spin(300)
    check(page("document.querySelector('#wisDlg').open") is False, "Abbrechen im Dateifenster tut nichts")
    # delete: the file goes, a copy lands in the archive, the log names it without the wording
    click('#wisArea [data-wis-open="' + neu[:-3] + '"]')
    click("#wisDlgDel")
    click("#confirmYes")
    check(wait(lambda: neu not in wfiles()), "gelöschte Datei ist weg")
    check(wait(lambda: any("_wissen_Reisekosten" in f for f in os.listdir(os.path.join(data, "archiv"))) if os.path.isdir(os.path.join(data, "archiv")) else False, 5000), "Kopie im Archiv")
    spin(800)
    log = ""
    for r_, d_, fs in os.walk(os.path.join(data, "freigaben")):
        for f in fs:
            log += open(os.path.join(r_, f), encoding="utf-8", errors="replace").read()
    check("wissen-aufgenommen" in log and "wissen-geloescht" in log and "0,30" not in log and "Übernachtungen" not in log, "Freigabe-Protokoll nennt Aufnahme und Löschen, nie den Wortlaut")
    errs = page("window.__fehler||[]")
    check(not errs, "keine Fehler in der Seite: " + repr(errs))
except Exception as e:  # noqa: BLE001
    import traceback
    traceback.print_exc()
    bad.append("Abbruch: " + repr(e)[:200])
finally:
    shutil.rmtree(tmp, ignore_errors=True)

if bad:
    print("FEHLER wissen_test: %d von %d\n  " % (len(bad), len(done)) + "\n  ".join(bad))
    os._exit(1)
print("wissen_test: ok (%d Prüfungen, davon der ganze Weg am echten Linux-Programm)" % len(done))
os._exit(0)
