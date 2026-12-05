#!/bin/bash
# Baut aus der verteilbaren Mac-App ein Installationspaket für die zentrale Verteilung (Jamf, Intune, Kandji …):
# build/Rosetta.pkg installiert Rosetta.app nach /Applications. Vorher: bash app/paket.sh
# Aufruf:  bash app/pkg.sh
#
# Ohne Signatur lässt sich das Paket nur über ein MDM verteilen, das unsignierte Pakete annimmt, oder von Hand mit
# Rechtsklick > Öffnen. Für den normalen Weg diese Variablen setzen (Apple-Entwicklerkonto):
#   ROSETTA_PKG_SIGN_ID="Developer ID Installer: Firma (TEAMID)"
#   ROSETTA_NOTARY_PROFILE="rosetta"   (vorher einmal: xcrun notarytool store-credentials rosetta ...)
set -e
REPO="$(cd "$(dirname "$0")/.." && pwd)"
APP="$REPO/build/mac/Rosetta.app"
PKG="$REPO/build/Rosetta.pkg"
if [ ! -d "$APP" ]; then
  echo "Die App fehlt. Bitte zuerst: bash app/paket.sh"
  exit 1
fi
VERSION="$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$APP/Contents/Info.plist")"
STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT
mkdir -p "$STAGE/root/Applications"
cp -R "$APP" "$STAGE/root/Applications/"
# Die App soll immer in /Applications landen, auch wenn schon eine Kopie woanders liegt
pkgbuild --analyze --root "$STAGE/root" "$STAGE/komponenten.plist" >/dev/null
/usr/libexec/PlistBuddy -c 'Set :0:BundleIsRelocatable false' "$STAGE/komponenten.plist"
rm -f "$PKG"
pkgbuild --root "$STAGE/root" --component-plist "$STAGE/komponenten.plist" --install-location / \
  --identifier local.rosetta.app --version "$VERSION" "$STAGE/Rosetta-unsigniert.pkg" >/dev/null
if [ -n "$ROSETTA_PKG_SIGN_ID" ]; then
  echo "Signiere mit: $ROSETTA_PKG_SIGN_ID"
  productsign --sign "$ROSETTA_PKG_SIGN_ID" --timestamp "$STAGE/Rosetta-unsigniert.pkg" "$PKG"
  if [ -n "$ROSETTA_NOTARY_PROFILE" ]; then
    echo "Beglaubigung bei Apple läuft (dauert ein paar Minuten) …"
    xcrun notarytool submit "$PKG" --keychain-profile "$ROSETTA_NOTARY_PROFILE" --wait
    xcrun stapler staple "$PKG"
  fi
else
  cp "$STAGE/Rosetta-unsigniert.pkg" "$PKG"
  echo "Hinweis: Das Paket ist nicht signiert (ROSETTA_PKG_SIGN_ID fehlt)."
fi
echo "Fertig: $PKG (Version $VERSION)"
