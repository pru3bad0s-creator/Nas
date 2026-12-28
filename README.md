# NAS Video — HomeDroid Deployments

NAS de videos para HomeDroid Deployments, ejecutado en Node.js 20 o superior. No requiere Python ni Docker. El servicio HTTP ofrece panel web y API; el almacenamiento se monta desde el host Linux.

## Arquitectura

- **Local:** directorio persistente `NAS_DATA_DIR/videos`.
- **USB:** unidades montadas en el host, detectadas desde `/proc/self/mountinfo` bajo `/media`, `/mnt`, `/run/media`, `/mnt/usb` o `/mnt/disks`. Se puede personalizar con `NAS_USB_MOUNT_ROOTS`.
- **Volumen remoto montado:** `REMOTE_STORAGE_PATH`, para un disco USB, NAS remoto por SMB/NFS o volumen de red previamente montado en el host. También puede exponerse una ruta adicional con `NAS_REPOSITORY_PATH`.
- **Nube por API:** Google Drive, OneDrive, Dropbox y S3 no están conectados en esta versión. Requieren sus respectivos adaptadores API, OAuth/credenciales, gestión de cuotas y operaciones de archivos; no basta con introducir una URL. No se deben mostrar como destinos activos hasta implementar y probar cada conector.
- **Nube:** Google Drive, OneDrive, Dropbox, S3-compatible y WebDAV requieren adaptadores API, OAuth/credenciales y gestión de streaming. No se presentan como destinos disponibles hasta que el proveedor esté conectado y probado. Esta versión aún no ofrece esos conectores.

La selección de almacenamiento cambia la ubicación activa; **no copia ni sincroniza** los archivos entre ubicaciones. El USB debe estar conectado y montado en el host de Deployments, no en el dispositivo cliente.

## Deployments

| Campo | Valor |
|---|---|
| Repositorio | `pru3bad0s-creator/Nas` |
| Rama | `main` |
| Runtime | Node.js 20+ |
| Build | `npm run build` |
| Start | `npm start` |
| Puerto | `3004` (configuración actual de Deployments; se respeta `PORT`) |
| Health check | `/healthz` |
| Persistencia | `/var/lib/nas-video` |
| Variable | `NAS_DATA_DIR=/var/lib/nas-video` |

El manifiesto `homedroid-deploy.json` documenta los valores esperados; si Deployments utiliza otro esquema, mapear los campos manualmente. GitHub almacena el código, no ejecuta el servicio ni proporciona el disco.

## USB y volúmenes montados

El host debe montar la unidad antes de iniciar/usar el NAS y conceder al usuario del proceso Node permisos de lectura y escritura. La UI consulta `GET /api/storage` y muestra cada unidad detectada; las unidades no montadas no se pueden seleccionar. `REMOTE_STORAGE_PATH` permite registrar un volumen remoto montado en una ruta distinta de los prefijos USB. `NAS_REPOSITORY_PATH` registra una segunda ruta de volumen montado. Para rutas de montaje USB personalizadas, definir por ejemplo:

```env
NAS_USB_MOUNT_ROOTS=/media,/mnt,/run/media,/srv/usb
```

## SMB para Windows y cámaras Xiaomi

El panel HTTP no implementa SMB. Para acceder desde Windows o una cámara compatible, Samba debe ejecutarse en el host Linux y compartir el mismo directorio persistente. No se debe exponer TCP 445 a Internet.

No se incluye un instalador automático de Samba: la instalación, creación del usuario, permisos y configuración del recurso compartido dependen de la distribución Linux y de las capacidades del host. En Windows se accede mediante `\\IP_DEL_HOST\Videos`. La compatibilidad de grabación de una cámara Xiaomi depende de su modelo/firmware y de que permita configurar un recurso SMB.

**Importante:** si Deployments aísla cada aplicación y no permite que Samba del host acceda al volumen persistente, el panel funcionará, pero ese entorno no podrá ofrecer el recurso SMB a Windows/cámaras sin un servicio Samba con acceso al mismo volumen.

## Variables

| Variable | Default | Uso |
|---|---|---|
| `HOST` | `0.0.0.0` | Interfaz de escucha |
| `PORT` | `8787` | Puerto HTTP |
| `NAS_DATA_DIR` | `./data` | Directorio persistente |
| `LOCAL_STORAGE_PATH` | `$NAS_DATA_DIR/videos` | Videos locales |
| `REMOTE_STORAGE_PATH` | vacío | Ruta de volumen remoto montado (USB, SMB/NFS montado en host) |
| `NAS_REPOSITORY_PATH` | vacío | Segundo volumen o repositorio montado |
| `NAS_REPOSITORY_PATH` | vacío | Ruta de otro volumen montado |
| `NAS_USB_MOUNT_ROOTS` | rutas Linux comunes | Prefijos para detección USB |

## Funciones

- Estado de salud, recuento de videos y espacio del filesystem activo.
- Selección de almacenamiento local, USB detectado o volumen adicional montado.
- Listado, búsqueda, reproducción con HTTP Range y descarga.
- Movimiento/renombrado dentro del filesystem activo.
- Eliminación con confirmación.
- Preferencia de almacenamiento persistida entre reinicios.

## API

- `GET /healthz`, `GET /health`
- `GET /api/status`
- `GET /api/storage`
- `PUT /api/storage` — `{"target":"local"}`, `{"target":"usb:/mnt/usb/MI_DISCO"}`, `{"target":"remote-volume"}` o `{"target":"repository"}`
- `GET /api/videos?q=texto`
- `GET /api/videos/{ruta}/stream`
- `GET /api/videos/{ruta}/download`
- `POST /api/videos/move`
- `DELETE /api/videos/{ruta}`

## Seguridad y validación

- La API no incorpora autenticación HTTP propia: limitarla a una LAN confiable o protegerla mediante autenticación/proxy de Deployments.
- No guardar secretos OAuth, claves S3 ni contraseñas en GitHub.
- Mantener backups independientes antes de cambiar discos o eliminar archivos.
- Build: `npm run build`; pruebas: `npm test`.
- La CI de GitHub valida Node/build/tests, pero no demuestra acceso al USB físico, SMB del host, ni funcionamiento real de una cámara. Esas pruebas requieren el host de Deployments.
