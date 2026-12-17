#!/usr/bin/env bash
set -Eeuo pipefail
exec 9>/run/muro-failover.lock
flock -n 9 || exit 0
set -a
source /etc/muro-polaroid.env
set +a
STATE_DIR=/run/muro-ha
ACTIVE_FILE="$STATE_DIR/active"
MAINTENANCE_FILE="$STATE_DIR/maintenance"
HANDOFF_FILE="$STATE_DIR/handoff"
STATUS_URL=https://muro.2026306.xyz/api/estado
LOG=/var/log/failover_muro.log
log(){ printf '%s - %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$1" >> "$LOG"; }
start_backup(){
  mkdir -p "$STATE_DIR"
  rm -f "$HANDOFF_FILE" "$MAINTENANCE_FILE"
  printf '%s\n' "$(date -Is)" > "$ACTIVE_FILE"
  chmod 600 "$ACTIVE_FILE"
  systemctl start muro.service
  systemctl start muro-cloudflared.service
  log 'Respaldo activado bajo systemd.'
}
body=$(curl -fsS --max-time 5 -H 'Cache-Control: no-cache' "$STATUS_URL" 2>/dev/null || true)
if printf '%s' "$body" | grep -q '"nodo":"proxmoxgod"' && printf '%s' "$body" | grep -q '"activo":true'; then
  if [[ ! -f "$ACTIVE_FILE" ]]; then systemctl stop muro-cloudflared.service || true; fi
  exit 0
fi
if [[ -f "$HANDOFF_FILE" ]]; then
  # A response from the public endpoint is not enough to prove the primary
  # owns service; only its active state suppresses failover.
  rm -f "$HANDOFF_FILE"
fi
if [[ ! -f "$ACTIVE_FILE" ]] || [[ -f "$MAINTENANCE_FILE" ]] || ! systemctl is-active --quiet muro-cloudflared.service; then
  start_backup
fi
