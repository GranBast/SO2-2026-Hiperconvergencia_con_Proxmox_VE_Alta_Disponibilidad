# SO2-2026 — Proxmox VE y Muro Polaroid

Repositorio del proyecto académico de infraestructura y de la aplicación Muro Polaroid.

## Componentes

| Ruta | Contenido |
| --- | --- |
| [`proxmox-ha/`](proxmox-ha/README.md) | Diseño y documentación del laboratorio Proxmox VE. |
| [`app-muro/`](app-muro/README.md) | Código, configuración de referencia, manuales y evidencias de Muro Polaroid. |

## Estado del despliegue

La aplicación Muro Polaroid está desplegada en dos nodos Proxmox VE con replicación de datos y failover/failback a nivel de aplicación. Esto no equivale a un clúster Proxmox HA: la capa de VM y su quórum todavía requieren una topología de clúster validada.

La documentación separa el estado comprobado del trabajo pendiente. No se publica el archivo de entorno ni las credenciales del túnel. El failover completo ante una caída física requiere una prueba controlada y una medición del RTO/RPO antes de declarar una versión final.

## Publicación

Consulta [`app-muro/docs/manual-tecnico.md`](app-muro/docs/manual-tecnico.md) para instalación, operación y recuperación, y [`app-muro/docs/manual-de-usuario.md`](app-muro/docs/manual-de-usuario.md) para el uso de la aplicación.
