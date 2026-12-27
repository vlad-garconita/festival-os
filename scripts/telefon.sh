#!/bin/bash
# Aduce schimbările colegilor și pune aplicația nouă pe iPhone-ul legat prin cablu.
#   npm run telefon        date demo, doar pe telefon
#   npm run telefon:real   baza reală din .env.local
# Contul Apple și telefonul se citesc din Xcode; nimic personal nu se scrie în repo.
set -euo pipefail
cd "$(dirname "$0")/.."
mode="${1:-demo}"
log="$(mktemp -t festival-os-telefon)"
stop() { echo "✗ $1" >&2; exit 1; }

[ -z "$(git status --porcelain)" ] || stop "Ai schimbări nesalvate. Fă întâi commit."
echo "1/4 Aduc schimbările de pe main…"
git pull --no-rebase --no-edit origin main || stop "Conflict la merge. Rezolvă-l (sau: git merge --abort), apoi rulează din nou."

phone="$(xcrun xcdevice list 2>/dev/null | python3 -c '
import json, sys
found = [d["identifier"] for d in json.load(sys.stdin) if d.get("platform") == "com.apple.platform.iphoneos" and not d.get("simulator") and d.get("available")]
print(found[0] if found else "")')"
[ -n "$phone" ] || stop "Nu văd iPhone-ul. Leagă-l prin cablu, deblochează-l și apasă Trust."
team="${APPLE_TEAM_ID:-$(defaults read com.apple.dt.Xcode IDEProvisioningTeamByIdentifier 2>/dev/null | sed -nE 's/.*teamID = "?([A-Z0-9]{10})"?;.*/\1/p' | head -1)}"
[ -n "$team" ] || stop "Adaugă Apple ID-ul în Xcode → Settings → Accounts."

echo "2/4 Pregătesc aplicația ($mode)…"
npm install --no-audit --no-fund >"$log" 2>&1 || stop "npm install a eșuat. Detalii: $log"
if [ "$mode" = "real" ]; then build="ios:build"; else build="ios:demo"; fi
npm run "$build" >"$log" 2>&1 || stop "Build-ul a eșuat. Detalii: $log"

echo "3/4 Compilez pentru iPhone…"
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Debug -destination "id=$phone" \
  -derivedDataPath ios/DerivedData -allowProvisioningUpdates DEVELOPMENT_TEAM="$team" CODE_SIGN_STYLE=Automatic build >"$log" 2>&1 \
  || stop "Compilarea a eșuat. Detalii: $log"

echo "4/4 Instalez pe telefon…"
app="ios/DerivedData/Build/Products/Debug-iphoneos/App.app"
xcrun devicectl device install app --device "$phone" "$app" >"$log" 2>&1 || stop "Instalarea a eșuat. Detalii: $log"
until="$(security cms -D -i "$app/embedded.mobileprovision" 2>/dev/null | plutil -extract ExpirationDate raw - || true)"
echo "✓ Gata. Deschide FESTIVAL OS pe telefon. Expiră: ${until:-în 7 zile}"
