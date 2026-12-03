#!/bin/sh
# Baut die Oberfläche neu und lässt alle automatischen Prüfungen laufen.
set -e
cd "$(dirname "$0")/.."
python3 web/quellen/build.py
cp web/quellen/rosetta-offline.html web/rosetta.html
node tests/alle.js "$@"
