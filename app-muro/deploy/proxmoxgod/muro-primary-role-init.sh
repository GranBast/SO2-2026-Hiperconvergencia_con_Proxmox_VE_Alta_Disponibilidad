#!/usr/bin/env bash
set -u
STATE_DIR=/run/muro-ha
ACTIVE_FILE="$STATE_DIR/active"
MAINTENANCE_FILE="$STATE_DIR/maintenance"
BACKUP_URL=http://100.104.183.77:3000/api/estado
mkdir -p "$STATE_DIR"
body=$(curl -fsS --max-time 3 "$BACKUP_URL" 2>/dev/null || true)
if printf '%s' "$body" | grep -q '"nodo":"proxmox"'; then
  printf '%s' "$body" | grep -q '"activo":true' && {
    rm -f "$ACTIVE_FILE"
    printf '%s\n' 'Standby: backup reports active' > "$MAINTENANCE_FILE"
    exit 0
  }
fi
: > "$ACTIVE_FILE"
chmod 600 "$ACTIVE_FILE"
rm -f "$MAINTENANCE_FILE"
