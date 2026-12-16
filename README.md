# SO2-2026 | Proxmox VE HA y Muro Polaroid

Repositorio del equipo para el proyecto académico de hiperconvergencia con Proxmox VE y la documentación del despliegue de Muro Polaroid.

## Contenido

| Directorio | Descripción |
| --- | --- |
| [`proxmox-ha/`](proxmox-ha/README.md) | Propuesta y documentación del laboratorio Proxmox VE con alta disponibilidad. |
| [`app-muro/`](app-muro/README.md) | Documentación del despliegue de Muro Polaroid, failover, ejemplos de configuración y evidencias. |

## Alcance y estado

La documentación de Proxmox describe el diseño y los objetivos del MVP; las pruebas y los tiempos de recuperación deben registrarse al ejecutarlos.

`app-muro/` documenta el despliegue reportado y contiene archivos de ejemplo y evidencias. El código fuente completo de la aplicación no está incluido. Los valores operativos que aún no se han verificado se señalan como pendientes en su documentación.

## Estructura

```text
.
├── proxmox-ha/
│   ├── docs/       # Documentos del proyecto
│   └── equipo/     # Fichas del equipo
└── app-muro/       # Documentación y ejemplos de Muro Polaroid
```
