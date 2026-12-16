#!/usr/bin/env bash
# Example active/passive monitor for proxmox-1, called once per minute by cron.
# Takeover requires BOTH the Primary ping and HTTP check to fail.
# Confirm Backup app directory before use: report says /opt/muro; shell history shows rsync target /opt/muro-backup/.
# Review split-brain and rsync/failback data risks before deployment.
set -Eeuo pipefail

readonly PRIMARY_IP="100.85.170.6"
readonly APP_DIR="/opt/muro"
readonly APP_SCRIPT="/opt/muro/server.js"
readonly APP_URL_LOCAL="http://127.0.0.1:3000/"
readonly APP_URL_PRIMARY="http://100.85.170.6:3000/"
readonly NODE_BIN="/usr/bin/node"
readonly CLOUDFLARED_BIN="/usr/bin/cloudflared"
readonly CONFIG="/etc/cloudflared/config.yml"
readonly TUNNEL="muro-polaroid"
readonly STATE_DIR="/run/muro-polaroid-ha"
readonly NODE_PID_FILE="$STATE_DIR/node.pid"
readonly TUNNEL_PID_FILE="$STATE_DIR/cloudflared.pid"
readonly LOCK_FILE="/run/lock/muro-polaroid-failover.lock"
readonly NODE_LOG="/var/log/muro_backup.log"
readonly TUNNEL_LOG="/var/log/cloudflared_backup.log"
readonly LOG_TAG="muro-polaroid-failover"

log() {
    logger -t "$LOG_TAG" -- "$*"
    printf '%s %s\n' "$(date --iso-8601=seconds)" "$*"
}

mkdir -p "$STATE_DIR"
exec 9>"$LOCK_FILE"
if ! flock -n 9; then
    log "Another cron invocation is still running; exiting."
    exit 0
fi

primary_ping_ok() { ping -c 1 -W 2 "$PRIMARY_IP" >/dev/null 2>&1; }
primary_http_ok() { curl --fail --silent --show-error --max-time 2 "$APP_URL_PRIMARY" >/dev/null 2>&1; }
local_app_ok() { curl --fail --silent --show-error --max-time 2 "$APP_URL_LOCAL" >/dev/null 2>&1; }

process_matches() {
    local pid="$1" expected="$2"
    [[ -r "/proc/$pid/cmdline" ]] || return 1
    tr '\0' ' ' < "/proc/$pid/cmdline" | grep -Fq -- "$expected"
}

pid_is_running() {
    local file="$1" expected="$2" pid
    [[ -s "$file" ]] || return 1
    pid="$(cat "$file")"
    [[ "$pid" =~ ^[0-9]+$ ]] && kill -0 "$pid" 2>/dev/null && process_matches "$pid" "$expected"
}

stop_pid_file() {
    local file="$1" expected="$2" pid
    [[ -s "$file" ]] || return 0
    pid="$(cat "$file")"
    if [[ "$pid" =~ ^[0-9]+$ ]] && kill -0 "$pid" 2>/dev/null && process_matches "$pid" "$expected"; then
        kill -TERM "$pid"
        for _ in {1..10}; do
            kill -0 "$pid" 2>/dev/null || break
            sleep 1
        done
        if kill -0 "$pid" 2>/dev/null && process_matches "$pid" "$expected"; then
            log "Process $pid did not stop after SIGTERM; sending SIGKILL."
            kill -KILL "$pid"
        fi
    fi
    rm -f -- "$file"
}

start_backup_node() {
    if local_app_ok; then
        log "Backup app already responds on localhost:3000."
        return 0
    fi
    log "Starting backup app from $APP_SCRIPT."
    cd "$APP_DIR"
    nohup "$NODE_BIN" "$APP_SCRIPT" >>"$NODE_LOG" 2>&1 </dev/null &
    echo "$!" > "$NODE_PID_FILE"
    for _ in {1..30}; do
        if local_app_ok; then
            log "Backup app returned HTTP success."
            return 0
        fi
        sleep 1
    done
    log "ERROR: backup app did not return HTTP success within 30 seconds."
    stop_pid_file "$NODE_PID_FILE" "$NODE_BIN $APP_SCRIPT"
    return 1
}

start_backup_tunnel() {
    local expected="$CLOUDFLARED_BIN tunnel --config $CONFIG run $TUNNEL"
    if pid_is_running "$TUNNEL_PID_FILE" "$expected"; then
        log "Backup tunnel process is already running."
        return 0
    fi
    log "Starting backup connector for $TUNNEL."
    nohup "$CLOUDFLARED_BIN" tunnel --config "$CONFIG" run "$TUNNEL" >>"$TUNNEL_LOG" 2>&1 </dev/null &
    echo "$!" > "$TUNNEL_PID_FILE"
}

start_failover() {
    start_backup_node || return 1
    start_backup_tunnel
}

stop_failover() {
    local tunnel_expected="$CLOUDFLARED_BIN tunnel --config $CONFIG run $TUNNEL"
    stop_pid_file "$TUNNEL_PID_FILE" "$tunnel_expected"
    stop_pid_file "$NODE_PID_FILE" "$NODE_BIN $APP_SCRIPT"
    log "Backup processes started by this script have been stopped."
}

if primary_ping_ok; then ping_state="ok"; else ping_state="failed"; fi
if primary_http_ok; then http_state="ok"; else http_state="failed"; fi

if [[ "$ping_state" == "failed" && "$http_state" == "failed" ]]; then
    log "Primary ICMP and HTTP both failed; activating Backup."
    start_failover
elif [[ "$ping_state" == "ok" && "$http_state" == "ok" ]]; then
    if pid_is_running "$TUNNEL_PID_FILE" "$CLOUDFLARED_BIN tunnel --config $CONFIG run $TUNNEL" \
        || pid_is_running "$NODE_PID_FILE" "$NODE_BIN $APP_SCRIPT"; then
        log "Both Primary checks recovered; stopping Backup connector and app."
        stop_failover
    fi
else
    log "Primary checks disagree (ICMP=$ping_state, HTTP=$http_state); leaving Backup state unchanged."
fi
