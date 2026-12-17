# Muro Polaroid

Aplicación web para crear, consultar y eliminar publicaciones con imagen. Se publica en `https://muro.2026306.xyz` por medio de Cloudflare Tunnel.

## Arquitectura desplegada

```mermaid
flowchart LR
    U[Usuarios] -->|HTTPS| CF[Cloudflare]
    CF --> T[Named Tunnel muro-polaroid]
    T --> P[proxmoxgod<br/>Muro + cloudflared]
    P -->|snapshot autenticado<br/>antes de confirmar escritura| B[proxmox<br/>Muro en espera y réplica]
    B -->|si falla el principal| CF
    B -->|snapshot de vuelta por Tailscale<br/>durante failback| P
```

El principal replica el estado de fotos e imágenes al respaldo y solo confirma una subida o eliminación cuando recibe la confirmación del mismo hash. Un monitor en el respaldo detecta la pérdida del principal y activa su aplicación y conector. Al volver el principal, este drena las escrituras del respaldo, importa el snapshot, compara el hash, recupera el rol activo y detiene el conector secundario.

## Archivos

- [`server.js`](server.js), [`package.json`](package.json) y [`package-lock.json`](package-lock.json): aplicación y dependencias.
- [`public/`](public/): interfaz web.
- [`deploy/`](deploy/): unidades systemd, monitores y ejemplo de entorno sin secretos.
- [`docs/manual-de-usuario.md`](docs/manual-de-usuario.md): uso de la aplicación.
- [`docs/manual-tecnico.md`](docs/manual-tecnico.md): despliegue, monitoreo y recuperación.
- [`docs/arquitectura-y-procesos.md`](docs/arquitectura-y-procesos.md): diseño, datos y límites.
- [`docs/pruebas-failover.md`](docs/pruebas-failover.md): ensayo controlado de la aplicación y registro de RTO/RPO.

## Datos

La aplicación guarda el índice en `/opt/muro/datos/datos.json` y las imágenes en `/opt/muro/datos/uploads/`. Ese directorio contiene datos reales y está excluido de Git. No subas el archivo `/etc/muro-polaroid.env`, el JSON de credenciales de Cloudflare ni archivos de fotos.

## Estado y límites

El estado operativo validado al 16 de diciembre de 2026 es un único nodo activo, con el servicio principal `muro.service` y su `cloudflared.service`. El respaldo queda en espera, con su monitor programado por cron. Se verificó la reconciliación del snapshot y el failback; no se hizo una caída física controlada.

La solución es alta disponibilidad de la aplicación. No acredita reinicio automático de máquinas virtuales por Proxmox HA. Al ser dos nodos sin testigo externo, una partición de red puede impedir distinguir una caída real de un aislamiento; para garantizar fencing y quórum hace falta un testigo independiente o una arquitectura equivalente.
