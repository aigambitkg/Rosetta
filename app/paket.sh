#!/bin/bash
# Baut die verteilbare Mac-App: build/Rosetta.dmg (App mit eingebauter Seite und Startdaten).
# Aufruf:  bash app/paket.sh
#
# Ohne Signatur (Stand jetzt): Beim ersten Öffnen warnt macOS. Rechtsklick auf Rosetta > "Öffnen" hilft,
# ab macOS 15: Systemeinstellungen > Datenschutz & Sicherheit > "Dennoch öffnen".
# Später mit Apple-Entwicklerkonto (99 USD/Jahr) einfach diese Variablen setzen, dann wird signiert und beglaubigt:
#   ROSETTA_SIGN_ID="Developer ID Application: Firma (TEAMID)"
#   ROSETTA_NOTARY_PROFILE="rosetta"   (vorher einmal: xcrun notarytool store-credentials rosetta ...)
set -e
REPO="$(cd "$(dirname "$0")/.." && pwd)"
BUILD="$REPO/build/mac"
APP="$BUILD/Rosetta.app"
VERSION="$(sed -n 's/.*COCKPIT_VERSION *= *"\([^"]*\)".*/\1/p' "$REPO/web/quellen/app.js" | head -1)"
VERSION="$(printf %s "${VERSION:-1.0}" | tr - .)"

if ! xcrun --find swiftc >/dev/null 2>&1; then
  echo "Es fehlen Apples kostenlose Entwicklerwerkzeuge. Ein Installationsfenster öffnet sich."
  xcode-select --install >/dev/null 2>&1 || true
  exit 1
fi

echo "Rosetta $VERSION wird gebaut …"
python3 "$REPO/web/quellen/build.py" >/dev/null
cp "$REPO/web/quellen/rosetta-offline.html" "$REPO/web/rosetta.html"
rm -rf "$BUILD"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
# eine App für Apple-Chips und Intel-Macs
xcrun swiftc -O -swift-version 5 -parse-as-library -target arm64-apple-macos13 "$REPO/app/Rosetta.swift" "$REPO/app/Update.swift" "$REPO/app/Sso.swift" "$REPO/app/Claude.swift" "$REPO/app/Pruefung.swift" "$REPO/app/Plan.swift" "$REPO/app/Spur.swift" "$REPO/app/Laufspur.swift" "$REPO/app/PlanLauf.swift" "$REPO/app/Wissen.swift" "$REPO/app/WissenFenster.swift" -o "$BUILD/Rosetta-arm64" -framework Cocoa -framework WebKit -framework Security -framework PDFKit
xcrun swiftc -O -swift-version 5 -parse-as-library -target x86_64-apple-macos13 "$REPO/app/Rosetta.swift" "$REPO/app/Update.swift" "$REPO/app/Sso.swift" "$REPO/app/Claude.swift" "$REPO/app/Pruefung.swift" "$REPO/app/Plan.swift" "$REPO/app/Spur.swift" "$REPO/app/Laufspur.swift" "$REPO/app/PlanLauf.swift" "$REPO/app/Wissen.swift" "$REPO/app/WissenFenster.swift" -o "$BUILD/Rosetta-x86_64" -framework Cocoa -framework WebKit -framework Security -framework PDFKit
lipo -create "$BUILD/Rosetta-arm64" "$BUILD/Rosetta-x86_64" -output "$APP/Contents/MacOS/Rosetta"
rm -f "$BUILD/Rosetta-arm64" "$BUILD/Rosetta-x86_64"
sed -e "s#<key>CFBundleVersion</key><string>[^<]*</string>#<key>CFBundleVersion</key><string>$VERSION</string>#" \
    -e "s#<key>CFBundleShortVersionString</key><string>[^<]*</string>#<key>CFBundleShortVersionString</key><string>$VERSION</string>#" \
    -e "s#<key>LSMinimumSystemVersion</key><string>[^<]*</string>#<key>LSMinimumSystemVersion</key><string>13.0</string>#" \
    "$REPO/app/Info.plist" > "$APP/Contents/Info.plist"
cp "$REPO/app/AppIcon.icns" "$APP/Contents/Resources/AppIcon.icns"
cp "$REPO/web/rosetta.html" "$APP/Contents/Resources/rosetta.html"
printf 'Rosetta %s\n' "$VERSION" > "$APP/Contents/Resources/standalone.txt"
printf 'APPL????' > "$APP/Contents/PkgInfo"
# Startdaten (ohne persönliche Dateien)
for sub in tools vorlagen prompts schnellzugriffe einstellungen ablaeufe; do
  mkdir -p "$APP/Contents/Resources/daten/$sub"
  for f in "$REPO/daten/$sub"/*; do
    [ -f "$f" ] || continue
    case "$(basename "$f")" in
      meine-angaben.json|nutzung.json|mcp-protokoll.jsonl|start.json|team.json|team-schluessel.json|protokoll-schluessel.json|team-stand.json|ki.json|ki-protokoll.jsonl) continue ;;
    esac
    cp "$f" "$APP/Contents/Resources/daten/$sub/"
  done
done
mkdir -p "$APP/Contents/Resources/mcp" && cp "$REPO/mcp/rosetta_mcp.py" "$APP/Contents/Resources/mcp/"
python3 "$REPO/mcp/bauen.py" "$APP/Contents/Resources/mcp/Rosetta.mcpb"

if [ -n "$ROSETTA_SIGN_ID" ]; then
  echo "Signiere mit: $ROSETTA_SIGN_ID"
  codesign --force --deep --options runtime --timestamp --sign "$ROSETTA_SIGN_ID" "$APP"
else
  codesign --force --deep --sign - "$APP" >/dev/null 2>&1 || true
fi

DMG="$REPO/build/Rosetta.dmg"
STAGE="$BUILD/dmg"
mkdir -p "$STAGE" && cp -R "$APP" "$STAGE/" && ln -s /Applications "$STAGE/Programme"
rm -f "$DMG"
hdiutil create -volname "Rosetta" -srcfolder "$STAGE" -ov -format UDZO "$DMG" >/dev/null
rm -rf "$STAGE"

if [ -n "$ROSETTA_SIGN_ID" ]; then
  codesign --force --sign "$ROSETTA_SIGN_ID" "$DMG"
  if [ -n "$ROSETTA_NOTARY_PROFILE" ]; then
    echo "Beglaubigung bei Apple läuft (dauert ein paar Minuten) …"
    xcrun notarytool submit "$DMG" --keychain-profile "$ROSETTA_NOTARY_PROFILE" --wait
    xcrun stapler staple "$DMG"
  fi
fi
echo "Fertig: $DMG"
