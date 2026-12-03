#!/usr/bin/env bash
# Read-only status check on the Pi: code, service, database, backups. Changes nothing.
# Usage: sudo bash deploy/check.sh
# The output has no secrets (counts and versions only), so it can be pasted into the chat.
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(dirname "$HERE")"
APP=/opt/gymtracker
ETC="${GT_ETC:-/etc/gymtracker}"
if [ "$(id -u)" != 0 ]; then echo "Run as root (sudo)." >&2; exit 1; fi
env_value() { sed -n "s/^$1=//p" "$ETC/gymtracker.env" 2>/dev/null | tail -n 1 | tr -d '[:space:]'; }
DATA="$(env_value GT_DATA_DIR)"; DATA="${DATA:-/var/lib/gymtracker}"
BACKUP="$(env_value GT_BACKUP_DIR)"
PORT="$(env_value GT_PORT)"
DB="$DATA/gymtracker.sqlite3"

echo "== Code"
echo "checkout: $(git -C "$REPO" log --oneline -1 2>/dev/null || echo unknown)"
if diff -rq -x __pycache__ "$REPO/server" "$APP/server" >/dev/null 2>&1; then
  echo "installed code matches the checkout"
else
  echo "installed code DIFFERS from the checkout (run install.sh)"
fi
echo "python: $(python3 --version 2>&1)"

echo "== Service"
echo "active: $(systemctl is-active gymtracker 2>&1)"
echo "port: ${PORT:-not set}"
if [ -n "$PORT" ]; then
  echo "health: $(curl -s --max-time 5 "http://127.0.0.1:$PORT/api/health" 2>/dev/null || echo 'not reachable')"
fi

echo "== Web (U7)"
WEB="$(env_value GT_WEB_DIR)"
if [ -z "$WEB" ]; then
  echo "web: off (GT_WEB_DIR not set; run install.sh, then update-web.sh)"
elif [ ! -f "$WEB/index.html" ]; then
  echo "web: on, but no build in $WEB (run update-web.sh)"
else
  echo "web: on, $WEB"
  echo "build: $(head -n 1 "$WEB/build.txt" 2>/dev/null || echo unknown)"
  [ -d "$WEB.old" ] && echo "previous build kept for rollback: $(head -n 1 "$WEB.old/build.txt" 2>/dev/null || echo unknown)"
  if [ -n "$PORT" ]; then
    H="$(curl -s -D - -o /dev/null --max-time 5 "http://127.0.0.1:$PORT/" 2>/dev/null | tr -d '\r')"
    echo "page: $(echo "$H" | head -n 1)"
    if echo "$H" | grep -qi '^cross-origin-opener-policy: same-origin' && echo "$H" | grep -qi '^cross-origin-embedder-policy: credentialless'; then
      echo "headers: ok (browser database can run)"
    else
      echo "headers: MISSING (installed server code older than U7? run install.sh)"
    fi
  fi
fi

echo "== Database $DB"
if [ -f "$DB" ]; then
  sudo -u gymtracker python3 - "$DB" <<'PY'
import sqlite3, sys
c = sqlite3.connect("file:%s?mode=ro" % sys.argv[1], uri=True)
v = [r[0] for r in c.execute("SELECT version FROM schema_migrations ORDER BY version")]
print("schema version: %s" % (v[-1] if v else "none"))
print("accounts: %d" % c.execute("SELECT COUNT(*) FROM app_user").fetchone()[0])
tables = {r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type='table'")}
if "sync_row" in tables:
    print("synced rows: %d" % c.execute("SELECT COUNT(*) FROM sync_row").fetchone()[0])
print("integrity: %s" % c.execute("PRAGMA integrity_check").fetchone()[0])
PY
else
  echo "database not found"
fi

echo "== Backups"
if [ -n "$BACKUP" ] && [ -d "$BACKUP" ]; then
  echo "dir: $BACKUP"; ls -1t "$BACKUP"/gymtracker-*.sqlite3 2>/dev/null | head -3
else
  echo "backup dir not set or not mounted (GT_BACKUP_DIR='$BACKUP')"
fi
echo "timer: $(systemctl is-active gymtracker-backup.timer 2>&1)"

echo "== Journal (last 8 lines)"
journalctl -u gymtracker -n 8 --no-pager 2>&1 | cut -c1-200
