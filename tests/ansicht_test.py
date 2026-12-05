"""Ansicht mit 1, 2 oder 4 Tabs: welcher Tab in welchem Feld erscheint.
Prüft die reine Regel SplitRule aus linux/rosetta_app.py (ohne GTK). Mac (arrange/showPage in app/Rosetta.swift) und
Windows (ShowPage/SetLayout in windows/app/Rosetta.cs) folgen denselben Regeln.
Aufruf: python3 tests/ansicht_test.py"""
import ast, os

SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "linux", "rosetta_app.py")
tree = ast.parse(open(SRC, encoding="utf-8").read())
keep = [n for n in tree.body if (isinstance(n, ast.ClassDef) and n.name == "SplitRule")
        or (isinstance(n, ast.FunctionDef) and n.name == "fit_zoom")
        or (isinstance(n, ast.Assign) and any(getattr(t, "id", "") == "LAYOUTS" for t in n.targets))]
ns = {}
exec(compile(ast.Module(keep, []), SRC, "exec"), ns)
SplitRule = ns["SplitRule"]
fit_zoom = ns["fit_zoom"]
R, A, B, C, D = "Rosetta", "CRM", "Kalender", "Postfach", "Wiki"
names = lambda r: [x for x in r.slots[:r.layout]]

# 1. Ein Tab: wie bisher, jeder Klick zeigt den Tab im einzigen Feld
r = SplitRule(R, 1); r.show(R); r.show(A)
assert names(r) == [A] and r.focus == 0

# 2. Auf zwei umschalten: der gezeigte Tab bleibt vorn, daneben der zuletzt genutzte (Rosetta)
assert r.set_layout(2) and names(r) == [A, R]
# ein neues Tool ersetzt nie still Rosetta: Fokus liegt auf Rosetta, also kommt es ins andere Feld
r.focus_on(R); r.show(B)
assert names(r) == [B, R] and r.focus == 0, names(r)
# Klick in ein Feld legt das Ziel fest; ein Tab, der schon zu sehen ist, wird nur fokussiert
r.show(R)
assert names(r) == [B, R] and r.focus == 1
assert not r.focus_on(R) and r.focus_on(B) and r.focus == 0

# 3. Vier: freie Felder füllen sich mit den zuletzt genutzten Tabs, danach mit neuen Tools
assert r.set_layout(4) and names(r) == [B, R, A, None]
r.show(C)
assert names(r) == [B, R, A, C] and r.focus == 3
r.focus_on(R); r.show(D)   # alle Felder voll, Fokus auf Rosetta: das am längsten nicht genutzte Feld (A) wird ersetzt
assert names(r) == [B, R, D, C], names(r)

# 4. Tab schließen: sein Feld bekommt den nächsten nicht gezeigten Tab, sonst bleibt es leer
r.forget(D)
assert names(r) == [B, R, A, C], names(r)
r.forget(A); r.forget(B)
assert names(r) == [None, R, None, C], names(r)

# 5. Zurück auf einen Tab: der fokussierte bleibt; schließt man ihn, erscheint Rosetta statt eines leeren Felds
r.focus_on(C); r.set_layout(1)
assert names(r) == [C]
r.forget(C)
assert names(r) == [R]

# 6. Gleiche Ansicht noch einmal wählen ändert nichts; ungültige Werte werden ignoriert
assert not r.set_layout(1) and not r.set_layout(3) and r.layout == 1
assert SplitRule(R, 7).layout == 1

# 7. Ganze Seiten: jedes Feld zeigt seine Seite wie im großen Fenster, nur kleiner
W, H = 1280, 820
assert fit_zoom(1, True, W, H, W, H) == 1.0                      # ein Tab: nie verkleinern
assert fit_zoom(2, True, (W - 2) / 2, H, W, H) == 0.5            # zwei nebeneinander: halbe Breite, halbe Größe
assert fit_zoom(4, True, (W - 2) / 2, (H - 2) / 2, W, H) == 0.5  # vier im Raster
assert fit_zoom(4, False, (W - 2) / 2, (H - 2) / 2, W, H) == 1.0 # ausgeschaltet: normale Größe
assert fit_zoom(4, True, 200, 120, 1600, 1000) == 0.3            # nie kleiner als 30 %
assert fit_zoom(2, True, 900, 820, 1280, 820) == 0.7             # Schritte von 5 %
assert fit_zoom(4, True, 0, 0, 0, 0) == 1.0                      # noch keine Größe bekannt

# 8. Mac und Windows rechnen dieselbe Regel (gleiche Grenzen und Schritte)
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
swift = open(os.path.join(ROOT, "app", "Rosetta.swift"), encoding="utf-8").read()
cs = open(os.path.join(ROOT, "windows", "app", "Rosetta.cs"), encoding="utf-8").read()
assert "func fitZoom(" in swift and "max(0.3, (z * 20 + 0.5).rounded(.down) / 20)" in swift
assert "static double FitZoom(" in cs and "Math.Max(0.3, Math.Floor(z * 20 + 0.5) / 20)" in cs

print("Ansicht: alle Prüfungen bestanden.")
