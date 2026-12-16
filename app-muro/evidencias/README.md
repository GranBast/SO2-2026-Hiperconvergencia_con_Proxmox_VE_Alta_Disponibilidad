# Evidencias del despliegue

Registra evidencias con fecha y hora, nodo, escenario y resultado. La captura de runtime de `proxmoxgod` ya está incluida en este directorio.

| Evidencia | Archivo sugerido | Qué demuestra | Estado |
| --- | --- | --- | --- |
| Runtime/app en Primary | `01-primary-app-runtime.png` | Árbol `/opt/muro`, comienzo de `server.js`, Node y SO | Incluida |
| Delegación y DNS | `02-cloudflare-dns.png` | Delegación y CNAME `muro.2026306.xyz` | Pendiente |
| Named Tunnel | `03-named-tunnel.png` | Nombre y UUID; ocultar credenciales | Pendiente |
| Servicio cloudflared | `04-primary-cloudflared.png` | `cloudflared.service` activo en Primary | Pendiente |
| Tailscale | `05-tailscale-status.png` | Ambos nodos e IPs | Pendiente |
| Rsync | `06-rsync-status.png` | Frecuencia, última copia, destino y errores | Pendiente |
| Cron en Backup | `07-backup-cron.png` | Monitor configurado cada minuto | Pendiente |
| App pública | `08-public-app.png` | HTTPS y subida de foto testigo | Pendiente |
| Failover | `09-failover-test.png` | Detección y primera respuesta desde Backup | Pendiente |
| Failback | `10-failback-test.png` | Reconciliación de fotos/datos al volver Primary | Pendiente |

## Registro de pruebas

| Fecha/hora UTC | Escenario | Tiempo de detección | Primera respuesta pública | Último rsync | Datos tras failback | Resultado |
| --- | --- | --- | --- | --- | --- | --- |
| Pendiente | Pendiente | Pendiente | Pendiente | Pendiente | Pendiente | Pendiente |

Redacta tokens, JSON de credenciales, certificados, llaves, correos privados y datos personales antes de publicar. Una captura de procesos activos no sustituye una prueba medida de caída y failback.
