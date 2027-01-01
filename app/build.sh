#!/bin/bash
# Baut die Mac-App "Rosetta" aus diesem Repo und legt sie unter ~/Applications ab.
# Aufruf:  bash app/build.sh
set -e
REPO="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$REPO/build/Rosetta.app"

if ! xcrun --find swiftc >/dev/null 2>&1; then
  echo "Es fehlen Apples kostenlose Entwicklerwerkzeuge. Ein Installationsfenster öffnet sich."
  echo "Danach diesen Befehl einfach noch einmal ausführen."
  xcode-select --install >/dev/null 2>&1 || true
  exit 1
fi

echo "Rosetta wird gebaut …"
rm -rf "$OUT"
mkdir -p "$OUT/Contents/MacOS" "$OUT/Contents/Resources"
xcrun swiftc -O -swift-version 5 -parse-as-library "$REPO/app/Rosetta.swift" "$REPO/app/Update.swift" "$REPO/app/Sso.swift" "$REPO/app/Claude.swift" "$REPO/app/Pruefung.swift" "$REPO/app/Plan.swift" "$REPO/app/Spur.swift" "$REPO/app/Laufspur.swift" "$REPO/app/PlanLauf.swift" "$REPO/app/Wissen.swift" "$REPO/app/WissenFenster.swift" -o "$OUT/Contents/MacOS/Rosetta" -framework Cocoa -framework WebKit -framework Security -framework PDFKit
cp "$REPO/app/Info.plist" "$OUT/Contents/Info.plist"
cp "$REPO/app/AppIcon.icns" "$OUT/Contents/Resources/AppIcon.icns"
cp "$REPO/web/rosetta.html" "$OUT/Contents/Resources/rosetta.html"
printf '%s' "$REPO" > "$OUT/Contents/Resources/repo-path.txt"
printf 'APPL????' > "$OUT/Contents/PkgInfo"
mkdir -p "$OUT/Contents/Resources/mcp" && python3 "$REPO/mcp/bauen.py" "$OUT/Contents/Resources/mcp/Rosetta.mcpb"
codesign --force --deep --sign - "$OUT" >/dev/null 2>&1 || true

# Von Hand eingerichtete KI-Programme (MCP): richtige Pfade zu Server und Datenordner
DATA="$(defaults read local.rosetta.app dataPath 2>/dev/null || echo "$REPO/daten")"
cat > "$REPO/mcp/mcp-konfiguration.json" <<JSON
{
  "mcpServers": {
    "rosetta": {
      "command": "/usr/bin/python3",
      "args": ["$REPO/mcp/rosetta_mcp.py", "--daten", "$DATA"]
    }
  }
}
JSON

pkill -x Rosetta >/dev/null 2>&1 || true
mkdir -p "$HOME/Applications"
rm -rf "$HOME/Applications/Rosetta.app"
cp -R "$OUT" "$HOME/Applications/"
echo "Fertig: ~/Applications/Rosetta.app"
open "$HOME/Applications/Rosetta.app"
