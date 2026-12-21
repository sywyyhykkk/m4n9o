#!/usr/bin/env bash
# Run the built app against an isolated, temporary scoreboard.
set -euo pipefail
work=$(mktemp -d)
cleanup() {
  if [[ -n ${web_pid:-} ]]; then kill "$web_pid" 2>/dev/null || true; fi
  if [[ -n ${api_pid:-} ]]; then kill "$api_pid" 2>/dev/null || true; fi
  wait 2>/dev/null || true
  rm -rf "$work"
}
trap cleanup EXIT
export STATE_DIRECTORY="$work"
export CLIPBOARD_SERVICE_TOKEN="local-smoke-test"
export CLIPBOARD_SERVICE_PORT=18765
export NUXT_CLIPBOARD_SERVICE_TOKEN="$CLIPBOARD_SERVICE_TOKEN"
export NUXT_CLIPBOARD_SERVICE_URL="http://127.0.0.1:$CLIPBOARD_SERVICE_PORT"
export NITRO_HOST=127.0.0.1 NITRO_PORT=13000
base="http://$NITRO_HOST:$NITRO_PORT"

python3 deploy/clipboard-service.py &
api_pid=$!
node .output/server/index.mjs &
web_pid=$!
curl --fail --silent --retry 8 --retry-connrefused --retry-delay 1 \
  "$base/project/sunset-crossing" -o "$work/game.html"
kill -0 "$api_pid" "$web_pid"
curl -fsS "$base/m4n9o-release.txt" | grep -Fxq "$GITHUB_SHA"
curl -fsS "$base/uigly-release.txt" -o "$work/uigly-release.txt"
cmp "$work/uigly-release.txt" public/uigly-release.txt
grep -Eq '^[0-9a-f]{40}$' "$work/uigly-release.txt"
curl -fsS "$base/api/uigly" | python3 -c '
import json, sys
templates = json.load(sys.stdin)
assert templates and all("/blob/" + sys.argv[1] + "/" in t["sourceUrl"] for t in templates)
' "$(cat "$work/uigly-release.txt")"
grep -q 'Sunset Crossing' "$work/game.html"
grep -q '/manifest.webmanifest' "$work/game.html"
curl -fsS "$base/manifest.webmanifest" -o "$work/manifest.json"
python3 - "$work/manifest.json" <<'PY'
import json, sys
from pathlib import Path

manifest = json.loads(Path(sys.argv[1]).read_text())
assert manifest["start_url"] == "/c"
assert {icon["src"] for icon in manifest["icons"]} == {
    "/icons/icon-192.png", "/icons/icon-512.png", "/icons/icon-maskable-512.png"
}
PY
for icon in apple-touch-icon.png icons/icon-192.png icons/icon-512.png icons/icon-maskable-512.png; do
  curl -fsS "$base/$icon" -o "$work/icon.png"
  cmp "$work/icon.png" "public/$icon"
done
curl -fsS "$base/api/crossing/scores?season=classic" | python3 -c 'import json,sys; assert json.load(sys.stdin) == []'
curl -fsS "$base/api/crossing/scores" | python3 -c 'import json,sys; assert json.load(sys.stdin) == []'
curl -fsS "$base/api/crossing/start" -H 'Content-Type: application/json' -d '{"name":"CI"}' |
  python3 -c 'import json,sys; assert json.load(sys.stdin)["signature"]'
curl -fsS "$base/project/ridt" -o "$work/ridt.html"
grep -q 'RIDT' "$work/ridt.html"
ridt() {
  curl -fsS "$base/api/ridt" -H "Origin: $base" -H 'X-RIDT: 1' -H 'Content-Type: application/json' -d "$1"
}
ridt '{"action":"view"}' | python3 -c '
import json, sys
data = json.load(sys.stdin)
assert len(data["hotels"]) == 13 and len(data["reviews"]) > 1300
assert all(r["sample"] for r in data["reviews"]) and not data["member"]
'
ridt '{"action":"review","preview":true,"hotel":"Hotel Flora","content":"Excellent!"}' |
  python3 -c 'import json,sys; assert json.load(sys.stdin)["preview"]["rating"] == 50'
for photo in bg2 hotel{A..M}; do
  curl -fsS "$base/ridt/$photo.jpg" -o "$work/$photo.jpg"
  cmp "$work/$photo.jpg" "public/ridt/$photo.jpg"
done
