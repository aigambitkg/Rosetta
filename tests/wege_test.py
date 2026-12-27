"""Abläufe mit Entscheidungen (Harness Schritt 3 C) am echten Linux-Programm, bedient wie von einer Person: Karte anklicken,
Felder ausfüllen, Antwort wählen. Geprüft wird an den Dateien, die das Programm schreibt: Laufspur (jeder Schritt genau
einmal, nur Nummern), Freigabe-Protokoll, Aufgaben. Dazu: kein Lauf ohne Spur, Neuladen mitten im Lauf, Schalter aus.
KI ist dabei ausgeschaltet; die Spur eines Ablaufs braucht sie nicht.

Aufruf:  xvfb-run -a /usr/bin/python3 tests/wege_test.py   (Voraussetzungen wie tests/tab_grenze_test.py, sonst übersprungen)"""
import hashlib, json, os, re, shutil, sys, tempfile

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
try:
    import gi
    gi.require_version("Gtk", "3.0")
    gi.require_version("WebKit2", "4.1")
    from gi.repository import GLib, Gtk  # noqa: E402,F401
    if not os.environ.get("DISPLAY"):
        raise ImportError("kein Bildschirm (xvfb-run -a …)")
except (ImportError, ValueError) as e:
    print("wege_test: übersprungen (" + str(e)[:80] + ").")
    sys.exit(0)

GEHEIM = "Geheim4711"
tmp = tempfile.mkdtemp(prefix="rosetta-wege-")
os.environ.update(XDG_CONFIG_HOME=os.path.join(tmp, "config"), XDG_DATA_HOME=os.path.join(tmp, "share"), XDG_CACHE_HOME=os.path.join(tmp, "cache"),
                  HOME=tmp, WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS="1", NO_AT_BRIDGE="1")
prog, data = os.path.join(tmp, "programm"), os.path.join(tmp, "daten")
os.makedirs(prog)
for f in os.listdir(os.path.join(ROOT, "linux")):
    if f.endswith(".py"):
        shutil.copy(os.path.join(ROOT, "linux", f), prog)
shutil.copy(os.path.join(ROOT, "web", "rosetta.html"), prog)
for sub in ("einstellungen", "ablaeufe"):
    os.makedirs(os.path.join(data, sub))


def put(rel, obj):
    with open(os.path.join(data, rel), "w", encoding="utf-8") as fh:
        fh.write(json.dumps(obj, ensure_ascii=False))


FLOW = {"id": "w1", "titel": "Angebot", "status": "aktiv", "felder": [{"name": "Betrag", "pflicht": True}, {"name": "Kunde", "pflicht": True}], "schritte": [
    {"art": "entscheidung", "text": "{{Betrag}} für {{Kunde}} annehmen?", "antworten": ["Annehmen", "Ablehnen"], "ergebnis": "Freigabe"},
    {"art": "aufgabe", "text": "Zweite Prüfung {{Kunde}}", "wenn": [{"feld": "Betrag", "art": "mindestens", "wert": "5000"}]},
    {"art": "kopieren", "text": "Zusage {{Kunde}}", "wenn": [{"feld": "Freigabe", "art": "ist", "wert": "Annehmen"}], "bei_fehler": {"wiederholen": 1, "dann": "weg", "name": "Panne"}},
    {"art": "aufgabe", "text": "Absage {{Kunde}}", "wenn": [{"feld": "Freigabe", "art": "ist", "wert": "Ablehnen"}]},
    {"art": "aufgabe", "text": "Von Hand {{Kunde}}", "wenn": [{"feld": "Panne", "art": "ist", "wert": "ja"}]}]}
put("einstellungen/cockpit.json", {"sprache": "de", "eingespielt": []})
put("einstellungen/start.json", {"fertig": True})
put("einstellungen/ki-modelle.json", {"an": False})
put("ablaeufe/w1.json", {"format": 2, "hinweis": "x", "ablauf": FLOW})
put("ablaeufe/neuer.json", {"format": 3, "ablauf": dict(FLOW, id="w3", titel="Aus der Zukunft")})
os.makedirs(os.environ["XDG_CONFIG_HOME"] + "/rosetta")
with open(os.environ["XDG_CONFIG_HOME"] + "/rosetta/einstellungen.json", "w") as fh:
    json.dump({"datenordner": data}, fh)

sys.path.insert(0, prog)
import rosetta_app as ra  # noqa: E402

bad, done = [], []


def check(cond, what):
    done.append(what)
    if not cond:
        bad.append(what)
        print("  FEHLER " + what)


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


def body():
    return str(page("document.getElementById('runBody').innerText"))


def click(sel, what=None):
    ok = wait(lambda: page("(()=>{const e=document.querySelector(" + json.dumps(sel) + ");return !!e&&!e.disabled})()") is True, 5000)
    check(ok, "anklickbar: " + (what or sel))
    app.js("document.querySelector(" + json.dumps(sel) + ").click();")
    spin(150)


def loaded():
    check(wait(lambda: not app.web.is_loading() and page("!!window.__chatTest") is True), "Oberfläche geladen")
    spin(1200)


def start(betrag):
    app.js("document.querySelector('[data-area=\"flow\"]').click();")
    spin(200)
    click('[data-flow-run="w1"]', "Ablauf starten")
    app.js("[...document.querySelectorAll('#runBody [data-rv]')].forEach((e,i)=>{e.value=[" + json.dumps(betrag) + "," + json.dumps(GEHEIM) + "][i];e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));});")
    spin(100)
    click("#runGo", "Los")


def trace():
    """Reads the files on its own, without the code under test, and checks checksum and chain."""
    rows, prev, d = [], None, os.path.join(data, "laufspur")
    for n in sorted(os.listdir(d)) if os.path.isdir(d) else []:
        with open(os.path.join(d, n), encoding="utf-8") as fh:
            for line in filter(None, fh.read().split("\n")):
                m = re.match(r'^(\{.*),"summe":"([0-9a-f]{64})"\}$', line)
                e = json.loads(line)
                if not m or hashlib.sha256((m.group(1) + "}").encode()).hexdigest() != m.group(2) or (prev is not None and e["vorher"] != prev):
                    raise AssertionError("Kette gebrochen: " + line[:120])
                prev = m.group(2)
                rows.append(e)
    return rows


def ways(lauf):
    return [(e["daten"].get("ablaufschritt"), e["daten"]["ergebnis"]) for e in trace() if e["lauf"] == lauf and e["art"] == "weg" and e["phase"] != "start"]


def last():
    return trace()[-1]["lauf"]


def files(sub):
    d = os.path.join(data, sub)
    return "".join(open(os.path.join(d, n), encoding="utf-8").read() for n in sorted(os.listdir(d)) if os.path.isfile(os.path.join(d, n))) if os.path.isdir(d) else ""


def ended():
    return wait(lambda: trace() and trace()[-1]["art"] == "lauf" and trace()[-1]["phase"] == "ende")


try:
    loaded()
    check(page("[...document.querySelectorAll('[data-flow-run]')].length") is not None, "Karten da")
    app.js("document.querySelector('[data-area=\"flow\"]').click();")
    spin(200)
    check("Aus der Zukunft" not in str(page("document.body.innerText")), "unbekanntes Format wird nicht angezeigt")

    # ----- Ablehnen: der eine Weg -----
    start("4.999,99")
    check(wait(lambda: "annehmen?" in body()), "Frage steht da")
    check(page("document.getElementById('runNext').disabled") is True, "ohne Antwort kein Weiter")
    click('#runBody [data-wahl="0:1"]')
    click("#runNext")
    check(ended(), "Lauf endet")
    a = last()
    check(ways(a) == [(1, "ok"), (2, "entfallen"), (3, "entfallen"), (4, "ok"), (5, "entfallen")], "Weg Ablehnen: " + str(ways(a)))
    spin(1200)
    check("Absage " + GEHEIM in files("aufgaben") and "Zweite Prüfung" not in files("aufgaben"), "nur die Absage wirkt")
    log = [json.loads(z) for z in files("freigaben").split("\n") if z.strip()]
    check([(e["daten"]["schritt"], e["daten"]["antwort"], e["daten"]["lauf"]) for e in log if e["art"] == "entscheidung"] == [(1, 2, a)], "Entscheidung im Freigabe-Protokoll")
    check([e["daten"]["summe"] for e in log if e["art"] == "ablauf-weg"] == [trace()[-1]["summe"]], "letzter Wert im Freigabe-Protokoll")
    app.js("document.querySelector('#runDlg [data-close]').click();")
    spin(200)

    # ----- Annehmen, Schritt klappt zweimal nicht: der andere Weg -----
    start("5000")
    click('#runBody [data-wahl="0:0"]')
    click("#runNext")
    click("#runFail")
    check(wait(lambda: "Versuch 1 von 2" in body()), "erster Fehlversuch sichtbar")
    click("#runFail")
    check(ended(), "Lauf endet auf dem anderen Weg")
    b = last()
    check(b != a and ways(b) == [(1, "ok"), (2, "ok"), (3, "fehler"), (3, "fehler"), (3, "anderer-weg"), (4, "entfallen"), (5, "ok")], "Weg mit Fehler: " + str(ways(b)))
    app.js("document.querySelector('#runDlg [data-close]').click();")
    raw = json.dumps(trace(), ensure_ascii=False)
    check(GEHEIM not in raw and "5000" not in raw and "Annehmen" not in raw and "Freigabe" not in raw, "keine Inhalte in der Spur")

    # ----- Spur mitten im Lauf nicht schreibbar: nichts wirkt, danach ohne Lücke weiter -----
    start("9000")
    click('#runBody [data-wahl="0:1"]')
    spur, weg = os.path.join(data, "laufspur"), os.path.join(tmp, "weg")
    shutil.move(spur, weg)
    open(spur, "w").close()   # a file where the folder should be: nothing can be written
    vorher = files("aufgaben").count("Zweite Prüfung")
    click("#runNext")
    check(wait(lambda: "Der Lauf hält an" in body()), "Lauf hält an")
    spin(1200)
    check(files("aufgaben").count("Zweite Prüfung") == vorher, "ohne Spur keine Wirkung")
    os.remove(spur)
    shutil.move(weg, spur)
    click("#wegNochmal")
    check(ended() and ways(last()) == [(1, "ok"), (2, "ok"), (3, "entfallen"), (4, "ok"), (5, "entfallen")], "weiter ohne Lücke: " + str(ways(last())))
    app.js("document.querySelector('#runDlg [data-close]').click();")
    spin(200)

    # ----- ohne Spur kein Start -----
    shutil.move(spur, weg)
    open(spur, "w").close()
    start("1")
    spin(500)
    check(page("!!document.getElementById('runGo')") is True and "annehmen?" not in body(), "ohne Spur kein Start")
    os.remove(spur)
    shutil.move(weg, spur)
    app.js("document.querySelector('#runDlg [data-close]').click();")
    spin(200)

    # ----- Neuladen mitten im Lauf: der Lauf bleibt ohne Ende sichtbar, die Kette läuft weiter -----
    start("1")
    offen = last()
    app.load_page()
    loaded()
    check([e["phase"] for e in trace() if e["lauf"] == offen] == ["start", "start"], "abgebrochener Lauf bleibt sichtbar offen")

    # ----- Schalter aus -----
    n = len(trace())
    app.js("(()=>{const c=document.getElementById('pathsOn');c.checked=false;c.dispatchEvent(new Event('change',{bubbles:true}));})();")
    spin(1500)
    check(json.loads(files_cfg := open(os.path.join(data, "einstellungen", "cockpit.json"), encoding="utf-8").read()).get("entscheidungen") == "aus", "Schalter steht in cockpit.json: " + files_cfg[:80])
    app.js("document.querySelector('[data-area=\"flow\"]').click();")
    spin(200)
    click('[data-flow-run="w1"]')
    spin(400)
    check(page("document.getElementById('runDlg').open") is False and len(trace()) == n, "Schalter aus: der Ablauf startet nicht")
    flows = {n: json.load(open(os.path.join(data, "ablaeufe", n), encoding="utf-8")) for n in os.listdir(os.path.join(data, "ablaeufe"))}
    w1 = next((f for f in flows.values() if f.get("ablauf", {}).get("id") == "w1"), {"format": sorted(flows)})   # Rosetta names files by title
    check(w1["format"] == 2 and "titel" not in w1 and len(w1["ablauf"]["schritte"]) == 5, "Datei bleibt im Umschlag")
    check(flows.get("neuer.json", {}).get("format") == 3, "Datei mit unbekanntem Format bleibt liegen")
except Exception as e:  # noqa: BLE001
    import traceback
    traceback.print_exc()
    bad.append("Abbruch: " + repr(e)[:200])
finally:
    shutil.rmtree(tmp, ignore_errors=True)

if bad:
    print("FEHLER wege_test: %d von %d\n  " % (len(bad), len(done)) + "\n  ".join(bad))
    os._exit(1)
print("wege_test: ok (%d Prüfungen am echten Linux-Programm: Weg, Spur und Wirkung stimmen überein, ohne Spur keine Wirkung)" % len(done))
os._exit(0)
