"""Tab-Handeln der KI: Die drei Programme (Mac, Windows, Linux) halten dieselbe Abmachung ein, und der Schutz sitzt bei ihnen.
Seit Harness Schritt 1 (20.12.2026) ist die Oberfläche nicht mehr die Vertrauensgrenze. Geprüft wird am Quelltext:
1. "tabs" nennt je Tab Nummer, Titel und die Adresse, die das Programm selbst vom Tab kennt (nicht die Seite im Tab).
2. "tabOpen" nimmt nur http- und https-Adressen und fragt das Tor des Programms (tabGate).
3. Kein Programm führt Code aus, den die Oberfläche schickt: "tabRun" wird abgewiesen, im Tab läuft nur das eingebaute
   Skript (harness/tab-skript.js, in allen drei Programmen wortgleich), aufgerufen mit einer Aktion aus der festen Liste.
4. Seiten in Tabs haben keinen Zugang zur Brücke des Programms: Nur Rosetta selbst kann Nachrichten schicken.
5. Schalter, Adresse, Bestätigung: jedes Programm prüft selbst (Schalter aus der Datei, Erlaubnis in den eigenen Einstellungen,
   Fenster des Programms mit „Ablehnen“ als Vorgabe, eine Frage zur Zeit), mit denselben Wortlisten und Antworten.
6. Das Skript läuft auf Mac und Linux in einer eigenen Skript-Welt.
7. Plan mit Freigabe: jedes Programm fragt den Plan, bevor es ein Fenster zeigt oder im Tab etwas tut.
Das Verhalten selbst prüfen tests/tab_grenze_test.py (echtes Linux-Programm) und tests/tabschutz.test.js (Oberfläche).
Aufruf: python3 tests/tab_host_test.py"""
import os, re, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
read = lambda *p: open(os.path.join(ROOT, *p), encoding="utf-8").read()
HOSTS = {"Mac": read("app", "Rosetta.swift"), "Windows": read("windows", "app", "Rosetta.cs"), "Linux": read("linux", "rosetta_app.py")}
bad = []
def need(host, what, pattern, flags=re.S):
    if not re.search(pattern, HOSTS[host], flags):
        bad.append(f"{host}: {what}")

sys.path.insert(0, os.path.join(ROOT, "harness"))
import einbauen  # noqa: E402
SCRIPT = einbauen.script()
for rel, block in einbauen.blocks(SCRIPT).items():
    if block not in read(rel):
        bad.append(f"{rel}: eingebautes Tab-Skript weicht von harness/tab-skript.js ab (python3 harness/einbauen.py)")

for h in HOSTS:
    for kind in ("tabs", "tabOpen", "tabAct", "tabGrant", "chatNew", "tabRun"):
        need(h, f'Nachricht "{kind}" fehlt', r'(case |== )"%s"' % kind)
    need(h, 'Funktion "chat" wird nicht gemeldet', r'"features"[^\n]*"chat"')
    need(h, "Antwort geht nicht über __appTab", r"window\.__appTab&&window\.__appTab\(")
    need(h, "tabOpen prüft nicht auf http/https", r"Nur http- und https-Adressen\.")
    need(h, "Meldung für fehlenden Tab fehlt", r"Diesen Tab gibt es nicht \(mehr\)")
    need(h, "tabRun wird nicht abgewiesen", r"Diese Version führt keinen Code aus der Oberfläche in Tabs aus\.")
    if re.search(r'"code"', HOSTS[h].split("@@TAB_SKRIPT_ENDE@@")[-1]): bad.append(f"{h}: liest noch ein Feld \"code\" aus einer Nachricht")
# 1. the address comes from the program's own view of the tab
need("Mac", "tabs nennt nicht die Adresse des Tabs", r'"tab": \$0\.tabId, "titel": [^\n]*"adresse": \$0\.view\.url\?\.absoluteString')
need("Windows", "tabs nennt nicht die Adresse des Tabs", r'\{ "tab", t\.Id \}, \{ "titel", [^\n]*\{ "adresse", [^\n]*CoreWebView2\.Source')
need("Linux", "tabs nennt nicht die Adresse des Tabs", r'"tab": p\.tab_id, "titel": [^\n]*\n[^\n]*"adresse": p\.view\.get_uri\(\)')
# 3. only the built-in script runs in a tab, called with an action and values the program put together itself
need("Mac", "im Tab läuft nicht nur das eingebaute Skript", r'let code = tabScript \+ "\(" \+ json\(op\) \+ "," \+ json\(args\) \+ "\)"\n\s*t\.view\.evaluateJavaScript\(code, in: nil, in: tabWorld\)')
need("Windows", "im Tab läuft nicht nur das eingebaute Skript", r'ExecuteScriptAsync\(TabScript \+ "\(" \+ Json\.Enc\(op\) \+ "," \+ Json\.Enc\(args\) \+ "\)"\)')
need("Linux", "im Tab läuft nicht nur das eingebaute Skript", r'code = TAB_SCRIPT \+ "\(" \+ json\.dumps\(op\) \+ "," \+ json\.dumps\(args, ensure_ascii=False\) \+ "\)"')
for h, calls, own in (("Mac", r"\.view\.evaluateJavaScript\(", 1), ("Windows", r"View\.CoreWebView2\.ExecuteScriptAsync\(", 1), ("Linux", r"page\.view\.(evaluate_javascript|run_javascript\w*)\(", 2)):
    n = len(re.findall(calls, HOSTS[h]))
    if n != own: bad.append(f"{h}: {n} Stellen führen Skript in einem Tab aus, erwartet {own} (nur das eingebaute Tab-Skript)")
ops = sorted(set(re.findall(r'op==="(\w+)"', SCRIPT)))
for h, pat in (("Mac", r"let tabActions: Set<String> = \[(.*?)\]"), ("Windows", r"TabActions = new HashSet<string> \{(.*?)\}"), ("Linux", r"TAB_ACTIONS = \((.*?)\)")):
    m = re.search(pat, HOSTS[h])
    if not m or sorted(re.findall(r'"(\w+)"', m.group(1))) != ops: bad.append(f"{h}: feste Aktionsliste passt nicht zu den Aktionen des Tab-Skripts {ops}")
# 5. the same word lists, the same answers, the same guards
risk = {h: re.search(r'(?:TAB_RISK_RE|tabRiskRe|TabRiskRe) = [^\n]*?"(\(senden\|[^"\n]*\))"', HOSTS[h]) for h in HOSTS}
urisk = {h: re.search(r'(?:TAB_URL_RISK_RE|tabUrlRiskRe|TabUrlRiskRe) = [^\n]*?"(\(delete\|[^"\n]*\))"', HOSTS[h]) for h in HOSTS}
for name, found in (("Risikowörter", risk), ("Risiko-Adressen", urisk)):
    vals = {h: (m.group(1).replace("%%", "%") if m else None) for h, m in found.items()}
    if None in vals.values() or len(set(vals.values())) != 1: bad.append(f"Liste der {name} ist nicht in allen drei Programmen gleich")
for text in ("Diese Aktion kennt die App nicht.", "KI ist in den Einstellungen ausgeschaltet.", "Element nicht gefunden. Bitte tab_lesen erneut aufrufen.", "Die Seite hat sich geändert, während die Bestätigung offen war.",
             "In Passwort-, Code- und Zahlungsfelder schreibt die KI nicht.", "Die Person hat den Klick nicht freigegeben.", "Die Person hat die Eingabe nicht freigegeben.", "Die Person hat die Auswahl nicht freigegeben.",
             "Die Person hat diese Adresse nicht freigegeben.", "ist die Bedienung durch die KI ausgeschaltet.", "darf die KI nur mit dem lokalen Modell bedienen.", "Fremde Adresse öffnen: ", "Open an outside address: ",
             "Die KI möchte im Tab klicken", "The AI wants to click in the tab", "Beschriftung laut Seite: ", "Pflicht-Regeln, die hier gelten. Bitte bestätigen:", "im Tab bedienen?", "Das Tool hat keine Web-Adresse."):
    for h in HOSTS:
        if text not in HOSTS[h]: bad.append(f"{h}: Text fehlt: {text}")
for h, pats in (("Mac", (r"func tabConfirm\((?:(?!\n    }).)*?if tabAsking \{(?:(?!\n        }).)*?return false", r'deny\.keyEquivalent = "\\r"', r'UserDefaults\.standard\.set\(grants, forKey: "kiTabs"\)', r"func tabSwitch\(.*?ki-modelle\.json", r"func tabToolOff\(", r"\(1\.\.\.250\)\.contains")),
                ("Windows", (r"bool TabConfirm\((?:(?!\n        }).)*?if \(tabAsking\)\s*\{(?:(?!\n            }).)*?return false;", r"f\.AcceptButton = deny;", r'config\["ki_tabs"\] = grants;\s*try \{ SaveConfig\(\); \}', r"TabSwitch\(string tool\).*?ki-modelle\.json", r"string TabToolOff\(", r"\(int\)nRaw > 250")),
                ("Linux", (r"def tab_confirm\((?:(?!\n    def ).)*?if getattr\(self, \"tab_asking\", False\):(?:(?!\n        \S).)*?return False", r"set_default_response\(Gtk\.ResponseType\.CANCEL\)", r'self\.config\["ki_tabs"\] = grants\s*save_config\(self\.config\)', r"def tab_switch\(.*?ki-modelle\.json", r"def tab_tool_off\(", r"not 1 <= n <= 250"))):
    for i, pat in enumerate(pats):
        need(h, ("eine Frage zur Zeit", "Ablehnen ist die Vorgabe im Fenster", "Erlaubnis liegt in den Einstellungen des Programms", "Schalter wird aus der Datei gelesen", "Tool mit Schalter aus wird nicht zur fremden Adresse", "Elementnummer wird geprüft")[i], pat)
# 6. own script world where the platform has one
need("Mac", "Skript läuft nicht in eigener Skript-Welt", r'let tabWorld = WKContentWorld\.world\(name: "rosetta-ki"\)')
need("Linux", "Skript läuft nicht in eigener Skript-Welt", r'evaluate_javascript\(code, -1, TAB_WORLD, None, None, fin\).*?run_javascript_in_world\(code, TAB_WORLD, None, fin\)')
need("Windows", "Grenze (keine eigene Skript-Welt) ist nicht vermerkt", r"WebView2 has no separate script world")
# 4. only Rosetta's own view carries the bridge "cockpitApp"; tab views are made without it
if len(re.findall(r'ucc\.add\(self, name: "cockpitApp"\)', HOSTS["Mac"])) != 1: bad.append("Mac: Brücke nicht genau einmal angemeldet")
need("Mac", "Tabs bekommen eine eigene Ansicht ohne Brücke", r"final class WebTab\b")
if len(re.findall(r"WebMessageReceived \+=", HOSTS["Windows"])) != 1: bad.append("Windows: Brücke nicht genau einmal angemeldet")
if len(re.findall(r'register_script_message_handler\("cockpitApp"\)', HOSTS["Linux"])) != 1: bad.append("Linux: Brücke nicht genau einmal angemeldet")
need("Linux", "Tabs teilen sich die Brücke mit Rosetta", r"WebKit2\.WebView\((related_view=related|web_context=self\.context\(\))\)")
if re.search(r"WebKit2\.WebView\([^)\n]*user_content_manager", HOSTS["Linux"].replace("WebKit2.WebView.new_with_user_content_manager(self.ucm)", "", 1)): bad.append("Linux: eine weitere Ansicht bekommt die Brücke")

# 7. the plan is asked before the gate opens a window: for every action in a tab, for every address, and the limits before every model request
PLAN = {"Mac": read("app", "PlanLauf.swift"), "Windows": read("windows", "app", "PlanLauf.cs"), "Linux": HOSTS["Linux"]}
for h, act, opening, click, model in (
        ("Mac", r"func tabAct\(.*?planVorher\[act\].*?planNehmen\(id, act == \"select\".*?tabGate\(", r"planOeffnen\(id, raw\).*?tabGate\(raw, opening: true\)", r'planNehmen\(id, "tab_klicken", pOrt\).*?tabConfirm\(', r"guard planGrenze\(\) else \{ chatReply\("),
        ("Windows", r"Task TabAct\(.*?PlanVorher\.ContainsKey\(act\).*?PlanNehmen\(rid, act == \"select\".*?TabGate\(", r"PlanOeffnen\(rid, url, out frei\).*?TabGate\(url, true\)", r'PlanNehmen\(rid, "tab_klicken", planOrt\).*?TabConfirm\(', r"if \(!PlanGrenze\(\)\) \{ ChatReply\("),
        ("Linux", r"def tab_act\(.*?if act in PLAN_FREI:.*?self\.plan_nehmen\(rid, \"tab_absenden\".*?self\.tab_gate\(", r"self\.plan_oeffnen\(rid, url\).*?self\.tab_gate\(url, True\)", r'self\.plan_nehmen\(rid, "tab_klicken", p_ort\).*?self\.tab_confirm\(', r"if not self\.plan_grenze\(\):")):
    need(h, "Plan wird vor einer Tab-Aktion nicht gefragt", act)
    need(h, "Plan wird vor dem Öffnen einer Adresse nicht gefragt", opening)
    need(h, "Plan wird vor einem Klick mit Wirkung nicht gefragt", click)
    need(h, "Grenze des Laufs wird vor einer Modell-Anfrage nicht gefragt", model)
for text in ("Diese Aufgabe dauert länger als üblich. Soll die KI weitermachen?", "Der Schalter „Plan vor Wirkung“ ist aus.", "Plan, Schritt ", "ki-modelle.json"):
    for h in PLAN:
        if text not in PLAN[h] and text not in HOSTS[h] and not (h != "Linux" and text in read(*(("app", "Laufspur.swift") if h == "Mac" else ("windows", "app", "Laufspur.cs")))): bad.append(f"{h}: Text fehlt: {text}")

# the script itself: one expression, guarded parts in place; the page no longer carries it
chat = read("web", "quellen", "chat.js")
if "TAB_JS" in chat or "tabRun" in chat or re.search(r"\bcode:", chat): bad.append("chat.js: die Oberfläche schickt noch Code für Tabs")
if not re.search(r'host\(Object\.assign\(\{type:"tabAct",tab:Number\(tab\),aktion:op,werte:arg\|\|\{\}\}', chat): bad.append("chat.js: tabAct mit Aktion und Werten fehlt")
js = SCRIPT
for what, pat in (("beginnt als Funktionsausdruck", r"^\(function\(op,a\)\{"), ("endet als Funktionsausdruck", r"\}\)$"), ("Adress-Prüfung im Tab", r"location\.host.*?a\.host"),
                  ("Stopp vor jeder Aktion", r'getAttribute\("data-stopp"\)\)return out\(\{gestoppt:true\}\)'), ("Rahmen ohne Zugriff für die Seite", r'attachShadow\(\{mode:"closed"\}\)'),
                  ("Rahmen fängt keine Klicks der Seite ab", r"pointer-events:none"), ("kein Schreiben in Passwort- und Code-Felder", r"password\|one-time-code\|cc-")):
    if not re.search(pat, js, re.S): bad.append("Tab-Skript: " + what)

if bad:
    print("FEHLER\n  " + "\n  ".join(bad)); sys.exit(1)
print("tab_host_test: ok (Mac, Windows, Linux: feste Aktionsliste, kein Code der Oberfläche, eingebautes Tab-Skript wortgleich, Tor und Bestätigung im Programm, Brücke nur in Rosetta)")
