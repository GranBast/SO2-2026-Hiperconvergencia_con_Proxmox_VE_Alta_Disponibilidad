#!/usr/bin/env bash
set -u
mkdir -p /run/muro-ha
if [ ! -f /run/muro-ha/active ]; then
  printf '%s\n' 'Standby hasta que el monitor confirme el rol' > /run/muro-ha/maintenance
fi
