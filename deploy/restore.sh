#!/usr/bin/env bash
# Restore the server database from a backup file. Stops the service; the old database is kept next to it.
# Usage: sudo bash deploy/restore.sh /mnt/backup/gymtracker-YYYYMMDDTHHMMSS....sqlite3 [--dry-run]
# On a fresh Pi run install.sh --port PORT --no-start first, then this script.
set -euo pipefail
FILE="${1:?Usage: restore.sh BACKUP_FILE [--dry-run]}"
DRY=0; [ "${2:-}" = "--dry-run" ] && DRY=1
run() { if [ "$DRY" = 1 ]; then echo "would run: $*"; else "$@"; fi; }
if [ "$DRY" = 0 ] && [ "$(id -u)" != 0 ]; then echo "Run as root (sudo)." >&2; exit 1; fi
[ -f "$FILE" ] || { echo "Backup not found: $FILE" >&2; exit 1; }
# The service user must be able to read the file.
run install -m 0600 -o gymtracker -g gymtracker "$FILE" /var/lib/gymtracker/restore-source.sqlite3
run systemctl stop gymtracker || true
run sudo -u gymtracker env PYTHONPATH=/opt/gymtracker/server GT_DATA_DIR=/var/lib/gymtracker \
  python3 -m gymtracker.backup restore /var/lib/gymtracker/restore-source.sqlite3 --force
run rm -f /var/lib/gymtracker/restore-source.sqlite3
run systemctl enable --now gymtracker
echo "Restored. Check: sudo bash $(dirname "$0")/check.sh"
