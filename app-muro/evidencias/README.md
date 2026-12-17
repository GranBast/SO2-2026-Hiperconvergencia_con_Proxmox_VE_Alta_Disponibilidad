# Evidencias

La captura [`01-primary-app-runtime.png`](01-primary-app-runtime.png) documenta el árbol y el comienzo de `/opt/muro/server.js` en `proxmoxgod`, Node `v20.19.2` y Debian GNU/Linux 13 (Trixie).

El 16 de diciembre de 2026 se inspeccionaron ambos hosts por SSH. Se verificaron los servicios `muro.service`, el túnel activo del principal y el túnel detenido del respaldo tras failback. La reconciliación importó el snapshot del respaldo y comparó su SHA-256 antes de activar el principal; ambos nodos reportaron nueve publicaciones en ese momento.

No se ejecutó una caída física controlada. Por tanto, no se incluye una medición observada del RTO/RPO ni se afirma que el clúster de máquinas virtuales de Proxmox tenga HA.

## Ensayo de failover de la aplicación — 16 de diciembre de 2026

Las capturas muestran esta secuencia en la web pública:

1. [22:09 — sin conexión](02-fallo-servicio-sin-conexion.jpg): la interfaz muestra 16 fotos y el estado «sin conexión».
2. [22:12 — servidor de respaldo](03-respaldo-activo-18-fotos.jpg): la web muestra «Servidor de Respaldo» y 18 fotos.
3. [22:13 — servidor principal](04-principal-restaurado-18-fotos.jpg): tras volver el principal, la web muestra «Servidor Principal» y las mismas 18 fotos.

Esto es evidencia visual del failover y retorno de la aplicación. No mide RTO/RPO ni demuestra recuperación automática de máquinas virtuales Proxmox. Para repetir y medir la prueba, consulta [pruebas-failover.md](../docs/pruebas-failover.md).
