#!/usr/bin/env bash
# U7: install or update the GymTracker web build on the Pi (the server serves it from GT_WEB_DIR).
# Usage:  sudo bash deploy/update-web.sh               newest build from this repository's release page
#         sudo bash deploy/update-web.sh --file X.zip  a build copied here by hand
#         sudo bash deploy/update-web.sh --rollback    back to the previous build (one step)
#         --dry-run shows what it would do and changes nothing.
# Only the web directory changes. The database, sign-ins and settings are not touched, and the
# service keeps running (it reads the files on each request). The previous build is kept as
# <web dir>.old for one rollback.
set -euo pipefail

URL="https://github.com/maxSHPLmax/GymTracker/releases/download/android/gymtracker-web.zip"
ETC="${GT_ETC:-/etc/gymtracker}"   # GT_ETC is for dry-run tests only
FILE=""
ROLLBACK=0
DRY=0
while [ $# -gt 0 ]; do
  case "$1" in
    --file) FILE="${2:?--file needs a path}"; shift 2 ;;
    --rollback) ROLLBACK=1; shift ;;
    --dry-run) DRY=1; shift ;;
    *) echo "Unknown option: $1" >&2; exit 2 ;;
  esac
done

say() { echo "==> $*"; }
run() { if [ "$DRY" = 1 ]; then echo "    would run: $*"; else "$@"; fi; }

if [ "$DRY" = 0 ] && [ "$(id -u)" != 0 ]; then echo "Run as root (sudo)." >&2; exit 1; fi
command -v python3 >/dev/null || { echo "python3 is missing." >&2; exit 1; }

WEB="$(sed -n 's/^GT_WEB_DIR=//p' "$ETC/gymtracker.env" 2>/dev/null | tail -n 1 | tr -d '[:space:]' || true)"
if [ -z "$WEB" ]; then
  echo "GT_WEB_DIR is not set in $ETC/gymtracker.env. Run deploy/install.sh first (it sets it)." >&2
  exit 1
fi
case "$WEB" in /*) ;; *) echo "GT_WEB_DIR must be an absolute path: $WEB" >&2; exit 1 ;; esac
case "$WEB" in /|/etc|/usr|/var|/opt|/home|/root) echo "GT_WEB_DIR is not a safe place: $WEB" >&2; exit 1 ;; esac
OWNER=gymtracker
id "$OWNER" >/dev/null 2>&1 || OWNER=root

if [ "$ROLLBACK" = 1 ]; then
  [ -d "$WEB.old" ] || { echo "There is no previous build ($WEB.old) to go back to." >&2; exit 1; }
  say "Rollback: $WEB.old becomes the web build again"
  run rm -rf "$WEB.new"
  if [ -d "$WEB" ]; then run mv "$WEB" "$WEB.new"; fi
  run mv "$WEB.old" "$WEB"
  if [ "$DRY" = 1 ] || [ -d "$WEB.new" ]; then run mv "$WEB.new" "$WEB.old"; fi
  echo "Done. Installed: $(cat "$WEB/build.txt" 2>/dev/null || echo 'unknown build')"
  exit 0
fi

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
ZIP="$TMP/gymtracker-web.zip"
if [ -n "$FILE" ]; then
  [ -f "$FILE" ] || { echo "No such file: $FILE" >&2; exit 1; }
  say "Web build from $FILE"
  cp "$FILE" "$ZIP"
else
  command -v curl >/dev/null || { echo "curl is missing." >&2; exit 1; }
  say "Download $URL"
  if [ "$DRY" = 1 ]; then
    echo "    would run: curl -fsSL --proto =https --max-filesize 100M -o $ZIP $URL"
  else
    curl -fsSL --proto =https --tlsv1.2 --max-filesize 100000000 --retry 2 -o "$ZIP" "$URL" \
      || { echo "The download failed. Nothing was changed." >&2; exit 1; }
  fi
fi

say "Unpack to $WEB.new and check it"
if [ "$DRY" = 1 ] && [ -z "$FILE" ]; then
  echo "    would unpack and check the zip (no ../ or absolute names, index.html present)"
else
  run rm -rf "$WEB.new"
  # Python's zipfile instead of unzip (always on the Pi); every name is checked before anything is written.
  DEST="$WEB.new"; [ "$DRY" = 1 ] && DEST="$TMP/check"
  python3 - "$ZIP" "$DEST" <<'PY' || { echo "The web build is not valid. Nothing was changed." >&2; exit 1; }
import os, sys, zipfile
src, dest = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(src) as z:
    names = z.namelist()
    for n in names:
        parts = n.replace("\\", "/").split("/")
        if n.startswith("/") or ".." in parts or ":" in parts[0]:
            sys.exit("unsafe name in the zip: %r" % n)
    if "index.html" not in names:
        sys.exit("index.html is missing")
    if sum(i.file_size for i in z.infolist()) > 300 * 1024 * 1024:
        sys.exit("the build is too large")
    os.makedirs(dest, mode=0o755)
    z.extractall(dest)
PY
  if [ "$DRY" = 0 ]; then
    chown -R "$OWNER:$OWNER" "$WEB.new"
    find "$WEB.new" -type d -exec chmod 0755 {} + ; find "$WEB.new" -type f -exec chmod 0644 {} +
  fi
  echo "    build: $(cat "$DEST/build.txt" 2>/dev/null || echo 'no build.txt')"
fi

say "Swap in the new build (the previous one stays as $WEB.old)"
run rm -rf "$WEB.old"
if [ "$DRY" = 1 ] || [ -d "$WEB" ]; then run mv "$WEB" "$WEB.old"; fi
run mv "$WEB.new" "$WEB"

echo
echo "Done. Open the web address on your tailnet and reload. Back to the previous build: sudo bash $0 --rollback"
