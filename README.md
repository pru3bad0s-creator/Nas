# NAS Video — HomeDroid Deployments

NAS de red local para centralizar videos y administrarlos desde Windows y cámaras Xiaomi compatibles con SMB.

**Versión:** 1.1.0  
**Runtime:** Python 3.10+ / FastAPI  
**Inicio:** proceso nativo, sin Docker ni Docker Compose.  
**Panel + API:** un único servicio HTTP en el puerto configurado por Deployments (por defecto 8787).  
**SMB:** Samba del host Linux en TCP 445.

## Importante: cómo funciona el despliegue

El panel y la API se ejecutan como una aplicación nativa desde el sistema HomeDroid Deployments. El servicio no se instala ni se inicia en el Xiaomi Mi Box S. Para que Windows y las cámaras Xiaomi puedan usar el recurso NAS, el Deployment debe ejecutarse en un host Linux conectado a la misma LAN y con acceso al almacenamiento persistente.

GitHub contiene el código y la configuración de despliegue; no aloja el almacenamiento ni ejecuta el servicio por sí solo.

## Configuración para Deployments

| Campo | Valor |
|---|---|
| Repositorio | pru3bad0s-creator/Nas |
| Rama | main |
| Runtime | Python 3 |
| Build | `python3 -m pip install -r backend/requirements.txt` |
| Start | `sh scripts/start.sh` |
| Puerto HTTP | `8787` (acepta `PORT` asignado por la plataforma) |
| Health check | `/healthz` |
| Persistencia | `data/videos`, `data/settings.json` |
| Variable recomendada | `NAS_DATA_DIR=/var/lib/nas-video` |

El archivo `homedroid-deploy.json` documenta estos parámetros. Si el gestor Deployments exige un formato de manifiesto propio, debe mapear estos mismos campos; no se presupone que GitHub active un Deployment automáticamente.

## Requisito de red para SMB

El proceso web/API no sustituye al servidor SMB. Samba debe ejecutarse en el host Linux que comparte la LAN. Una vez por host, un administrador debe ejecutar:

```bash
sudo sh scripts/install-samba-host.sh
```

El script instala y habilita Samba, crea el usuario `nasuser`, configura SMB2/SMB3 y solicita una contraseña interactiva. No guarda la contraseña en GitHub. El servicio web y Samba deben apuntar al mismo directorio: `/var/lib/nas-video/videos`.

Abrir TCP 445 solo en la LAN. No publicar SMB en Internet. En Windows usar `\\IP_DEL_HOST\Videos`. En Mi Home configurar almacenamiento NAS con IP del host, recurso `Videos` y credenciales Samba. La compatibilidad depende del modelo y firmware de la cámara.

## Variables

| Variable | Default | Uso |
|---|---|---|
| `PORT` | 8787 | Puerto HTTP asignado por Deployments |
| `HOST` | 0.0.0.0 | Interfaz de escucha |
| `NAS_DATA_DIR` | `./data` | Directorio persistente de la aplicación |
| `LOCAL_STORAGE_PATH` | `$NAS_DATA_DIR/videos` | Videos locales |
| `REMOTE_STORAGE_PATH` | `$NAS_DATA_DIR/remote` | Punto remoto previamente montado |
| `ACTIVE_STORAGE` | Persistido/local | Selección inicial opcional |

No se debe cambiar el directorio persistente después de cargar videos sin migrar los datos y actualizar el recurso Samba.

## Funciones

- Estado del servicio, espacio libre/usado y cantidad de videos.
- Listado y búsqueda por nombre/ruta.
- Reproducción en navegador y descarga.
- Movimiento y renombrado dentro del almacenamiento activo.
- Eliminación permanente con confirmación.
- Selección de almacenamiento local o remoto montado.
- Configuración de modo persistida tras reinicios.
- API REST y OpenAPI en `/docs`.

Cambiar de local a remoto no copia ni sincroniza videos. El modo remoto solo se habilita si el punto de montaje existe y está montado.

## API

- `GET /healthz` y `GET /health`
- `GET /api/status`
- `GET /api/storage`
- `PUT /api/storage` — body: `{"mode":"local"}` o `{"mode":"remote"}`
- `GET /api/videos?q=texto`
- `GET /api/videos/{ruta}/stream`
- `GET /api/videos/{ruta}/download`
- `POST /api/videos/move` — body: `{"source":"entrada.mp4","destination":"archivo/entrada.mp4"}`
- `DELETE /api/videos/{ruta}`
- `GET /docs`

## Límites y seguridad

- Mantener el panel/API dentro de la LAN o detrás de autenticación de la plataforma.
- No se incluye autenticación propia en esta versión; no exponer el puerto HTTP a Internet.
- La eliminación es permanente; mantener backups independientes.
- No hay sincronización automática entre local y remoto.
- La reproducción depende de los códecs soportados por el navegador.
- Xiaomi no garantiza compatibilidad NAS para todos los modelos; verificar modelo/firmware y si requiere microSD.
- NAS- SMB local requiere que el proceso Samba del host tenga permisos sobre el mismo directorio persistente.

## Validación

Ejecutar `npm run build` no es necesario; usar el comando Build indicado arriba. Pruebas: `python3 -m pytest`. Validación física pendiente: conexión Windows SMB, detección de cámara Xiaomi, escritura en disco y reinicio del host.
