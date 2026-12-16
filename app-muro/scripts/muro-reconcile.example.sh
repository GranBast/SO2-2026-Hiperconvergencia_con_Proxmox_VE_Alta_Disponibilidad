#!/usr/bin/env bash
set -Eeuo pipefail
exec 9>/run/muro-reconcile.lock
flock -n 9 || exit 0
set -a
source /etc/muro-polaroid.env
set +a
BACKUP=http://100.104.183.77:3000
LOCAL=http://127.0.0.1:3000
LOG=/var/log/muro-reconcile.log
log(){ printf '%s - %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$1" >> "$LOG"; }
backup_state=$(curl -fsS --max-time 4 "$BACKUP/api/estado" 2>/dev/null || true)
if ! printf '%s' "$backup_state" | grep -q '"nodo":"proxmox"'; then exit 0; fi
if printf '%s' "$backup_state" | grep -q '"handoff":true'; then
  curl -fsS --max-time 10 -X POST -H "Authorization: Bearer $SYNC_TOKEN" "$BACKUP/api/ha/deactivate" >/dev/null || exit 1
  exit 0
fi
if ! printf '%s' "$backup_state" | grep -q '"activo":true'; then exit 0; fi
curl -fsS --max-time 5 -X POST -H "Authorization: Bearer $SYNC_TOKEN" "$BACKUP/api/ha/drain" >/dev/null || exit 1
tmp=$(mktemp /tmp/muro-reconcile.XXXXXX.tar.gz)
headers=$(mktemp /tmp/muro-reconcile-headers.XXXXXX)
cleanup(){ rm -f "$tmp" "$headers"; }
trap cleanup EXIT
if ! curl -fsS --max-time 30 -D "$headers" -H "Authorization: Bearer $SYNC_TOKEN" "$BACKUP/api/sync/export" -o "$tmp"; then
  curl -fsS --max-time 5 -X POST -H "Authorization: Bearer $SYNC_TOKEN" "$BACKUP/api/ha/release" >/dev/null || true
  log 'Reconciliación aplazada: no se pudo exportar el respaldo.'
  exit 1
fi
hash=$(awk 'tolower($1)=="x-muro-snapshot-sha256:" {gsub("\r", "", $2); print $2}' "$headers" | tail -n 1)
if [[ ! "$hash" =~ ^[a-f0-9]{64}$ ]]; then
  curl -fsS --max-time 5 -X POST -H "Authorization: Bearer $SYNC_TOKEN" "$BACKUP/api/ha/release" >/dev/null || true
  log 'Reconciliación aplazada: hash de snapshot inválido.'
  exit 1
fi
result=$(curl -fsS --max-time 35 -X POST -H "Authorization: Bearer $SYNC_TOKEN" -H 'Content-Type: application/gzip' --data-binary "@$tmp" "$LOCAL/api/sync/import" 2>/dev/null || true)
if ! printf '%s' "$result" | grep -q '"nodo":"proxmoxgod"' || ! printf '%s' "$result" | grep -Fq "\"snapshotHash\":\"$hash\""; then
  curl -fsS --max-time 5 -X POST -H "Authorization: Bearer $SYNC_TOKEN" "$BACKUP/api/ha/release" >/dev/null || true
  log 'Reconciliación aplazada: principal no confirmó el hash exacto; respaldo reanudado.'
  exit 1
fi
activation=$(curl -fsS --max-time 5 -X POST -H "Authorization: Bearer $SYNC_TOKEN" "$LOCAL/api/ha/activate" 2>/dev/null || true)
if ! printf '%s' "$activation" | grep -q '"activo":true'; then
  curl -fsS --max-time 5 -X POST -H "Authorization: Bearer $SYNC_TOKEN" "$BACKUP/api/ha/release" >/dev/null || true
  log 'Reconciliación aplazada: no se confirmó activación del principal.'
  exit 1
fi
handoff=$(curl -fsS --max-time 10 -X POST -H "Authorization: Bearer $SYNC_TOKEN" "$BACKUP/api/ha/deactivate" 2>/dev/null || true)
if printf '%s' "$handoff" | grep -q '"activo":false'; then
  log "Failback completado: snapshot $hash confirmado; principal activo y túnel de respaldo detenido."
else
  log "Principal confirmó snapshot $hash; handoff del respaldo pendiente de reintento."
  exit 1
fi
