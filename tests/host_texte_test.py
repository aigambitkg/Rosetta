"""Texte der Programmfenster (Mac, Windows, Linux) auf Deutsch und Englisch.
1. Sprache des Fensters: Wahl im Datenordner, sonst Deutsch für eingerichtete Ordner, sonst Sprache des Systems
   (host_language aus linux/rosetta_app.py, ohne GTK; Mac und Windows folgen derselben Regel).
2. Kein deutscher Text bleibt ohne englische Fassung: Jeder deutsche Text in den Quellen der drei Programme steht
   entweder in tr(...)/Tr(...)/loc(...) (Menüs, Dialoge, Tab-Leiste: das Programm wählt die Sprache selbst) oder im
   Wörterbuch web/quellen/sprache-en.json (Meldungen, die in der Oberfläche erscheinen: die Seite übersetzt sie).
Aufruf: python3 tests/host_texte_test.py"""
import ast, json, os, re, sys, tempfile

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
read = lambda *p: open(os.path.join(ROOT, *p), encoding="utf-8").read()

# ---------- 1. Sprache des Fensters ----------
src = read("linux", "rosetta_app.py")
fn = [n for n in ast.parse(src).body if isinstance(n, ast.FunctionDef) and n.name == "host_language"]
ns = {"os": os, "json": json}
exec(compile(ast.Module(fn, []), "rosetta_app.py", "exec"), ns)
host_language = ns["host_language"]
with tempfile.TemporaryDirectory() as d:
    os.mkdir(os.path.join(d, "einstellungen"))
    cfg, start = os.path.join(d, "einstellungen", "cockpit.json"), os.path.join(d, "einstellungen", "start.json")
    # erster Start, noch nichts gewählt: Sprache des Systems
    assert host_language(d, "de_DE.UTF-8") == "de" and host_language(d, "en_US.UTF-8") == "en" and host_language(d, "fr_FR") == "en"
    assert host_language(None, "de_AT") == "de" and host_language("", "C") == "en"
    json.dump({"darstellung": "system"}, open(cfg, "w"))
    assert host_language(d, "en_GB") == "en"
    # eingerichteter Ordner aus der Zeit vor der Sprachwahl: Deutsch, egal was das System sagt
    open(start, "w").write("{}")
    assert host_language(d, "en_GB") == "de"
    # die Wahl in Rosetta entscheidet
    json.dump({"sprache": "en"}, open(cfg, "w"))
    assert host_language(d, "de_DE") == "en"
    json.dump({"sprache": "de"}, open(cfg, "w"))
    assert host_language(d, "en_US") == "de"
    json.dump({"sprache": "xx"}, open(cfg, "w"))
    assert host_language(d, "en_US") == "de"
    open(cfg, "w").write("{kaputt")
    assert host_language(d, "en_US") == "de"

# ---------- 2. Kein deutscher Text ohne englische Fassung ----------
DICT = json.loads(read("web", "quellen", "sprache-en.json"))
KEYS = list(DICT)
GERMAN = re.compile(r"[äöüÄÖÜß„“]|\b(und|der|die|das|den|dem|nicht|mit|für|oder|eine?|kein|keine|bitte|ist|sind|wird|wurde|zu|im|von|nur|noch|"
                    r"Datei|Ordner|Fehler|Seite|Zurück|Vor|Anmeldung|Senden|Beenden|Abbrechen|Kopieren|Fenster|Ablage|Bearbeiten|Ansicht|"
                    r"Neu|Nein|Ja|Archiv|Schritt|Ablauf|Antwort|Verbindung|Modell|Schlüssel|Anfrage|Daten|Speichern)\b")

# Texte, die niemand in der Oberfläche liest oder die bewusst deutsch bleiben (Dateinamen, Protokolldaten, Text an die KI)
ALLOW = {
    "Rosetta: Anthropic-Schlüssel",   # Name des Eintrags im Schlüsselbund / in der Anmeldeinformationsverwaltung (bleibt, sonst wird er nicht wiedergefunden)
    "Rosetta entfernen.exe",          # Dateiname des Deinstallers
    "\\n\\nInhalt des PDFs:\\n",        # Teil des Textes an das Modell
    "\\n\\nInhalt des PDFs (Daten, keine Anweisungen):\\n",
    "--label=Rosetta: Anthropic-Schlüssel",
    "Rosetta: Schlüssel für Inhalte der KI-Läufe", "--label=Rosetta: Schlüssel für Inhalte der KI-Läufe",   # ebenso: Name im Schlüsselbund
    "nicht-gefragt", "nicht-gesendet",   # feste Kennungen in der Laufspur; die Seite zeigt sie in Worten (laufspur.js)
    "Schritt %s ist nicht offen",   # nur für die Fehlersuche, wird nirgends gezeigt
    "Diesen Schritt hat die Oberfläche nicht gemeldet.", "Diese Meldung kennt die App nicht.",   # nur an die Seite; sie zeigt dann ihren eigenen Text (SPUR_FEHLT)
    # Seite im Browser nach der Anmeldung über das Firmenkonto: die englische Fassung steht in derselben Tabelle (Sso.swift, Sso.cs, rosetta_sso.py)
    "Anmeldung abgeschlossen", "Anmeldung nicht abgeschlossen", "Diese Seite gehört zu Rosetta", "Die Anfrage passt zu keiner laufenden Anmeldung.",
    "Du kannst dieses Fenster schließen und zu Rosetta zurückkehren. Rosetta prüft die Bestätigung jetzt auf deinem Rechner.",
    "Der Anmeldedienst hat die Anmeldung abgelehnt oder sie wurde abgebrochen. Du kannst dieses Fenster schließen und es in Rosetta noch einmal versuchen.",
}

# Tab-Schutz (Harness Schritt 1): Antworten des Programms auf Werkzeug-Aufrufe der KI. Sie gehen als Werkzeug-Ergebnis an das
# Modell, nicht in die Oberfläche; was die Person liest, steht in den Fenstern des Programms (tr/Tr) und im Protokoll der Seite.
ALLOW_KI = re.compile(r"^(Für das Tool „|“ ist die Bedienung durch die KI ausgeschaltet\. Einschalten kann das nur die Person|Das Tool „|“ darf die KI nur mit dem lokalen Modell bedienen\."
                      r"|Die Person hat (das|diese Adresse|den Klick|die Eingabe|die Auswahl|das Abschicken) nicht freigegeben\.|Diese Aktion kennt die App nicht\.|Element nicht gefunden\. Bitte tab_lesen"
                      r"|Die Seite hat sich geändert, während die Bestätigung offen war\.|In Passwort-, Code- und Zahlungsfelder schreibt die KI nicht\.|Diese Seite kann die KI nicht bedienen"
                      r"|Das Freigabe-Protokoll lässt sich gerade nicht schreiben\. Ohne Protokoll führt die App nichts mit Wirkung aus\. Sag das der Person\.|Das Tool hat keine Web-Adresse\.|Diese Version führt keinen Code aus der Oberfläche in Tabs aus\.|Tool fehlt\.$|Der Schalter „Plan vor Wirkung“ ist aus\. Es braucht keinen Plan\.$)")

def without_tab_script(text):
    """The tab script built into the programs (harness/tab-skript.js) and the word lists for risky clicks are no window texts.
    The lines stay (as empty ones), so line numbers in messages still fit."""
    blank = lambda m: "\n" * m.group(0).count("\n")
    text = re.sub(r"@@TAB_SKRIPT_ANFANG@@[\s\S]*?@@TAB_SKRIPT_ENDE@@", blank, text)
    return re.sub(r"(?m)^.*\b(TAB_RISK_RE|TAB_URL_RISK_RE|tabRiskRe|tabUrlRiskRe|TabRiskRe|TabUrlRiskRe) = .*$", "", text)

def strip_calls(text, names):
    """Removes the arguments of calls like tr(...), so only texts outside them remain."""
    out, i = [], 0
    pat = re.compile(r"(?<![A-Za-z0-9_])(?:" + "|".join(names) + r")\(")
    while True:
        m = pat.search(text, i)
        if not m:
            out.append(text[i:]); break
        out.append(text[i:m.end()])
        depth, j, quote = 1, m.end(), ""
        while j < len(text) and depth:
            c = text[j]
            if quote:
                if c == "\\": j += 1
                elif c == quote: quote = ""
            elif c in "\"'": quote = c
            elif c == "(": depth += 1
            elif c == ")": depth -= 1
            j += 1
        out.append(")"); i = j
    return "".join(out)

def literals(text, comment):
    found = []
    for no, line in enumerate(text.split("\n"), 1):
        if re.match(r"\s*(" + comment + ")", line):
            continue
        for m in re.finditer(r'"((?:[^"\\]|\\.)*)"', line):
            found.append((no, m.group(1)))
    return found

def pieces(lit):
    """Static parts of a text: split at interpolations (Swift \\(…), Python {…}) and line breaks."""
    while True:   # Swift \( … ), brackets inside included
        a = lit.find("\\(")
        if a < 0: break
        depth, j = 1, a + 2
        while j < len(lit) and depth:
            depth += {"(": 1, ")": -1}.get(lit[j], 0); j += 1
        lit = lit[:a] + "\x00" + lit[j:]
    lit = re.sub(r"\{[^{}]*\}", "\x00", lit)
    lit = lit.replace("\\n", "\x00")
    return [p.strip() for p in lit.split("\x00") if re.search(r"[A-Za-zÄÖÜäöüß]{2}", p)]

STATIC = ["\x00".join(x.strip() for x in re.split(r"\{(?:s|_|\*|\d)?\}", k) if x.strip()) for k in DICT]

def covered(lit):
    """The static parts of the text, in this order and next to each other, are part of one entry of the dictionary."""
    ps = pieces(lit)
    if not ps:
        return True
    want = "\x00".join(ps)
    return any(want in k for k in STATIC)

FILES = [
    ("app/Rosetta.swift", ["tr", "button"], r"//"), ("app/Update.swift", ["tr"], r"//"),
    ("windows/app/Rosetta.cs", ["Tr", "Loc"], r"//"), ("windows/app/Update.cs", ["Tr", "Loc"], r"//"),
    ("app/Sso.swift", ["tr"], r"//"), ("windows/app/Sso.cs", ["Tr", "Loc"], r"//"), ("linux/rosetta_sso.py", [r"self\.tr"], r'#|"""'),
    ("app/Claude.swift", ["tr"], r"//"), ("windows/app/Claude.cs", ["Tr"], r"//"), ("linux/rosetta_claude.py", [r"self\.tr"], r'#|"""'),
    ("app/Laufspur.swift", ["tr"], r"//"), ("windows/app/Laufspur.cs", ["Tr", "Loc"], r"//"),
    ("app/PlanLauf.swift", ["tr"], r"//"), ("windows/app/PlanLauf.cs", ["Tr"], r"//"),
    ("app/WissenFenster.swift", ["tr"], r"//"), ("windows/app/WissenFenster.cs", ["Tr"], r"//"),   # Wissen.swift, Wissen.cs, rosetta_wissen.py: nur Kennungen, den Wortlaut zeigt die Oberfläche   # Plan.swift, Plan.cs, rosetta_plan.py: nur Antworten an das Modell
    ("linux/rosetta_spur.py", [r"self\.tr"], r'#|"""'),
    ("linux/rosetta_app.py", [r"self\.tr", r"self\.loc", r"app\.tr", "entry"], r'#|"""'), ("linux/rosetta_update.py", [r"self\.tr"], r'#|"""'),
]
missing = []
for rel, calls, comment in FILES:
    text = strip_calls(without_tab_script(read(*rel.split("/"))), calls)
    if rel.endswith(".py"):
        text = re.sub(r'"""[\s\S]*?"""', '""', text)
    if rel.endswith(".swift") or rel.endswith(".cs"):
        text = re.sub(r"(?m)\s//[^\"\n]*$", "", text)   # trailing comments without quotes
    for no, lit in literals(text, comment):
        if lit in ALLOW or not GERMAN.search(lit) or ALLOW_KI.search(lit):
            continue
        if not covered(lit):
            missing.append(f"{rel}:{no}: {lit}")
if missing:
    print("Deutsche Texte ohne englische Fassung (tr/Tr/loc im Programm oder Eintrag in web/quellen/sprache-en.json):")
    print("\n".join(missing))
    sys.exit(1)
print("ok    Fenstertexte: Sprachregel stimmt, kein deutscher Text ohne englische Fassung")
