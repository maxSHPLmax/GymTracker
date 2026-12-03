#!/usr/bin/env bash
# Install or update the GymTracker server on the Pi. Run from the repository: sudo bash deploy/install.sh [--backup-dir DIR]
set -euo pipefail

BACKUP_DIR=""
while [ $# -gt 0 ]; do
  case "$1" in
    --backup-dir) BACKUP_DIR="$2"; shift 2 ;;
    *) echo "Unknown argument: $1" >&2; exit 2 ;;
  esac
done
[ "$(id -u)" -eq 0 ] || { echo "Run with sudo" >&2; exit 1; }
command -v python3 >/dev/null || { echo "python3 is required" >&2; exit 1; }
python3 -c 'import sys; sys.exit(0 if sys.version_info >= (3, 11) else 1)' || { echo "Python 3.11 or newer is required" >&2; exit 1; }

SRC="$(cd "$(dirname "$0")/.." && pwd)"
DEST=/opt/gymtracker

id gymtracker >/dev/null 2>&1 || useradd --system --home /var/lib/gymtracker --shell /usr/sbin/nologin gymtracker
install -d -o gymtracker -g gymtracker -m 750 /var/lib/gymtracker
install -d -m 755 "$DEST" /etc/gymtracker

# Copy only what the service needs (server code and deploy scripts), replacing the previous copy.
rm -rf "$DEST/server" "$DEST/deploy"
cp -r "$SRC/server" "$SRC/deploy" "$DEST/"
find "$DEST" -name __pycache__ -prune -exec rm -rf {} +
chmod +x "$DEST"/deploy/*.sh

if [ ! -f /etc/gymtracker/gymtracker.env ]; then
  cp "$SRC/deploy/gymtracker.env.example" /etc/gymtracker/gymtracker.env
  echo "Created /etc/gymtracker/gymtracker.env"
fi
if [ -n "$BACKUP_DIR" ]; then
  sed -i "s|^GYM_BACKUP_DIR=.*|GYM_BACKUP_DIR=$BACKUP_DIR|" /etc/gymtracker/gymtracker.env
fi
BDIR="$(grep '^GYM_BACKUP_DIR=' /etc/gymtracker/gymtracker.env | cut -d= -f2-)"
install -d -o gymtracker -g gymtracker -m 750 "$BDIR"
chmod 640 /etc/gymtracker/gymtracker.env
chgrp gymtracker /etc/gymtracker/gymtracker.env

cp "$SRC"/deploy/gymtracker.service "$SRC"/deploy/gymtracker-backup.service "$SRC"/deploy/gymtracker-backup.timer /etc/systemd/system/
# Apply migrations before the service starts (a backup is taken first if a database exists).
if [ -f /var/lib/gymtracker/gymtracker.db ]; then
  sudo -u gymtracker bash -c "set -a; . /etc/gymtracker/gymtracker.env; set +a; cd $DEST/server && python3 -m gymtracker_server backup \$GYM_BACKUP_DIR/before-update-\$(date +%Y%m%d-%H%M%S).db"
fi
sudo -u gymtracker bash -c "set -a; . /etc/gymtracker/gymtracker.env; set +a; cd $DEST/server && python3 -m gymtracker_server check"

systemctl daemon-reload
systemctl enable --now gymtracker.service gymtracker-backup.timer
systemctl restart gymtracker.service
echo "Installed. Create the first user once:  sudo -u gymtracker bash -c 'set -a; . /etc/gymtracker/gymtracker.env; set +a; cd /opt/gymtracker/server && python3 -m gymtracker_server create-user YOURNAME'"
echo "Then run: sudo bash deploy/check.sh"
