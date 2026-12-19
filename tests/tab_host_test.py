"""Tab-Handeln der KI: Die drei Programme (Mac, Windows, Linux) halten dieselbe Abmachung mit der Seite ein.
Der Schutz selbst (Schalter je Tool, Freigaben, Protokoll, Rahmen, Stopp) sitzt in der Seite und wird in
tests/tabschutz.test.js geprüft. Hier wird geprüft, worauf er sich in den Programmen verlässt:
1. "tabs" nennt je Tab Nummer, Titel und die Adresse, die das Programm selbst vom Tab kennt (nicht die Seite im Tab).
2. "tabOpen" nimmt nur http- und https-Adressen.
3. "tabRun" führt das Skript nur in einem vorhandenen Tab aus, begrenzt die Länge und antwortet über __appTab.
4. Seiten in Tabs haben keinen Zugang zur Brücke des Programms: Nur Rosetta selbst kann tabRun auslösen.
5. Das Skript, das Rosetta in den Tab schickt, kommt ohne Programm-Änderung aus (ein Ausdruck, Antwort als Text).
Aufruf: python3 tests/tab_host_test.py"""
import os, re, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
read = lambda *p: open(os.path.join(ROOT, *p), encoding="utf-8").read()
HOSTS = {"Mac": read("app", "Rosetta.swift"), "Windows": read("windows", "app", "Rosetta.cs"), "Linux": read("linux", "rosetta_app.py")}
bad = []
def need(host, what, pattern, flags=re.S):
    if not re.search(pattern, HOSTS[host], flags):
        bad.append(f"{host}: {what}")

for h in HOSTS:
    for kind in ("tabs", "tabOpen", "tabRun"):
        need(h, f'Nachricht "{kind}" fehlt', r'(case |== )"%s"' % kind)
    need(h, 'Funktion "chat" wird nicht gemeldet', r'"features"[^\n]*"chat"')
    need(h, "Antwort geht nicht über __appTab", r"window\.__appTab&&window\.__appTab\(")
    need(h, "tabOpen prüft nicht auf http/https", r"Nur http- und https-Adressen\.")
    need(h, "tabRun ohne Meldung für fehlenden Tab", r"Diesen Tab gibt es nicht \(mehr\)")
    need(h, "tabRun ohne Längengrenze", r"200000")
# 1. the address comes from the program's own view of the tab
need("Mac", "tabs nennt nicht die Adresse des Tabs", r'"tab": \$0\.tabId, "titel": [^\n]*"adresse": \$0\.view\.url\?\.absoluteString')
need("Windows", "tabs nennt nicht die Adresse des Tabs", r'\{ "tab", t\.Id \}, \{ "titel", [^\n]*\{ "adresse", [^\n]*CoreWebView2\.Source')
need("Linux", "tabs nennt nicht die Adresse des Tabs", r'"tab": p\.tab_id, "titel": [^\n]*\n[^\n]*"adresse": p\.view\.get_uri\(\)')
# 3. the script runs in the chosen tab and its text result goes back
need("Mac", "tabRun wertet nicht im Tab aus", r"func tabRun\(.*?t\.view\.evaluateJavaScript\(code\).*?\"result\": s")
need("Windows", "tabRun wertet nicht im Tab aus", r"async Task TabRun\(.*?t\.View\.CoreWebView2\.ExecuteScriptAsync\(code\).*?\"result\", text")
need("Linux", "tabRun wertet nicht im Tab aus", r"def tab_run\(.*?\"result\": val\.to_string\(\).*?page\.view\.(evaluate_javascript|run_javascript)\(code")
# 4. only Rosetta's own view carries the bridge "cockpitApp"; tab views are made without it
if len(re.findall(r'ucc\.add\(self, name: "cockpitApp"\)', HOSTS["Mac"])) != 1: bad.append("Mac: Brücke nicht genau einmal angemeldet")
need("Mac", "Tabs bekommen eine eigene Ansicht ohne Brücke", r"final class WebTab\b")
if len(re.findall(r"WebMessageReceived \+=", HOSTS["Windows"])) != 1: bad.append("Windows: Brücke nicht genau einmal angemeldet")
if len(re.findall(r'register_script_message_handler\("cockpitApp"\)', HOSTS["Linux"])) != 1: bad.append("Linux: Brücke nicht genau einmal angemeldet")
need("Linux", "Tabs teilen sich die Brücke mit Rosetta", r"WebKit2\.WebView\((related_view=related|web_context=self\.context\(\))\)")
if re.search(r"WebKit2\.WebView\([^)\n]*user_content_manager", HOSTS["Linux"].replace("WebKit2.WebView.new_with_user_content_manager(self.ucm)", "", 1)): bad.append("Linux: eine weitere Ansicht bekommt die Brücke")

# 5. the script the page sends: one expression, guarded parts in place
chat = read("web", "quellen", "chat.js")
m = re.search(r"const TAB_JS=String\.raw`(.*?)`;", chat, re.S)
if not m: bad.append("chat.js: TAB_JS nicht gefunden")
else:
    js = m.group(1)
    for what, pat in (("beginnt als Funktionsausdruck", r"^\(function\(op,a\)\{"), ("endet als Funktionsausdruck", r"\}\)$"), ("Adress-Prüfung im Tab", r"location\.host.*?a\.host"),
                      ("Stopp vor jeder Aktion", r'getAttribute\("data-stopp"\)\)return out\(\{gestoppt:true\}\)'), ("Rahmen ohne Zugriff für die Seite", r'attachShadow\(\{mode:"closed"\}\)'),
                      ("Rahmen fängt keine Klicks der Seite ab", r"pointer-events:none"), ("kein Schreiben in Passwort- und Code-Felder", r"password\|one-time-code\|cc-")):
        if not re.search(pat, js, re.S): bad.append("TAB_JS: " + what)
    if "`" in js or "${" in js: bad.append("TAB_JS: enthält Zeichen, die String.raw bricht")
    if len(chat[:chat.index("const TAB_JS")]) and "eval(" in js: bad.append("TAB_JS: eval")

if bad:
    print("FEHLER\n  " + "\n  ".join(bad)); sys.exit(1)
print("tab_host_test: ok (Mac, Windows, Linux: tabs, tabOpen, tabRun, Brücke nur in Rosetta, Tab-Skript)")
