#!/usr/bin/env bash
# Online backup of the database into GYM_BACKUP_DIR, keeping the newest GYM_BACKUP_KEEP files.
set -euo pipefail
[ -f /etc/gymtracker/gymtracker.env ] && { set -a; . /etc/gymtracker/gymtracker.env; set +a; }
: "${GYM_DB_PATH:?}" "${GYM_BACKUP_DIR:?}"
KEEP="${GYM_BACKUP_KEEP:-14}"
cd "$(dirname "$0")/../server"
python3 -m gymtracker_server backup "$GYM_BACKUP_DIR/gymtracker-$(date +%Y%m%d-%H%M%S).db"
ls -1t "$GYM_BACKUP_DIR"/gymtracker-*.db 2>/dev/null | tail -n +"$((KEEP + 1))" | xargs -r rm -f
