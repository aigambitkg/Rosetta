"""Verbindung mit Claude Desktop auf der Programmseite (linux/rosetta_claude.py; gleiche Regeln in app/Claude.swift und
windows/app/Claude.cs): einschalten, trennen, umziehen, Anzeige aus dem Protokoll. Dann der ganze Weg am echten Linux-Programm
mit einem gespielten Claude Desktop, das die Erweiterung auspackt und genau so startet, wie es das Manifest vorgibt.
Aufruf: xvfb-run -a /usr/bin/python3 tests/claude_test.py   (ohne GTK oder Bildschirm nur der erste Teil)"""
import json, os, shutil, stat, sys, tempfile, time

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
sys.path.insert(0, os.path.join(ROOT, "linux"))
sys.path.insert(0, os.path.join(ROOT, "mcp"))
sys.dont_write_bytecode = True
TMP = tempfile.mkdtemp()
HOME = os.path.join(TMP, "home")
os.makedirs(HOME)
for k, v in {"HOME": HOME, "XDG_DATA_HOME": HOME + "/.local/share", "XDG_CONFIG_HOME": HOME + "/.config", "XDG_CACHE_HOME": HOME + "/.cache"}.items():
    os.environ[k] = v
import bauen  # noqa: E402
import rosetta_claude as rc  # noqa: E402
import rosetta_mcp as m  # noqa: E402

n = 0


def check(cond, msg):
    global n
    if not cond:
        shutil.rmtree(TMP, ignore_errors=True)
        raise SystemExit("FEHLER: " + msg)
    n += 1


def log(data, *lines):
    os.makedirs(os.path.join(data, "einstellungen"), exist_ok=True)
    with open(os.path.join(data, "einstellungen", "mcp-protokoll.jsonl"), "w", encoding="utf-8") as fh:
        fh.write("".join((x if isinstance(x, str) else json.dumps(x)) + "\n" for x in lines))


a, b, app = os.path.join(TMP, "a"), os.path.join(TMP, "b"), os.path.join(TMP, "app")
for d in (a, b, os.path.join(app, "mcp")):
    os.makedirs(d)
rc.nachziehen(a)
check(not os.path.exists(rc.zeiger()), "ein Start von Rosetta legt nie selbst eine Verbindung an")
check(rc.zustand(a, app, None) == {"an": False, "seit": "", "zuletzt": "", "version": "", "programm": False, "datei": bool(rc.erweiterung(app))}, "ausgeschaltet")
rc.verbinden(a)
check(m.linked_dir()[0] == a and stat.S_IMODE(os.stat(os.path.dirname(rc.zeiger())).st_mode) == 0o700, "der Server liest die Verbindung")
seit = rc.lesen()["seit"]
rc.nachziehen(b)
check(m.linked_dir() == (b, seit), "umgezogener Ordner wird eingetragen, Beginn bleibt")
start = {"zeit": "2026-12-22T10:00:01", "werkzeug": "verbunden", "version": "9"}
use = {"zeit": "2026-12-22T10:00:09", "werkzeug": "tools_auflisten"}
for lines, want, msg in (
        ((), ("", ""), "leeres Protokoll"), ((use,), ("", ""), "Aufrufe eines anderen KI-Programms zählen nicht als Verbindung"),
        ((start, use, "{kaputt", 7, "[]"), (use["zeit"], "9"), "Start und letzte Nutzung"),
        ((dict(start, zeit="2026-12-21T10:00:00"),), ("", ""), "ein Start vor dem Einschalten zählt nicht")):
    log(a, *lines)
    check(rc.letzte_nutzung(a, "2026-12-22T10:00:00") == want, msg)
rc.trennen()
rc.trennen()
check(m.linked_dir() == ("", "") and rc.lesen() is None, "getrennt, auch zweimal")
print(f"ok    Claude-Verbindung: {n} Prüfungen der Regeln")

try:
    import gi
    gi.require_version("Gtk", "3.0")
    gi.require_version("WebKit2", "4.1")
    from gi.repository import GLib, Gtk  # noqa: E402
    if not os.environ.get("DISPLAY"):
        raise ImportError("kein Bildschirm")
except (ImportError, ValueError) as e:
    shutil.rmtree(TMP, ignore_errors=True)
    print("claude_test: Teil am echten Programm übersprungen (" + str(e)[:80] + ")")
    sys.exit(0)

prog = os.path.join(TMP, "prog")
shutil.copytree(os.path.join(ROOT, "linux"), prog, ignore=shutil.ignore_patterns("__pycache__"))
shutil.copy2(os.path.join(ROOT, "web", "rosetta.html"), prog)
bauen.bauen(os.path.join(prog, "mcp", "Rosetta.mcpb"))
fake = os.path.join(HOME, "bin", "claude-desktop")
os.makedirs(os.path.dirname(fake))
with open(fake, "w") as fh:
    fh.write(f"""#!{sys.executable}
import json, os, subprocess, sys, zipfile
d = {os.path.join(TMP, 'claude')!r}
zipfile.ZipFile(sys.argv[1]).extractall(d)
c = json.load(open(d + "/manifest.json"))["server"]["mcp_config"]["platform_overrides"]["linux"]
p = subprocess.Popen([sys.executable] + [x.replace("${{__dirname}}", d) for x in c["args"]], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
for q in ({{"id": 1, "method": "initialize"}}, {{"id": 2, "method": "tools/call", "params": {{"name": "tools_auflisten", "arguments": {{}}}}}}):
    p.stdin.write(json.dumps(q) + "\\n"); p.stdin.flush(); out = p.stdout.readline()
open({os.path.join(TMP, 'antwort')!r}, "w").write(out)
""")
os.chmod(fake, 0o755)
sys.path.insert(0, prog)
sys.modules.pop("rosetta_claude")
import rosetta_app as ra  # noqa: E402

main = next(v for v in vars(ra).values() if isinstance(v, type) and hasattr(v, "claude_message"))
app = main()
sent = []
real_js = app.js
app.js = lambda s: (sent.append(json.loads(s[s.index("(") + 1:-2])) if "__appClaude(" in s else None, real_js(s))


def spin(cond, secs=15):
    end = time.time() + secs
    while time.time() < end and not cond():
        while Gtk.events_pending():
            Gtk.main_iteration_do(False)
        time.sleep(0.02)
    return cond()


app.claude_message("claudeConnect")
check(sent[-1]["weg"] == "fehlt" and sent[-1]["an"] and not sent[-1]["programm"], "ohne Claude Desktop: Verbindung an, Seite zeigt die Hilfe")
desk = os.path.join(HOME, ".local", "share", "applications", "claude-desktop.desktop")
os.makedirs(os.path.dirname(desk), exist_ok=True)
with open(desk, "w") as fh:
    fh.write(f"[Desktop Entry]\nType=Application\nName=Claude\nExec={fake} %U\n")
check(spin(lambda: app.claude_app() is not None), "Claude Desktop wird gefunden")
app.claude_message("claudeConnect")
check(sent[-1].get("weg") == "geoeffnet", "Erweiterung in Claude geöffnet")
check(spin(lambda: os.path.exists(os.path.join(TMP, "antwort")) and os.path.getsize(os.path.join(TMP, "antwort"))), "die Erweiterung läuft und antwortet")
with open(os.path.join(TMP, "antwort"), encoding="utf-8") as fh:
    check("Daten aus Rosetta" in json.loads(fh.read())["result"]["content"][0]["text"], "Claude liest die Tools")
app.claude_message("claudeStatus")
check(sent[-1]["version"] == m.VERSION and sent[-1]["zuletzt"], "Rosetta zeigt „Verbunden“")
app.reveal_path = lambda p: None
app.claude_message("claudeFile")
check(sent[-1].get("weg") == "datei", "Datei abgelegt")
app.claude_message("claudeDisconnect")
check(not sent[-1]["an"] and m.linked_dir() == ("", ""), "getrennt")
shutil.rmtree(TMP, ignore_errors=True)
print(f"ok    Claude-Verbindung: {n} Prüfungen, davon der ganze Weg am echten Linux-Programm")
