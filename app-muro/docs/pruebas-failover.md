# Prueba controlada de failover y failback

Este procedimiento prueba la recuperación de la aplicación Muro Polaroid. No apaga ni reinicia las máquinas virtuales ni los hosts Proxmox. La interrupción se simula deteniendo únicamente `muro.service` en el nodo principal.

## Antes de la prueba

1. Coordina una ventana y avisa a quienes usan la web.
2. Comprueba que ambos hosts están encendidos y accesibles por Tailscale.
3. En ambos nodos, confirma el estado de la aplicación y los roles:

   ```bash
   systemctl is-active muro.service
   curl -fsS http://127.0.0.1:3000/api/estado
   ```

4. Confirma que el respaldo no está atendiendo y que su túnel está parado:

   ```bash
   systemctl is-active muro-cloudflared.service || true
   ```

5. Anota el total de fotos y toma una foto de referencia. Guarda sus nombres y, si se puede, hashes SHA-256 de las imágenes en ambos nodos. No ejecutes la prueba si hay errores de réplica, almacenamiento lleno, roles inesperados o una reconciliación en curso.

## Simular la caída del servicio principal

En `proxmoxgod`, detén solo la aplicación:

```bash
sudo systemctl stop muro.service
```

No detengas `cloudflared.service` y no apagues ni reinicies ninguna VM. Espera el ciclo de monitor del respaldo y consulta la URL pública y el endpoint local del respaldo:

```bash
curl -fsS http://127.0.0.1:3000/api/estado
systemctl is-active muro.service muro-cloudflared.service
```

Confirma que la web responde desde el respaldo antes de continuar. Sube una foto de prueba y registra la hora en que la interfaz confirma la operación.

## Recuperar el principal

En `proxmoxgod`, vuelve a iniciar la aplicación:

```bash
sudo systemctl start muro.service
```

Espera a que la reconciliación termine. Comprueba los endpoints `/api/estado` de ambos nodos, que el principal haya recuperado el rol activo y que el túnel del respaldo esté parado. Verifica que las fotos de referencia y la foto subida durante el failover aparezcan una sola vez y que los archivos puedan abrirse.

Si los estados no convergen, hay errores en los logs, falta una foto o ambos túneles aparecen activos, detén la prueba y conserva las evidencias para investigar. No borres datos ni uses `rsync --delete` como medida de recuperación automática.

## Medir RTO y RPO

- **RTO observado:** tiempo desde que se detuvo `muro.service` en el principal hasta que la web pública respondió correctamente desde el respaldo. Registra ambas horas con zona horaria y el resultado de varias consultas consecutivas.
- **RPO observado:** identifica la última escritura confirmada antes de la interrupción y la última escritura recuperada después del failback. Anota cualquier dato perdido y el intervalo entre ambas escrituras. Si no se perdió ninguna foto, registra “sin pérdida observada en esta prueba”; no lo presentes como garantía para todos los fallos.
- Anota también la demora del failback, el estado final de los dos túneles y cualquier error de cron, systemd, Cloudflare o réplica.

| Dato | Resultado |
| --- | --- |
| Fecha y zona horaria | Pendiente de completar |
| Inicio de la interrupción | Pendiente de completar |
| Web disponible en respaldo | Pendiente de completar |
| RTO observado | Pendiente de completar |
| Última escritura previa recuperada | Pendiente de completar |
| Escrituras perdidas / RPO observado | Pendiente de completar |
| Failback completado | Pendiente de completar |
| Túnel principal / respaldo al final | Pendiente de completar |
| Evidencias y observaciones | Pendiente de completar |

El intervalo de cron de un minuto solo sirve para estimar la detección. El RTO real incluye arranque de servicios y propagación del túnel. En el principal, las escrituras confirmadas requieren réplica síncrona; durante el periodo en que el respaldo recibe escrituras, la reconciliación es periódica y puede ampliar el RPO. Los valores deben medirse y no anunciarse como SLA.
