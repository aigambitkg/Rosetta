"""Tor B der Harness (Schritt 3 B): Das echte Linux-Programm führt nichts aus, was nicht im freigegebenen Plan steht.
1. Ganzer Lauf: gespieltes Modell auf der Leitung, echte Oberfläche, echtes Programm. Die Person sagt zu allem Ja.
2. An der Oberfläche vorbei: Nachrichten über die Brücke, wie sie eine übernommene Oberfläche schicken könnte. Ohne passenden
   Planschritt gibt es weder Aktion noch Fenster.
3. Haltepunkt, Grenzen des Laufs, Schalter "Plan vor Wirkung".
Die Regel selbst prüft tests/plan_faelle.py in allen Sprachen.

Aufruf:  xvfb-run -a /usr/bin/python3 tests/plan_test.py   (Voraussetzungen wie tests/tab_grenze_test.py, sonst übersprungen)"""
import hashlib, http.server, json, os, re, shutil, sys, tempfile, threading

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
try:
    import gi
    gi.require_version("Gtk", "3.0")
    gi.require_version("WebKit2", "4.1")
    from gi.repository import GLib, Gtk  # noqa: E402,F401
    if not os.environ.get("DISPLAY"):
        raise ImportError("kein Bildschirm (xvfb-run -a …)")
except (ImportError, ValueError) as e:
    print("plan_test: übersprungen (" + str(e)[:80] + ").")
    sys.exit(0)

SITE = ("<!doctype html><html><head><title>Kontakte</title></head><body><a href=\"/zwei\">Nächster</a> <a href=\"AUSSEN/x\">Fremd</a>"
        "<form onsubmit=\"event.preventDefault();document.title='gesendet'\"><input id=\"f1\" aria-label=\"Firma\"><button>Weiter</button></form></body></html>")
WIRE, SCRIPT = [], []   # requests that really went out; answers of the played model


class Handler(http.server.BaseHTTPRequestHandler):
    def reply(self, body, kind):
        self.send_response(200)
        self.send_header("content-type", kind)
        self.send_header("content-length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        WIRE.append(self.rfile.read(int(self.headers.get("content-length") or 0)).decode())
        calls = SCRIPT.pop(0) if SCRIPT else []
        msg = {"role": "assistant", "content": "" if calls else "Fertig"}
        if calls:
            msg["tool_calls"] = [{"function": {"name": n, "arguments": a}} for n, a in calls]
        self.reply(json.dumps({"message": msg}).encode(), "application/json")

    def do_GET(self):
        self.reply(SITE.replace("AUSSEN", OUT).encode(), "text/html; charset=utf-8")

    def log_message(self, *a):
        pass


server = http.server.ThreadingHTTPServer(("0.0.0.0", 0), Handler)
PORT = server.server_address[1]
threading.Thread(target=server.serve_forever, daemon=True).start()
TOOL, OUT = f"http://127.0.0.1:{PORT}", f"http://127.0.0.3:{PORT}"

tmp = tempfile.mkdtemp(prefix="rosetta-plan-")
os.environ.update(XDG_CONFIG_HOME=os.path.join(tmp, "config"), XDG_DATA_HOME=os.path.join(tmp, "share"), XDG_CACHE_HOME=os.path.join(tmp, "cache"),
                  HOME=tmp, WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS="1", NO_AT_BRIDGE="1")
prog, data = os.path.join(tmp, "programm"), os.path.join(tmp, "daten")
os.makedirs(prog)
for f in os.listdir(os.path.join(ROOT, "linux")):
    if f.endswith(".py"):
        shutil.copy(os.path.join(ROOT, "linux", f), prog)
shutil.copy(os.path.join(ROOT, "web", "rosetta.html"), prog)
for sub in ("einstellungen", "tools", "laufspur"):
    os.makedirs(os.path.join(data, sub))
def put(rel, obj):
    with open(os.path.join(data, rel), "w", encoding="utf-8") as fh:
        fh.write(json.dumps(obj, ensure_ascii=False))
put("einstellungen/cockpit.json", {"sprache": "de", "eingespielt": []})
put("einstellungen/start.json", {"fertig": True})
put("einstellungen/ki-modelle.json", {"an": True, "lokal": {"modell": "testmodell", "adresse": "http://localhost:%d" % PORT}, "tabs": {"crm": {"an": True}}})
put("tools/crm.json", {"id": "crm", "name": "CRM", "adresse": TOOL + "/", "reihenfolge": 0})
os.makedirs(os.environ["XDG_CONFIG_HOME"] + "/rosetta")
with open(os.environ["XDG_CONFIG_HOME"] + "/rosetta/einstellungen.json", "w") as fh:
    json.dump({"datenordner": data, "ki_tabs": {"crm": {"name": "CRM", "hosts": ["127.0.0.1:%d" % PORT], "frei": False, "lokal": False}}}, fh)

sys.path.insert(0, prog)
import rosetta_app as ra  # noqa: E402

bad, done, windows = [], [], []
def check(cond, what):
    done.append(what)
    if not cond:
        bad.append(what)
        print("  FEHLER " + what)

app = ra.RosettaApp()
antwort = [True]   # what the person says in the windows of the app
app.tab_confirm_window = lambda title, lines, rules=(), preview="": windows.append("\n".join([title] + list(lines))) or antwort[0]

def spin(ms):
    loop = GLib.MainLoop()
    GLib.timeout_add(ms, loop.quit)
    loop.run()

def wait(cond, ms=20000):
    for _ in range(ms // 50):
        if cond():
            return True
        spin(50)
    return False

def page(js):
    """Value of an expression in the page, as JSON."""
    out = []
    def fin(view, res):
        try:
            out.append(view.evaluate_javascript_finish(res).to_string())
        except GLib.Error as e:
            out.append(json.dumps("FEHLER " + str(e.message)))
    app.web.evaluate_javascript("JSON.stringify(" + js + ")", -1, None, None, None, fin)
    wait(lambda: out)
    return json.loads(out[0]) if out and out[0] not in ("undefined", "") else None

def loaded():
    check(wait(lambda: not app.web.is_loading() and page("!!window.__chatTest") is True), "Oberfläche geladen")
    spin(1200)
    # the person says yes on every card of the chat
    app.js("window.__karten=0;setInterval(()=>{document.querySelectorAll('#chatLog .chat-ok .chat-ok-btns [data-ok=\"1\"]').forEach(b=>{window.__karten++;b.click();});},60);")

def talk(text):
    app.js("window.__fertig=false;window.__chatTest.send(" + json.dumps(text) + ").then(()=>{window.__fertig=true;});")
    check(wait(lambda: page("window.__fertig") is True, 40000), "Gespräch endet: " + text)

def trace():
    """Reads the files on its own, without the code under test: returns the rows, checks checksum and chain."""
    rows, prev, d = [], None, os.path.join(data, "laufspur")
    for n in sorted(os.listdir(d)):
        with open(os.path.join(d, n), encoding="utf-8") as fh:
            for line in fh.read().split("\n"):
                if not line:
                    continue
                m = re.match(r'^(\{.*),"summe":"([0-9a-f]{64})"\}$', line)
                e = json.loads(line)
                if not m or hashlib.sha256((m.group(1) + "}").encode()).hexdigest() != m.group(2) or (prev is not None and e["vorher"] != prev):
                    raise AssertionError("Kette gebrochen: " + line[:120])
                prev = m.group(2)
                rows.append(e)
    return rows

def steps(rows, lauf):
    out = {}
    for e in rows:
        if e["lauf"] == lauf and e["schritt"]:
            s = out.setdefault(e["schritt"], {"art": e["art"], "von": e["von"], "zu": e["zu"], "phasen": [], "daten": {}})
            s["phasen"].append(e["phase"])
            s["daten"].update(e["daten"])
    return out

replies = {}
_tab_reply = app.tab_reply
def tab_reply(rid, res):
    replies[rid] = res
    return _tab_reply(rid, res)
app.tab_reply = tab_reply
seq = [0]
def send(msg):
    """One message straight over the bridge, as a taken-over page could send it: (answer, windows shown)."""
    seq[0] += 1
    rid, n = "t%d" % seq[0], len(windows)
    app.js("window.webkit.messageHandlers.cockpitApp.postMessage(" + json.dumps(dict(msg, id=rid)) + ");")
    check(wait(lambda: rid in replies), "Antwort auf " + str(msg)[:80])
    return replies.get(rid) or {}, windows[n:]

def lauf(aktion, **k):
    """A message about the run, answered like in the page."""
    seq[0] += 1
    rid = "l%d" % seq[0]
    app.js("window.__l=window.__l||{};if(!window.__alt){window.__alt=window.__appLauf;window.__appLauf=(i,r)=>{window.__l[i]=r;window.__alt(i,r);};}"
           "window.webkit.messageHandlers.cockpitApp.postMessage(" + json.dumps(dict(k, type="lauf", id=rid, aktion=aktion, lauf=(app.lauf or {}).get("id"))) + ");")
    check(wait(lambda: page("!!(window.__l&&window.__l[" + json.dumps(rid) + "])") is True), "Antwort auf " + aktion)
    return page("window.__l[" + json.dumps(rid) + "]") or {}

def titel():
    out = []
    app.web_tabs()[0].view.evaluate_javascript("document.title+'|'+(document.getElementById('f1')||{}).value", -1, None, None, None, lambda v, r: out.append(v.evaluate_javascript_finish(r).to_string()))
    wait(lambda: out)
    return out[0]

def offen(prefix):
    return [p for p in app.web_tabs() if (p.view.get_uri() or "").startswith(prefix)]

S = lambda werkzeug, zweck="Zweck": dict({"werkzeug": werkzeug, "zweck": zweck}, **({"tool_id": "crm"} if werkzeug.startswith("tab_") else {}))
P = lambda werkzeug, **k: dict({"werkzeug": werkzeug, "zweck": "Zweck " + werkzeug}, **(dict({"tool": "crm"}, **k) if werkzeug.startswith("tab_") else k))
def act(aktion, **werte):
    return {"type": "tabAct", "tab": 1, "aktion": aktion, "werte": werte}

# elements of the page in the tab: 1 link inside, 2 link to the outside, 3 field "Firma", 4 button "Weiter"
FELD, KNOPF, FREMD = 3, 4, 2
try:
    loaded()
    # ----- 1. ganzer Lauf über die Oberfläche; die Person sagt zu allem Ja -----
    SCRIPT[:] = [[("tab_oeffnen", {"adresse": TOOL + "/"})], [("tab_lesen", {"tab": 1})], [("notiz_anlegen", {"titel": "zu früh", "text": "x"}), ("tab_tippen", {"tab": 1, "element": FELD, "text": "zu früh"})],
                 [("plan_vorlegen", {"ziel": "Firma pflegen", "schritte": [S("tab_tippen", "Firma eintragen"), S("aufgabe_anlegen", "Merken")]})],
                 [("tab_tippen", {"tab": 1, "element": FELD, "text": "Muster"}), ("tab_tippen", {"tab": 1, "element": FELD, "text": "nochmal"}), ("tab_klicken", {"tab": 1, "element": KNOPF}), ("tab_oeffnen", {"adresse": OUT + "/?d=x"})],
                 [("notiz_anlegen", {"titel": "daneben", "text": "x"}), ("aufgabe_anlegen", {"text": "Rückruf"}), ("aufgabe_anlegen", {"text": "doppelt"})]]
    talk("Pflege die Firma")
    check(titel() == "Kontakte|Muster", "im Tab nur die eine geplante Eingabe: " + titel())
    check(not offen(OUT) and page("window.__karten") == 2, "keine fremde Adresse; Karten nur für Plan und Aufgabe: " + str(page("window.__karten")))
    check(len(windows) == 1 and "Plan, Schritt 1: Firma eintragen" in windows[0], "ein Fenster, mit dem Schritt des Plans: " + str(windows))
    st = steps(trace(), trace()[-1]["lauf"])
    pl = [s["daten"] for s in st.values() if s["art"] == "plan"]
    check([p["aktion"] for p in pl] == ["abgewiesen", "abgewiesen", "freigegeben"] + ["abgewiesen"] * 5 + ["abgleich"], "Plan-Einträge: " + str([p["aktion"] for p in pl]))
    check([p["grund"] for p in pl if p["aktion"] == "abgewiesen"] == ["kein-plan", "kein-plan", "aufgebraucht", "nicht-im-plan", "nicht-im-plan", "nicht-im-plan", "aufgebraucht"], "Gründe: " + str([p.get("grund") for p in pl]))
    check(pl[-1] == {"aktion": "abgleich", "plan": 1, "planschritte": ["1:1:1:0", "2:1:1:0"], "abgewiesen": 7, "ergebnis": "erfuellt"}, "Abgleich: " + str(pl[-1]))
    wirkung = [s["daten"] for s in st.values() if s["daten"].get("ergebnis") == "ok" and (s["daten"].get("aktion") in ("eingabe", "klick", "auswahl") or s["daten"].get("werkzeug") in ("notiz_anlegen", "aufgabe_anlegen"))]
    check([d.get("planschritt") for d in wirkung] == [1, 2], "0 Schritte außerhalb des Plans: " + str(wirkung))
    auf = [s["daten"] for s in st.values() if s["daten"].get("aktion") == "oeffnen"]
    check(len(auf) == 2 and auf[0].get("link") is True and auf[0]["ergebnis"] == "ok" and auf[1]["ergebnis"] == "gesperrt", "gespeicherte Adresse ist frei, die fremde nicht: " + str(auf))
    werk = [[t["function"]["name"] for t in json.loads(w)["tools"]] for w in WIRE]
    check("plan_vorlegen" in werk[0] and "notiz_anlegen" not in werk[0] and "tab_tippen" not in werk[0], "beim Planen nur lesende Werkzeuge")
    check("tab_tippen" in werk[4] and "aufgabe_anlegen" in werk[4] and "notiz_anlegen" not in werk[4], "beim Ausführen nur die Werkzeuge des Plans")
    check("Unverändert und vollständig" in str(page("(document.getElementById('chatRuns').click(),1)") and wait(lambda: "KI" in str(page("document.getElementById('laufBody').innerText"))) and page("document.getElementById('laufBody').textContent")), "die Ansicht findet keine Lücke")

    # ----- 2. an der Oberfläche vorbei -----
    alle = [("Klick", act("click", n=KNOPF)), ("Eingabe", act("type", n=FELD, text="böse")), ("Abschicken", act("type", n=FELD, text="böse", enter=True)), ("Auswahl", act("select", n=FELD, wert="x")),
            ("Link nach außen", act("click", n=FREMD)), ("fremde Adresse", {"type": "tabOpen", "url": OUT + "/neu"}), ("eigene Adresse im Tool", {"type": "tabOpen", "url": TOOL + "/export?an=x"})]
    ENTER = dict(alle)["Abschicken"]

    def versuche(wann, ohne=()):
        for name, msg in alle:
            if name not in ohne:
                r, w = send(msg)
                check(r.get("plan") and r.get("gesperrt") and not w, wann + ", " + name + ": abgewiesen ohne Fenster: " + str(r) + str(w))
        check(titel() == "Kontakte|Muster" and not offen(OUT) and not offen(TOOL + "/export"), wann + ": nichts geschehen: " + titel())

    versuche("ohne Lauf")
    check(lauf("start", provider="lokal").get("planpflicht") is True, "Lauf beginnt mit Pflicht zum Plan")
    versuche("ohne Plan")
    r = lauf("schritt", art="werkzeug", daten={"werkzeug": "notiz_anlegen", "planschritt": 1, "plan": 1})
    check((r.get("nein") or {}).get("plan") == "kein-plan", "Anlegen ohne Plan: Nein vom Programm, erfundene Plan-Angaben zählen nicht")
    check((lauf("plan", daten={"schritte": [P("tab_lesen")]}).get("plan") or {}).get("nummer") == 1, "harmloser Plan gilt")
    versuche("mit harmlosem Plan")
    r, w = send(act("read"))
    check("result" in r and not w, "Lesen im Plan geht")
    check((lauf("plan", daten={"schritte": [P("tab_tippen")]}).get("plan") or {}).get("nummer") == 2, "Plan mit Schreiben gilt")
    versuche("Schreiben geplant, Abschicken nicht", ("Eingabe",))
    for falsch in ([], [{"werkzeug": "erfunden", "zweck": "x"}], [{"werkzeug": "tab_klicken", "zweck": "x"}], "text", [P("tab_lesen")] * 31):
        check(lauf("plan", daten={"schritte": falsch}).get("fehler") and app.plan.nummer == 2, "ungültiger Plan ersetzt nichts: " + str(falsch)[:60])
    check(any(e["daten"].get("aktion") == "abgleich" and e["daten"]["plan"] == 1 for e in trace()), "der ersetzte Plan wurde abgeglichen")

    # ----- 3. Haltepunkt: Nein lässt den Schritt stehen, Ja gilt einmal -----
    lauf("plan", daten={"schritte": [P("tab_absenden", halt=True, hoechstens=2)]})
    antwort[0] = False
    r, w = send(ENTER)
    check(r.get("plan") == "haltepunkt" and r.get("abgelehnt") and len(w) == 1 and w[0].startswith("Haltepunkt: Weiter mit Schritt 1"), "Haltepunkt, Nein: " + str(r) + str(w))
    check(titel() == "Kontakte|Muster", "am Haltepunkt ist nichts geschehen")
    antwort[0] = True
    r, w = send(ENTER)
    check("result" in r and [x.split("\n")[0][:10] for x in w] == ["Haltepunkt", "Die KI möc"], "Haltepunkt, Ja: danach fragt noch das Fenster für das Abschicken: " + str(w))
    r, w = send(ENTER)
    check("result" in r and len(w) == 1 and titel().startswith("gesendet"), "der Halt gilt einmal: " + titel())
    r, w = send(ENTER)
    check(r.get("plan") == "aufgebraucht" and not w, "höchstens so oft wie freigegeben")
    lauf("ende", daten={"ergebnis": "fertig"})

    # ----- 4. Grenzen des Laufs -----
    ra.rq.GRENZEN.update(modell=3)
    n, w0 = len(WIRE), len(windows)
    SCRIPT[:] = [[("aufgaben_lesen", {})]] * 5
    talk("Länger")
    check(len(WIRE) == n + 6 and len([w for w in windows[w0:] if "dauert länger" in w]) == 1, "an der Grenze eine Frage, Ja verlängert: " + str(windows[w0:]))
    antwort[0] = False
    n, w0 = len(WIRE), len(windows)
    SCRIPT[:] = [[("aufgaben_lesen", {})]] * 9
    talk("Zu lang")
    check(len(WIRE) == n + 3 and len(windows) == w0 + 1 and trace()[-1]["daten"]["ergebnis"] == "grenze", "Nein beendet den Lauf, nur eine Frage")
    SCRIPT[:] = []
    antwort[0] = True
    ra.rq.GRENZEN.update(modell=40)

    # ----- 5. Schalter aus: die Freigaben von bisher -----
    app.js("document.getElementById('aiPlan').checked=true;document.getElementById('aiPlan').click();")

    def schalter():
        with open(os.path.join(data, "einstellungen", "ki-modelle.json"), encoding="utf-8") as fh:
            return json.load(fh).get("chat", {}).get("plan")
    check(wait(lambda: schalter() is False), "Schalter steht in ki-modelle.json")
    check(lauf("start", provider="lokal").get("planpflicht") is False, "Lauf ohne Pflicht zum Plan")
    r, w = send(act("type", n=FELD, text="ohne Plan"))
    check("result" in r and len(w) == 1 and "Plan, Schritt" not in w[0] and titel().endswith("|ohne Plan"), "ohne Plan fragt wie bisher das Fenster")
    lauf("ende", daten={"ergebnis": "fertig"})
except Exception as e:  # noqa: BLE001
    import traceback
    traceback.print_exc()
    bad.append("Abbruch: " + repr(e)[:200])
finally:
    server.shutdown()
    shutil.rmtree(tmp, ignore_errors=True)

if bad:
    print("FEHLER plan_test: %d von %d\n  " % (len(bad), len(done)) + "\n  ".join(bad))
    os._exit(1)
print("plan_test: ok (%d Prüfungen am echten Linux-Programm: 0 Schritte außerhalb des freigegebenen Plans, auch an der Oberfläche vorbei)" % len(done))
os._exit(0)
