# Arquitectura y procesos

## Componentes verificados

| Componente | `proxmoxgod` | `proxmox` |
| --- | --- | --- |
| Función | Principal | Respaldo |
| Tailscale | `100.85.170.6` | `100.104.183.77` |
| Aplicación | `/opt/muro`, Node.js `v20.19.2` | `/opt/muro`, Node.js `v22.24.0` |
| Servicio de aplicación | `muro.service` | `muro.service` |
| Túnel | `cloudflared.service` | `muro-cloudflared.service`, solo al asumir servicio |
| Datos | `/opt/muro/datos` | `/opt/muro/datos` |
| Monitor | `muro-reconcile.sh`, cron por minuto | `failover_muro.sh`, cron por minuto |

Ambos hosts reportan Proxmox VE 9.2.0 sobre Debian 13 (Trixie), kernel `7.0.2-6-pve`. El dominio público es `muro.2026306.xyz`; el túnel localmente gestionado se llama `muro-polaroid`, UUID `82084590-5a47-4ff8-8436-9603ccc37af2`. Los archivos de credenciales viven en `/etc/cloudflared/` y no se versionan.

## Flujo de escrituras y réplica

El índice está en `datos/datos.json`; las imágenes procesadas se almacenan en `datos/uploads/`. La carga acepta hasta 8 MiB, gira y reduce la imagen a un máximo de 1200 píxeles, y guarda JPEG.

En rol principal, cada alta o eliminación se serializa, guarda de forma durable y envía un snapshot comprimido al nodo de respaldo por Tailscale. El respaldo valida y aplica el contenido y responde con un SHA-256. El principal compara ese hash antes de contestar éxito. Si el respaldo no confirma, la operación responde HTTP 503 y revierte el cambio local. El token de sincronización se lee de `/etc/muro-polaroid.env`, con permisos `0600`; no está en el código ni en Git.

## Failover

El monitor de respaldo corre cada minuto. Comprueba `https://muro.2026306.xyz/api/estado`; si no ve al principal como nodo activo, activa el rol local y el servicio de Cloudflare Tunnel. En caso normal, el respaldo está en mantenimiento y su túnel permanece detenido.

RTO esperado: hasta un ciclo de cron (casi 60 s) más arranque y propagación de Cloudflare. Es una estimación; no se ha medido con una caída física.

## Failback

El monitor del principal consulta el respaldo directamente por Tailscale. Si el respaldo está activo:

1. Activa mantenimiento en el respaldo para rechazar nuevas escrituras.
2. Exporta su snapshot y su SHA-256.
3. Importa el snapshot en el principal y compara el hash.
4. Activa el principal solo después de la confirmación.
5. Desactiva el rol del respaldo y detiene su conector de Cloudflare.

Si la descarga, importación, comparación o activación falla, el proceso deja el respaldo atendiendo o reintenta la entrega; no declara el failback completado.

Las escrituras creadas mientras el respaldo atiende se recuperan en el próximo ciclo de reconciliación del principal. Durante ese periodo, el RPO puede acercarse a un minuto; no se ha medido una prueba de caída/restauración.

## Límite de quórum y aislamiento

Este mecanismo gestiona la aplicación y su túnel, no mueve ni reinicia una VM mediante Proxmox HA. Los hosts no forman ahora una configuración PVE HA con quórum validado. Dos nodos sin un testigo independiente no pueden distinguir siempre una caída de una partición de red. Para eliminar el riesgo de doble activo se necesita un QDevice/testigo alcanzable de forma independiente, fencing y una prueba de aislamiento.

## Estado del almacenamiento

En la revisión del 16 de diciembre de 2026, el almacenamiento `zfs-datos` de `proxmoxgod` aparecía con aproximadamente 97% de uso en la vista de Proxmox. Liberar o ampliar capacidad y configurar alertas antes de que el dataset se llene.

## Inspección operativa

```bash
curl -fsS http://127.0.0.1:3000/api/estado
systemctl status muro.service cloudflared.service
journalctl -u muro.service -u cloudflared.service --since '30 minutes ago'
```

En el respaldo:

```bash
curl -fsS http://127.0.0.1:3000/api/estado
systemctl status muro.service muro-cloudflared.service
journalctl -u muro.service -u muro-cloudflared.service --since '30 minutes ago'
tail -n 100 /var/log/failover_muro.log
```
