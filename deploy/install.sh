#!/usr/bin/env bash
# Install or update the GymTracker server on the Raspberry Pi (Debian with systemd, Python 3.11+).
# First install:  sudo bash deploy/install.sh --port PORT [--backup-dir /mnt/backup]
# Update:         sudo bash deploy/install.sh           (keeps the data and the settings file)
# --dry-run shows what it would do and changes nothing.
set -euo pipefail

BACKUP_DIR=""
PORT=""
DRY=0
START=1
while [ $# -gt 0 ]; do
  case "$1" in
    --backup-dir) BACKUP_DIR="${2:?--backup-dir needs a path}"; shift 2 ;;
    --port) PORT="${2:?--port needs a number}"; shift 2 ;;
    --dry-run) DRY=1; shift ;;
    --no-start) START=0; shift ;;
    *) echo "Unknown option: $1" >&2; exit 2 ;;
  esac
done

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(dirname "$HERE")"
APP=/opt/gymtracker
DATA=/var/lib/gymtracker
ETC="${GT_ETC:-/etc/gymtracker}"   # GT_ETC is for dry-run tests only
UNITS=/etc/systemd/system

say() { echo "==> $*"; }
run() { if [ "$DRY" = 1 ]; then echo "    would run: $*"; else "$@"; fi; }

if [ "$DRY" = 0 ] && [ "$(id -u)" != 0 ]; then echo "Run as root (sudo)." >&2; exit 1; fi
command -v python3 >/dev/null || { echo "python3 is missing." >&2; exit 1; }
python3 -c 'import sys; sys.exit(0 if sys.version_info >= (3, 11) else 1)' \
  || { echo "Python 3.11 or newer is needed. Found: $(python3 --version 2>&1)" >&2; exit 1; }
[ -d "$REPO/server/gymtracker" ] || { echo "Run this from a GymTracker checkout." >&2; exit 1; }
if [ -n "$PORT" ]; then
  case "$PORT" in *[!0-9]*) echo "--port must be a number." >&2; exit 2 ;; esac
  if command -v ss >/dev/null && ss -ltn "( sport = :$PORT )" | grep -q LISTEN; then
    echo "Port $PORT is in use on this machine. Choose a free one (ss -ltn lists the used ports)." >&2; exit 1
  fi
fi
if [ ! -f "$ETC/gymtracker.env" ] && [ -z "$PORT" ]; then
  echo "First install: give a free port with --port (there is no default)." >&2; exit 2
fi

say "Service user"
if ! id gymtracker >/dev/null 2>&1; then
  run useradd --system --home-dir "$DATA" --shell /usr/sbin/nologin gymtracker
fi

say "Data directory $DATA (private)"
run install -d -m 0700 -o gymtracker -g gymtracker "$DATA"

DBFILE="$DATA/gymtracker.sqlite3"
if [ -f "$DBFILE" ]; then
  say "Snapshot before the update"
  SNAP="$DATA/pre-update-$(date -u +%Y%m%dT%H%M%SZ).sqlite3"
  if [ "$DRY" = 1 ]; then
    echo "    would run: online copy of $DBFILE to $SNAP (keeps the newest 3)"
  else
    sudo -u gymtracker python3 - "$DBFILE" "$SNAP" <<'PY' || { echo "The snapshot failed. Nothing was changed." >&2; exit 1; }
import sqlite3, sys
s = sqlite3.connect("file:%s?mode=ro" % sys.argv[1], uri=True)
d = sqlite3.connect(sys.argv[2]); s.backup(d); d.close(); s.close()
PY
    chmod 0600 "$SNAP"
    echo "    snapshot: $SNAP"
    ls -1t "$DATA"/pre-update-*.sqlite3 2>/dev/null | tail -n +4 | while read -r old; do rm -f "$old"; done
  fi
fi

say "Code to $APP"
run install -d -m 0755 "$APP"
run rm -rf "$APP/server.new" "$APP/server.old"
run cp -r "$REPO/server" "$APP/server.new"
run find "$APP/server.new" -name __pycache__ -type d -prune -exec rm -rf {} +
run chown -R root:root "$APP/server.new"
if [ "$DRY" = 1 ] || [ -e "$APP/server" ]; then run mv "$APP/server" "$APP/server.old"; fi
run mv "$APP/server.new" "$APP/server"

say "Settings $ETC/gymtracker.env"
run install -d -m 0750 -o root -g gymtracker "$ETC"
if [ -f "$ETC/gymtracker.env" ]; then
  echo "    keeping the existing file"
  if ! grep -q '^GT_WEB_DIR=' "$ETC/gymtracker.env"; then
    echo "    adding GT_WEB_DIR=$DATA/web (U7 web version)"
    if [ "$DRY" = 1 ]; then
      echo "    would append: GT_WEB_DIR=$DATA/web"
    else
      {
        echo
        echo "# U7: the web build served at the same address (deploy/update-web.sh fills it). Empty: no web."
        echo "GT_WEB_DIR=$DATA/web"
      } >> "$ETC/gymtracker.env"
    fi
  fi
else
  run install -m 0640 -o root -g gymtracker "$HERE/gymtracker.env.example" "$ETC/gymtracker.env"
  run sed -i "s/^GT_PORT=.*/GT_PORT=$PORT/" "$ETC/gymtracker.env"
  [ -n "$BACKUP_DIR" ] && run sed -i "s|^GT_BACKUP_DIR=.*|GT_BACKUP_DIR=$BACKUP_DIR|" "$ETC/gymtracker.env"
fi

say "Web directory $DATA/web (U7; deploy/update-web.sh puts the web build here)"
run install -d -m 0755 -o gymtracker -g gymtracker "$DATA/web"

say "Database migrations"
run sudo -u gymtracker env PYTHONPATH="$APP/server" GT_DATA_DIR="$DATA" python3 -m gymtracker migrate

say "systemd units"
for f in gymtracker.service gymtracker-backup.service gymtracker-backup.timer; do
  run install -m 0644 "$HERE/$f" "$UNITS/$f"
done
if [ -n "$BACKUP_DIR" ]; then
  run install -d -m 0755 "$UNITS/gymtracker-backup.service.d"
  if [ "$DRY" = 1 ]; then
    echo "    would write: $UNITS/gymtracker-backup.service.d/backup-dir.conf (ReadWritePaths=-$BACKUP_DIR)"
  else
    printf '[Service]\nReadWritePaths=-%s\n' "$BACKUP_DIR" > "$UNITS/gymtracker-backup.service.d/backup-dir.conf"
  fi
fi
run systemctl daemon-reload

HAS_USER=0
if [ "$DRY" = 0 ] && [ -f "$DBFILE" ]; then
  HAS_USER=$(sudo -u gymtracker python3 -c "import sqlite3,sys; print(sqlite3.connect(sys.argv[1]).execute('SELECT COUNT(*) FROM app_user').fetchone()[0])" "$DBFILE")
fi

if [ "$START" = 1 ] && [ "$HAS_USER" != 0 ]; then
  say "Start"
  run systemctl enable gymtracker.service
  if ! run systemctl restart gymtracker.service; then
    echo "The service did not start. To go back to the previous code:" >&2
    echo "  sudo rm -rf $APP/server && sudo mv $APP/server.old $APP/server && sudo systemctl restart gymtracker" >&2
    exit 1
  fi
  [ -n "$BACKUP_DIR" ] && run systemctl enable --now gymtracker-backup.timer
fi
run rm -rf "$APP/server.old"

EFFPORT=$(sed -n 's/^GT_PORT=//p' "$ETC/gymtracker.env" 2>/dev/null | tail -n 1 | tr -d '[:space:]' || true)
EFFPORT=${EFFPORT:-$PORT}
cat <<MSG

Done. The service listens on 127.0.0.1:$EFFPORT on the Pi.
MSG
if [ "$HAS_USER" = 0 ]; then
cat <<MSG
Next (first install):
  1. Create the one account (asks for the password, nothing is echoed):
       sudo -u gymtracker env PYTHONPATH=$APP/server GT_DATA_DIR=$DATA python3 -m gymtracker setup
  2. Start:  sudo systemctl enable --now gymtracker
     Daily backup (needs --backup-dir):  sudo systemctl enable --now gymtracker-backup.timer
  3. Publish on your tailnet only, for example:  sudo tailscale serve --bg --https=<free https port> $EFFPORT
     (check first with: tailscale serve status, so another app's address is not replaced)
  4. Web version:  sudo bash $HERE/update-web.sh
  5. Check:  sudo bash $HERE/check.sh
MSG
else
  echo "Web version (new or newer build):  sudo bash $HERE/update-web.sh"
  echo "Check:  sudo bash $HERE/check.sh"
fi
