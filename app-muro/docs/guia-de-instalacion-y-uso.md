# Guía de instalación y uso

Esta guía resume la configuración de referencia del despliegue. Los datos pendientes de verificación se indican expresamente. No instala ni modifica servidores; revisa el script desplegado antes de reemplazarlo.

## 1. Valores reportados

| Elemento | Valor |
| --- | --- |
| Primary | `proxmoxgod`, Tailscale `100.85.170.6` |
| Backup | `proxmox-1`, Tailscale `100.104.183.77` |
| SO reportado | Debian 13 (Trixie) sobre Proxmox VE, kernel `7.0.2-6-pve` en ambos (dato del equipo) |
| Node.js | `v20.19.2` en Primary (según la evidencia de runtime incluida) |
| Código | `/opt/muro/server.js` |
| Datos por defecto | `/opt/muro/datos/datos.json` y `/opt/muro/datos/uploads/` |
| App | `http://127.0.0.1:3000` local; `http://100.85.170.6:3000` desde Backup |
| Tunnel | `muro-polaroid`, UUID `82084590-5a47-4ff8-8436-9603ccc37af2` |
| Monitor | `/usr/local/bin/failover_muro.sh`, cron cada minuto en Backup |

Verifica `DATA_DIR` en el entorno Node: si existe, determina otras rutas para `datos.json` y `uploads/`.

## 2. Verificaciones en `proxmoxgod`

```bash
ls -la /opt/muro
head -n 45 /opt/muro/server.js
node -v
cat /etc/os-release | head -n 2
ss -tulpn | grep ':3000'
curl -i --max-time 2 http://127.0.0.1:3000/
systemctl status cloudflared.service
```

La evidencia de runtime incluida en [`evidencias/README.md`](../evidencias/README.md) muestra Node `v20.19.2`, Debian GNU/Linux 13 (Trixie) y el código. El proceso de la app se reporta activo, pero no se confirmó que lo gestione systemd.

## 3. Configuración del tunnel

Se informa tunnel localmente gestionado y estos archivos en ambos nodos:

- `/etc/cloudflared/config.yml`
- `/etc/cloudflared/82084590-5a47-4ff8-8436-9603ccc37af2.json`

La plantilla [`configs/config.example.yml`](../configs/config.example.yml) usa `<TUNNEL_UUID>` como placeholder. El JSON real debe quedarse fuera de Git, con permisos restringidos.

```bash
sudo stat -c '%a %U:%G %n' /etc/cloudflared/config.yml
sudo stat -c '%a %U:%G %n' /etc/cloudflared/82084590-5a47-4ff8-8436-9603ccc37af2.json
sudo systemctl status cloudflared.service
sudo journalctl -u cloudflared.service --since '30 minutes ago'
curl -I --max-time 10 https://muro.2026306.xyz/
```

El CNAME se informa ya apuntando al tunnel. No recrearlo sin revisar primero Cloudflare DNS.

## 4. Comprobaciones en `proxmox-1`

```bash
ls -la /opt/muro
node -v
cat /etc/os-release | head -n 2
ss -tulpn | grep ':3000' || true
tailscale status
ping -c 1 -W 2 100.85.170.6
curl -i -fsS --max-time 2 http://100.85.170.6:3000/
```

El criterio de failover informado requiere que fallen ping **y** HTTP. Si solo uno falla, el script no toma control.

## 5. Rsync y datos

La salida transcrita no confirma una tarea rsync vigente. El historial incluye comandos antiguos dirigidos a `100.77.115.43:/opt/muro-backup/` y un loop de 20 segundos; eso no prueba que el proceso siga activo. Esos valores difieren del Backup reportado (`100.104.183.77`) y de la ruta de aplicación reportada (`/opt/muro`). No ejecutes una sincronización hasta confirmar la IP y ruta correctas y qué datos deben preservarse.

Comprueba en Primary y Backup:

```bash
crontab -l
pgrep -af 'rsync.*muro'
ls -ld /opt/muro /opt/muro-backup 2>/dev/null
```

Registra el comando vigente, frecuencia, exclusiones, última copia correcta y cómo se reconcilian cambios creados en Backup antes del failback. El README transcrito de la app contiene un ejemplo con `--delete`; esa opción puede borrar datos del destino y no debe ejecutarse sin confirmar la dirección de sincronización.

## 6. Cron y monitor de respaldo

La plantilla es [`scripts/failover_muro.example.sh`](../scripts/failover_muro.example.sh); la entrada cron es [`cron/muro-polaroid-failover.example`](../cron/muro-polaroid-failover.example).

Antes de reemplazar el script instalado, revisa:

```bash
sudo crontab -l
sudo sed -n '1,240p' /usr/local/bin/failover_muro.sh
sudo bash -n /usr/local/bin/failover_muro.sh
sudo journalctl -u cron --since '1 day ago'
```

La plantilla evita ejecuciones solapadas con `flock`, guarda PID files en `/run/muro-polaroid-ha/`, inicia Node con `/usr/bin/node /opt/muro/server.js` y después `cloudflared` con la configuración local.

Para instalar la versión revisada bajo la ruta reportada:

```bash
sudo install -o root -g root -m 0750 scripts/failover_muro.example.sh /usr/local/bin/failover_muro.sh
sudo install -o root -g root -m 0644 cron/muro-polaroid-failover.example /etc/cron.d/muro-polaroid-failover
sudo systemctl reload cron
```

**No ejecutes esos comandos hasta revisar el contenido actual y hacer respaldo.** El ejemplo toma control solo cuando fallan ambas comprobaciones; si ambas responden, detiene las instancias que él mismo lanzó. Si los estados discrepan, mantiene el estado actual y deja nota en syslog. El failback no copia datos de Backup a Primary.

## 7. Diagnóstico

```bash
# Desde Backup hacia Primary
ping -c 1 -W 2 100.85.170.6
curl -v --max-time 2 http://100.85.170.6:3000/

# En cualquiera de los nodos
ss -tulpn | grep ':3000'
pgrep -af 'node /opt/muro/server.js'
pgrep -af 'cloudflared tunnel --config /etc/cloudflared/config.yml run muro-polaroid'
tailscale status

# Primary
systemctl status cloudflared.service
journalctl -u cloudflared.service --since '30 minutes ago'

# Logs de procesos nohup en Backup
tail -n 100 /var/log/muro_backup.log
tail -n 100 /var/log/cloudflared_backup.log
```

## 8. Prueba de failover y failback

Realiza pruebas con ventana acordada, consola local y datos reconstruibles.

1. Confirma que la URL pública responde y compara las fotos/`datos.json` iniciales en ambos nodos.
2. Registra hora UTC y última sincronización rsync correcta.
3. Simula de forma controlada la caída del Primary. Detener solo `cloudflared` no simula la caída completa del nodo.
4. En Backup verifica cron, logs, arranque de Node y después el conector.
5. Comprueba HTTPS público y sube una foto testigo. Registra detección y primera respuesta.
6. Restaura Primary. Comprueba qué ocurre con la foto creada en Backup antes de detenerlo; si no existe reconciliación inversa, registra riesgo de pérdida.
7. Verifica el contenido final y conserva tiempos y capturas en [`evidencias/README.md`](../evidencias/README.md).

El RTO de ~60 segundos es una estimación; no hay una medición registrada. El cron puede tardar casi un minuto en ejecutarse, más el arranque y la respuesta de Cloudflare/cliente.
