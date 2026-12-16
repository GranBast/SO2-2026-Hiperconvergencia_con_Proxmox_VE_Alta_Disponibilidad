# Evidencias

La captura [`01-primary-app-runtime.png`](01-primary-app-runtime.png) documenta el árbol y el comienzo de `/opt/muro/server.js` en `proxmoxgod`, Node `v20.19.2` y Debian GNU/Linux 13 (Trixie).

El 16 de diciembre de 2026 se inspeccionaron ambos hosts por SSH. Se verificaron los servicios `muro.service`, el túnel activo del principal y el túnel detenido del respaldo tras failback. La reconciliación importó el snapshot del respaldo y comparó su SHA-256 antes de activar el principal; ambos nodos reportaron nueve publicaciones en ese momento.

No se ejecutó una caída física controlada. Por tanto, no se incluye una medición observada del RTO/RPO ni se afirma que el clúster de máquinas virtuales de Proxmox tenga HA.
