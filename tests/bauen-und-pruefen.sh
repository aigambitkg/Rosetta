#!/bin/sh
# Baut die Oberfläche neu und lässt alle automatischen Prüfungen laufen.
set -e
cd "$(dirname "$0")/.."
python3 web/quellen/build.py
cp web/quellen/rosetta-offline.html web/rosetta.html
python3 tests/datenordner_test.py
python3 tests/ansicht_test.py
python3 tests/mcp_probelauf_test.py
python3 tests/mcp_pruefung_test.py
# Claude-Erweiterung: server.js antwortet wie rosetta_mcp.py
python3 tests/mcp_gleichheit_test.py
# Tor C: gleiche Eingaben und Entscheidungen ergeben denselben Weg in Oberfläche und beiden MCP-Servern
python3 tests/wege_faelle.py
python3 tests/lebende_regeln_test.py
python3 -I tests/update_test.py
python3 -I tests/sso_test.py
python3 harness/einbauen.py --pruefen
# Eingangsprüfung: gemeinsame Fälle gegen alle Fassungen, die sich hier bauen lassen (Python immer; JS, C#, Swift wenn vorhanden)
python3 tests/harness/pruefung_faelle.py
python3 tests/tab_host_test.py
# Laufspur: dieselben Schritte gegen Python, C# und Swift (soweit hier vorhanden), Dateien Byte für Byte gleich
python3 tests/spur_faelle.py
# Plan mit Freigabe: dieselben Pläne und Schritte gegen Python, JavaScript, C# und Swift (soweit hier vorhanden), gleiche Urteile
python3 tests/plan_faelle.py
# Wissen: Suchkern in Python und JavaScript liefert dasselbe; Ordner-Regeln gleich in Python, C# und Swift (soweit hier vorhanden)
python3 tests/suche_faelle.py
python3 tests/wissen_faelle.py
# Eingebauter Leser (PDF, Office, Text) an selbst erzeugten Dateien, ohne Browser
node tests/lesen_test.js
# Tor 1 am echten Linux-Programm; überspringt sich selbst, wenn GTK oder ein Bildschirm fehlt.
GTK_PY=python3
for p in python3 /usr/bin/python3 /usr/bin/python3.12 /usr/bin/python3.11; do
  if "$p" -c "import gi" >/dev/null 2>&1; then GTK_PY="$p"; break; fi
done
if command -v xvfb-run >/dev/null 2>&1; then
  xvfb-run -a "$GTK_PY" tests/tab_grenze_test.py
  xvfb-run -a "$GTK_PY" tests/laufspur_test.py
  xvfb-run -a "$GTK_PY" tests/plan_test.py
  xvfb-run -a "$GTK_PY" tests/wege_test.py
  xvfb-run -a "$GTK_PY" tests/claude_test.py
  xvfb-run -a "$GTK_PY" tests/wissen_test.py
else
  "$GTK_PY" tests/tab_grenze_test.py
  "$GTK_PY" tests/laufspur_test.py
  "$GTK_PY" tests/plan_test.py
  "$GTK_PY" tests/wege_test.py
  "$GTK_PY" tests/claude_test.py
  "$GTK_PY" tests/wissen_test.py
fi
python3 tests/host_texte_test.py
node tests/alle.js "$@"
