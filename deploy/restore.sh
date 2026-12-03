#!/usr/bin/env bash
# Restore the database from a backup file: sudo bash deploy/restore.sh /path/to/backup.db
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "Run with sudo" >&2; exit 1; }
[ $# -eq 1 ] && [ -f "$1" ] || { echo "Usage: sudo bash deploy/restore.sh BACKUP_FILE" >&2; exit 2; }
set -a; . /etc/gymtracker/gymtracker.env; set +a
systemctl stop gymtracker.service
# Keep the current database aside, never delete it.
[ -f "$GYM_DB_PATH" ] && cp "$GYM_DB_PATH" "$GYM_DB_PATH.before-restore-$(date +%Y%m%d-%H%M%S)"
(cd /opt/gymtracker/server && python3 -m gymtracker_server restore "$1")
chown gymtracker:gymtracker "$GYM_DB_PATH"
systemctl start gymtracker.service
echo "Restored from $1. Run: sudo bash deploy/check.sh"
