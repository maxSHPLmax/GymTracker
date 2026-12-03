#!/usr/bin/env bash
# Post-install check: service, health endpoint, schema, backup timer.
set -uo pipefail
fail=0
ok() { echo "ok   $1"; }
bad() { echo "FAIL $1"; fail=1; }
[ -f /etc/gymtracker/gymtracker.env ] && { set -a; . /etc/gymtracker/gymtracker.env; set +a; }
PORT="${GYM_PORT:-8765}"

systemctl is-active --quiet gymtracker.service && ok "service is running" || bad "service is not running"
systemctl is-enabled --quiet gymtracker-backup.timer && ok "backup timer is enabled" || bad "backup timer is not enabled"
if curl -fsS "http://127.0.0.1:$PORT/api/health" | grep -q '"status": "ok"'; then ok "health endpoint answers"; else bad "health endpoint does not answer on port $PORT"; fi
if [ "${GYM_HOST:-127.0.0.1}" = "127.0.0.1" ]; then ok "listens on localhost only"; else bad "GYM_HOST is ${GYM_HOST}: expose it through Tailscale, not a public address"; fi
(cd /opt/gymtracker/server && sudo -u gymtracker env $(grep -v '^#' /etc/gymtracker/gymtracker.env | xargs) python3 -m gymtracker_server check) && ok "database opens" || bad "database check failed"
exit $fail
