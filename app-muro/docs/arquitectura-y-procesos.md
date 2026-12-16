# Arquitectura y procesos

## Datos y evidencia

La evidencia de runtime de `proxmoxgod` muestra la salida de:

```bash
ls -la /opt/muro && head -n 45 /opt/muro/server.js && node -v && cat /etc/os-release | head -n 2
```

Se ven `datos/`, `package.json`, `public/`, `README.md`, `server.js`, Node `v20.19.2` y Debian GNU/Linux 13 (Trixie). El comienzo de `server.js` declara módulos incluidos de Node (`http`, `fs`, `path`, `os`, `crypto`), `PORT` configurable con default 3000, `DATA_DIR` configurable con default `path.join(__dirname, 'datos')`, `datos.json`, `uploads/`, `MAX_BYTES = 8 MiB` y guardado atómico de JSON mediante archivo temporal y `rename`.

Por defecto los datos están en `/opt/muro/datos/datos.json` e imágenes en `/opt/muro/datos/uploads/`. Si `DATA_DIR` está definido en el entorno, las rutas cambian. Ambos nodos se describen con Debian 13/Trixie, Linux `7.0.2-6-pve`, `/usr/bin/node` y `/opt/muro`; la evidencia disponible confirma directamente solo Primary.

## Red y publicación

- Namecheap registra `2026306.xyz`; delegación informada: `megan.ns.cloudflare.com`, `owen.ns.cloudflare.com`.
- Cloudflare DNS: CNAME `muro.2026306.xyz` hacia el Named Tunnel.
- Túnel localmente gestionado: `muro-polaroid`, UUID `82084590-5a47-4ff8-8436-9603ccc37af2`.
- Archivos informados en ambos nodos: `/etc/cloudflared/config.yml` y `/etc/cloudflared/82084590-5a47-4ff8-8436-9603ccc37af2.json`.
- Origen HTTP: `http://127.0.0.1:3000` en el nodo que atiende.
- Tailscale proporciona conectividad privada para monitor entre `proxmoxgod` (`100.85.170.6`) y `proxmox-1` (`100.104.183.77`). El tráfico público va de Cloudflare Edge al conector, no por Tailscale.

`cloudflared` establece conexiones salientes a Cloudflare, evitando puertos entrantes residenciales. Cloudflare termina HTTPS público; el origen es HTTP local.

## Nodos y procesos reportados

| Nodo | Dirección | Procesos |
| --- | --- | --- |
| `proxmoxgod` | `100.85.170.6` | App Node en puerto 3000 y `cloudflared.service` |
| `proxmox-1` | `100.104.183.77` | Cron cada minuto; bajo failover lanza Node y `cloudflared` con `nohup` |

No se confirmó una unidad systemd de Muro Polaroid. El proceso Primary se informa activo en puerto 3000; Backup se lanza con `nohup`. Por eso el ejemplo usa cron y procesos, no inventa una unidad para la app.

## Comprobación y decisión

La lógica reportada en Backup usa `ping` y `curl` HTTP a la IP Tailscale del Primary. La petición `curl -fsS --max-time 2 http://100.85.170.6:3000` devuelve 200 según el equipo. La decisión actual exige que **fallen ambos** chequeos. Si solo uno falla, no hay takeover.

Esto comprueba host y HTTP, pero no el estado del conector Cloudflare ni la URL pública desde un cliente. Un HTTP caído mientras el ping responde no activa el failover bajo la regla reportada.

## Failover

1. Cron ejecuta `/usr/local/bin/failover_muro.sh` cada minuto en `proxmox-1`.
2. Cuando fallan ping y HTTP al Primary, se lanza `/usr/bin/node /opt/muro/server.js`, con salida en `/var/log/muro_backup.log`.
3. Después se inicia `/usr/bin/cloudflared tunnel --config /etc/cloudflared/config.yml run muro-polaroid`.
4. Cloudflare ve otra conexión al mismo túnel. Las conexiones en distintos hosts son réplicas; Cloudflare puede enviar solicitudes a cualquiera de los conectores activos. [Referencia oficial](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/configure-tunnels/tunnel-availability/deploy-replicas/).

## Datos, rsync y failback

El comentario de `server.js` indica estado en `DATA_DIR/datos.json` y `DATA_DIR/uploads/`. Con los defaults, corresponde a `/opt/muro/datos/`. El historial de comandos disponible contiene intentos de copiar `/opt/muro/` a `root@100.77.115.43:/opt/muro-backup/` y un loop cada 20 s. Eso no prueba que el proceso siga activo y contradice la IP indicada para Backup (`100.104.183.77`) y la ruta de aplicación indicada (`/opt/muro`). El crontab disponible parece contener solo `@reboot /usr/local/bin/arranque_monitoreo.sh`; no hay frecuencia rsync actual confirmada, por lo que no se publica un destino/comando vigente y el RPO sigue sin cuantificar.

Al regresar Primary, el proceso reportado mata la instancia backup de `cloudflared` y Node. Si se subieron fotos durante failover, hace falta reconciliar datos de Backup hacia Primary antes de detener su app. No se proporcionó esa transferencia inversa: existe riesgo de perder escrituras recientes del respaldo durante el failback.

## Split-brain y límites

No se informa testigo de tercer nodo ni fencing. Si solo se pierde la conexión Tailscale mientras `proxmoxgod` conserva Internet y su conector Cloudflare, Backup puede interpretar el principal como caído y activar otro conector. Según Cloudflare, esto es una configuración de réplicas y no una colisión; el riesgo es que solicitudes lleguen a instancias con estado de fotos/JSON divergente.

## Objetivos informados

- **RTO ~60 s:** estimado por el cron de un minuto más el arranque. No es medición adjunta; el siguiente ciclo puede añadir casi un minuto y falta medir Cloudflare y cliente.
- **RPO:** sin número hasta conocer el intervalo de rsync y la consistencia del estado copiado.
- **Failback:** documentar y probar conciliación de cambios originados en Backup.

## Referencias

- [Cloudflare: disponibilidad y failover](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/configure-tunnels/tunnel-availability/)
- [Cloudflare: réplicas de Tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/configure-tunnels/tunnel-availability/deploy-replicas/)
- [Cloudflare: servicio Linux](https://developers.cloudflare.com/tunnel/features/locally-managed-tunnels/as-a-service/linux/)
- [Tailscale CLI: `tailscale ping`](https://tailscale.com/docs/reference/tailscale-cli)
