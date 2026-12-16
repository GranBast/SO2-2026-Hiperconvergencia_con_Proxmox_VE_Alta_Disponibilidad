# Estructura propuesta para `app-muro/`

```text
app-muro/
├── README.md
├── .gitignore
├── configs/
│   └── config.example.yml
├── cron/
│   └── muro-polaroid-failover.example
├── docs/
│   ├── arquitectura-y-procesos.md
│   └── guia-de-instalacion-y-uso.md
├── evidencias/
│   ├── README.md
│   └── 01-primary-app-runtime.png
└── scripts/
    └── failover_muro.example.sh
```

No se incluye `server.js` ni el resto del código fuente. La evidencia disponible documenta el listado de `/opt/muro` y las primeras 45 líneas de `server.js`. Para publicar la aplicación, incorporar y revisar el código fuente completo desde el servidor.