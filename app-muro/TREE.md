# Mapa de archivos

```text
app-muro/
├── server.js
├── package.json
├── package-lock.json
├── public/index.html
├── deploy/
│   ├── muro-polaroid.env.example
│   ├── proxmox/       # unidades y failover del respaldo
│   └── proxmoxgod/    # servicio principal y reconciliación
├── scripts/           # copias de referencia para revisión
├── cron/              # crontabs por nodo
├── docs/              # arquitectura y manuales
└── evidencias/        # índice de capturas verificables
```

`datos/`, `uploads/`, `node_modules/`, credenciales y el archivo de entorno de producción están excluidos de Git.
