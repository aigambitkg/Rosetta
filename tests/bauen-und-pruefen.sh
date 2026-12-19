#!/bin/sh
# Baut die Oberfläche neu und lässt alle automatischen Prüfungen laufen.
set -e
cd "$(dirname "$0")/.."
python3 web/quellen/build.py
cp web/quellen/rosetta-offline.html web/rosetta.html
python3 tests/datenordner_test.py
python3 tests/ansicht_test.py
python3 tests/mcp_probelauf_test.py
python3 tests/lebende_regeln_test.py
python3 -I tests/update_test.py
python3 -I tests/sso_test.py
python3 tests/tab_host_test.py
python3 tests/host_texte_test.py
node tests/alle.js "$@"
