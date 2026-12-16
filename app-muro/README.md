# Muro Polaroid con alta disponibilidad

Documentación y plantillas para publicar el despliegue de Muro Polaroid en dos nodos Proxmox VE detrás de redes residenciales/CGNAT.

> **Alcance:** este directorio reúne documentación, plantillas y evidencias del despliegue. No incluye el código fuente completo ni acredita por sí mismo pruebas de los servidores. La evidencia disponible confirma el árbol y el comienzo de `server.js` en `proxmoxgod`; los datos del respaldo y cron se identifican según su nivel de verificación.

## Qué hace

`https://muro.2026306.xyz` publica una aplicación colaborativa de fotos Polaroid a través del Named Tunnel `muro-polaroid`. El nodo principal es `proxmoxgod`; `proxmox-1` ejecuta una comprobación cada minuto y levanta su copia local de la app y `cloudflared` si fallan tanto el ping como el HTTP al principal.

## Diagrama

```mermaid
flowchart LR
    U[Usuarios] -->|HTTPS| CF[Cloudflare DNS y Edge<br/>2026306.xyz]
    CF -->|Named Tunnel<br/>muro-polaroid| C1[cloudflared en proxmoxgod<br/>Primary]
    C1 -->|HTTP :3000| A1[Muro Polaroid<br/>/opt/muro/server.js]
    CF -.->|mismo túnel; conector activado<br/>durante failover| C2[cloudflared en proxmox-1<br/>Backup]
    C2 -->|HTTP :3000| A2[Muro Polaroid<br/>/opt/muro/server.js]
    P[cron cada minuto en proxmox-1] -->|ping ICMP y HTTP por Tailscale| C1
    A1 -.->|rsync reportado<br/>estado actual por confirmar| D1[/datos/ y uploads/]
    D1 -.->|historial apunta a /opt/muro-backup/<br/>IP por confirmar| D2[proxmox-1]
```

Cloudflare Tunnel conecta `cloudflared` a Cloudflare mediante conexiones salientes. **El tráfico público no pasa por Tailscale**; Tailscale transporta las comprobaciones privadas entre nodos. Dos conectores simultáneos del mismo túnel son réplicas y Cloudflare puede dirigir solicitudes a cualquiera; no hay conector exclusivo garantizado. [Documentación de Cloudflare sobre réplicas](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/configure-tunnels/tunnel-availability/deploy-replicas/).

## Infraestructura reportada

| Nodo | IP Tailscale | Rol | Aplicación y túnel |
| --- | --- | --- | --- |
| `proxmoxgod` | `100.85.170.6` | Primary | `/opt/muro/server.js`, Node.js en `0.0.0.0:3000`; `cloudflared.service` activo |
| `proxmox-1` | `100.104.183.77` | Backup | App reportada en `/opt/muro`; historial rsync apunta a `/opt/muro-backup/`, destino por confirmar |

Ambos nodos se reportan como Proxmox VE sobre Debian 13 (Trixie), kernel `7.0.2-6-pve`. La captura de `proxmoxgod` muestra Node `v20.19.2` y en `/opt/muro`: `datos/`, `package.json`, `public/`, `README.md` y `server.js`.

El `package.json` transcrito reporta `muro-polaroid` versión `1.0.0`, `private: true` y `npm start` ejecutando `node server.js`. El código configura `DATA_DIR` desde el entorno o usa por defecto `/opt/muro/datos`; dentro guarda `datos.json` y `uploads/`.

| Dato público | Valor |
| --- | --- |
| URL | <https://muro.2026306.xyz> |
| Dominio | `2026306.xyz`, delegado a `megan.ns.cloudflare.com` y `owen.ns.cloudflare.com` |
| Named Tunnel | `muro-polaroid` |
| UUID | `82084590-5a47-4ff8-8436-9603ccc37af2` |
| Config y credenciales locales | `/etc/cloudflared/config.yml` y `/etc/cloudflared/82084590-5a47-4ff8-8436-9603ccc37af2.json` |

## Failover y failback reportados

1. Cron ejecuta `/usr/local/bin/failover_muro.sh` en `proxmox-1` cada minuto.
2. El script comprueba el ping ICMP y `curl` HTTP a `100.85.170.6:3000`.
3. Si **ambas** comprobaciones fallan, inicia `node /opt/muro/server.js` en el respaldo y luego `cloudflared tunnel --config /etc/cloudflared/config.yml run muro-polaroid`.
4. Cuando el principal vuelve a responder a ambas, detiene `cloudflared` y Node locales.

El `crontab -l` disponible muestra aparentemente `@reboot /usr/local/bin/arranque_monitoreo.sh`, sin una tarea cron rsync activa. El historial muestra intentos de copiar a `100.77.115.43:/opt/muro-backup/` y lanzar un loop de 20 segundos, pero no confirma que el proceso siga corriendo. Esto contradice la IP indicada para Backup (`100.104.183.77`) y la ruta de aplicación indicada (`/opt/muro`). El RTO ~60 s sigue siendo una estimación; RPO, destino e intervalo de rsync no están confirmados.

## Limitaciones que deben permanecer visibles

- Si responde el ping pero falla HTTP, o si HTTP responde pero falla ping, el criterio actual no activa failover.
- Los chequeos no confirman que `cloudflared` o la URL pública estén sanos.
- Sin testigo/fencing, una partición aislada de Tailscale puede hacer que ambos conectores queden activos.
- En failback, las fotos creadas en Backup deben reconciliarse antes de detenerlo. No se proporcionó sincronización de vuelta; no prometer cero pérdida.
- No publicar como vigente el comando rsync del historial: sus IP/ruta difieren de los datos reportados para Backup. El README transcrito de la app también muestra un ejemplo con `--delete`, opción que puede borrar datos del destino.
- No hay evidencia adjunta de prueba completa de caída/failback ni de tiempos medidos.

## Archivos

- [Arquitectura](docs/arquitectura-y-procesos.md)
- [Guía](docs/guia-de-instalacion-y-uso.md)
- [Config de ejemplo](configs/config.example.yml)
- [Script de failover](scripts/failover_muro.example.sh)
- [Cron de ejemplo](cron/muro-polaroid-failover.example)
- [Índice de evidencias](evidencias/README.md)

El `.gitignore` de esta carpeta excluye credenciales, datos, uploads, llaves SSH y otros secretos. No versionar el JSON de credenciales de Cloudflare.
