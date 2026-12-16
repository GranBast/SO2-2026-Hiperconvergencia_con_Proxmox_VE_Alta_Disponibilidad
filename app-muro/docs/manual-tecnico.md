# Manual técnico

## 1. Requisitos y rutas

- Dos hosts Debian 13 / Proxmox VE con Node.js y `cloudflared` instalados.
- Tailscale entre los hosts; desde `proxmoxgod` se debe alcanzar `proxmox` por `100.104.183.77:3000`.
- Código en `/opt/muro`; datos en `/opt/muro/datos`.
- El túnel localmente gestionado `muro-polaroid` publica `muro.2026306.xyz` y apunta a `http://127.0.0.1:3000`.

## 2. Entorno secreto

En cada host, crear `/etc/muro-polaroid.env` como `root:root`, modo `0600`. Usa [`deploy/muro-polaroid.env.example`](../deploy/muro-polaroid.env.example) como referencia. Genera un token aleatorio nuevo (por ejemplo, `openssl rand -hex 32`) y configura el mismo valor en ambos nodos. No guardes el archivo de producción en Git, tickets ni capturas.

Principal: `NODO=proxmoxgod`, `REPLICA_URL=http://100.104.183.77:3000`, `REPLICA_NODE=proxmox`, `REQUIRE_REPLICA=true`.

Respaldo: `NODO=proxmox`, `REPLICA_URL=http://100.85.170.6:3000`, `REPLICA_NODE=proxmoxgod`, `REQUIRE_REPLICA=false`.

Ambos: `HA_STATE_DIR=/run/muro-ha`, `SYNC_TOKEN=<token aleatorio compartido>`.

## 3. Servicios y monitores

Las plantillas systemd y scripts usados están en `deploy/`. El principal habilita `muro.service` y `cloudflared.service`, y programa `muro-reconcile.sh` cada minuto. El respaldo habilita `muro.service`, mantiene el conector `muro-cloudflared.service` detenido hasta failover y programa `failover_muro.sh` cada minuto.

Consulta siempre los archivos instalados antes de reemplazarlos. Luego de cambiar unidades:

```bash
systemctl daemon-reload
systemctl restart muro.service
systemctl status muro.service
```

Verifica cron y roles con:

```bash
crontab -l
curl -fsS http://127.0.0.1:3000/api/estado
```

## 4. Datos y consistencia

Cada snapshot contiene `datos.json` y `uploads/`. En el principal, una subida o eliminación solo recibe éxito después de que el respaldo confirma el mismo SHA-256. Si no hay réplica disponible, la aplicación falla en modo cerrado con HTTP 503.

Durante failover, el respaldo acepta escrituras locales y el principal las reconcilia por Tailscale en su ciclo de un minuto. Conserva copias de los datos antes de intervenir. No uses `rsync --delete` sin confirmar origen, destino y política de retención.

## 5. Failover y failback

Failover: el monitor del respaldo detecta que la URL pública ya no informa al principal activo, marca el respaldo activo, inicia la aplicación y el túnel. Revisa `api/estado`, systemd y `/var/log/failover_muro.log`.

Failback: al recuperar el principal, `muro-reconcile.sh` drena el respaldo, exporta su snapshot, importa y compara SHA-256 en el principal, activa el principal y pide al respaldo detener su túnel. Si falla cualquier confirmación, revisa `/var/log/muro-reconcile.log`; el failback no debe considerarse completado.

## 6. Recuperación de servicio

```bash
# En ambos hosts
systemctl status muro.service
curl -fsS http://127.0.0.1:3000/api/estado

# Principal
systemctl status cloudflared.service
journalctl -u cloudflared.service -n 100 --no-pager
cat /var/log/muro-reconcile.log

# Respaldo
systemctl status muro-cloudflared.service
journalctl -u muro-cloudflared.service -n 100 --no-pager
cat /var/log/failover_muro.log
```
`r`n
## 7. Límites y tareas pendientes

- No se ha ejecutado una prueba de caída física; agenda una ventana, registra RTO/RPO y conserva evidencia.
- La capa no constituye Proxmox HA de máquinas virtuales. Configura clúster, testigo/QDevice y fencing antes de prometer recuperación de VM.
- Sin testigo, una partición puede impedir distinguir aislamiento de caída.
- Las escrituras realizadas en el respaldo esperan la siguiente reconciliación del principal; la ventana objetivo es un minuto.
- Revisa el uso de `zfs-datos` en el principal (observado cerca de 97% en diciembre de 2026) y libera o amplía capacidad.
- Los root passwords y tokens compartidos durante la administración deben rotarse. Accede con claves SSH y deshabilita autenticación SSH por contraseña cuando se haya validado el acceso.
