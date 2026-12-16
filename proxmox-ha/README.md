# SO2-2026 — Hiperconvergencia con Proxmox VE y alta disponibilidad

Este directorio reúne la propuesta, el plan de trabajo y los documentos del proyecto académico para construir un laboratorio hiperconvergente con Proxmox VE y alta disponibilidad.

## Descripción

El proyecto plantea un clúster de Proxmox VE con dos nodos y un dispositivo externo de quórum. Las máquinas virtuales se replican entre nodos y, ante la caída de uno, el gestor HA debe reiniciar la máquina protegida en el nodo disponible.

La recuperación implica reiniciar la máquina desde la última réplica; no es instantánea. Los tiempos y la pérdida potencial de datos deben medirse en las pruebas.

## Alcance del MVP

- Dos nodos Proxmox VE anidados dentro de un mismo equipo físico.
- QDevice para aportar un tercer voto de quórum.
- Almacenamiento ZFS y replicación periódica de una máquina de prueba Alpine Linux.
- Máquina de prueba registrada como recurso HA.
- Servicio web sencillo con nginx para observar disponibilidad y reinicios.
- Migración en vivo manual.
- Pruebas de fallo y recuperación con medición de tiempos.

**Criterio principal de éxito:** tras apagar de forma abrupta el nodo que ejecuta la máquina protegida, esta debe iniciarse en el otro nodo en menos de tres minutos. El valor debe confirmarse con mediciones.

## Funcionalidades complementarias

La base de datos de latidos, la prueba ampliada con VPN, Ceph como almacenamiento sincrónico, un dashboard propio y las notificaciones HA se consideran complementos. Se incorporarán solo si el tiempo y la validación técnica lo permiten.

## Tecnologías previstas

- Proxmox VE, KVM y contenedores LXC.
- Corosync y QDevice (corosync-qnetd).
- ZFS y replicación de Proxmox.
- Gestor HA de Proxmox y watchdog.
- Alpine Linux y nginx para el servicio de demostración.
- SQLite como propuesta para una base de datos complementaria.
- Git y GitHub para control de versiones.

## Topología prevista

| Máquina | Sistema operativo | Rol |
| --- | --- | --- |
| Anfitrión | Proxmox VE | Aloja las máquinas del laboratorio; no forma parte del clúster. |
| nodo-1 | Proxmox VE (anidado) | Nodo del clúster. |
| nodo-2 | Proxmox VE (anidado) | Nodo del clúster. |
| qdevice | Debian o Alpine mínima | Aporta el tercer voto de quórum. |
| web-ha | Alpine Linux | Máquina protegida por HA con el servicio web. |

El intervalo de replicación, el tiempo máximo de recuperación y la tecnología de base de datos deben documentarse cuando el equipo cierre esas decisiones.

## Equipo y responsabilidades

- **Edilson Lazarte García:** análisis, requisitos, topología, coordinación y documentación.
- **Josías Gabriel Arze Giron:** infraestructura, nodos anidados, clúster, QDevice y alta disponibilidad.
- **Luis Fernando Callejas:** almacenamiento ZFS, replicación, servicio de demostración y pruebas de fallo.

El equipo coordina avances y bloqueos en una reunión semanal.

## Plan de trabajo

El proyecto contempla análisis, diseño, implementación, pruebas y documentación. El Gantt estima 160 horas y una entrega prevista para el 18 de diciembre de 2026.

1. Confirmar requisitos, topología (nombres, direcciones IP y memoria) y diseño.
2. Verificar virtualización anidada y entorno base.
3. Crear los nodos Proxmox anidados y formar el clúster.
4. Configurar QDevice y verificar el quórum.
5. Configurar ZFS y replicación.
6. Configurar HA con la máquina de prueba y el servicio web.
7. Ejecutar pruebas de fallo y recuperación, registrando tiempos.
8. Preparar documentación y demostración final.
9. Validar mejoras (VPN, base de datos y Ceph) sin bloquear el MVP.

## Preparación del entorno

Antes de trabajar, cada integrante debe instalar Git, clonar el repositorio, comprobar el acceso al panel Proxmox (puerto 8006) y SSH, verificar virtualización anidada y revisar requisitos, cronograma y tareas asignadas.

Consultar al equipo antes de cambiar nombres de nodo, direcciones IP o almacenamiento: son decisiones que afectan el clúster.

Los comandos exactos para crear los nodos, el clúster, QDevice, ZFS, replicación y HA se añadirán conforme se ejecuten y validen.

## Criterios de aceptación

- El panel Datacenter muestra ambos nodos en línea y quórum activo con QDevice.
- La máquina de prueba aparece replicada en el segundo nodo según el intervalo configurado.
- La migración en vivo cambia la máquina de nodo y el servicio continúa respondiendo.
- Al apagar el nodo que ejecuta la máquina, esta inicia en el otro en menos de tres minutos.
- La página web responde tras el reinicio y el tiempo encendida comienza de nuevo.
- Al volver el nodo, el clúster recupera el estado normal sin máquinas duplicadas.
- La demostración se ejecuta en el entorno Proxmox del laboratorio.

Los criterios describen objetivos pendientes de demostrar; no representan resultados ya medidos.

## Gestión del proyecto

Los scripts, las configuraciones y los cambios deben respaldarse en GitHub. El equipo revisará semanalmente bloqueos, decisiones técnicas y tareas pendientes. Si una función complementaria pone en riesgo la entrega, se priorizará el MVP.

## Documentación del proyecto

Consulta el [índice de documentos](docs/README.md) para acceder a la propuesta técnica, presentación, cronograma y correcciones del proyecto.

## Estado de implementación

Este directorio organiza los documentos existentes. La configuración ejecutable y los resultados de las pruebas deben añadirse después de verificarlos en el laboratorio.
