# NAS Video — HomeDroid Deployments

NAS de red local para centralizar videos y administrarlos desde Windows y cámaras Xiaomi compatibles con SMB.

**Versión:** 2.0.0  
**Runtime:** Node.js 20 o superior.  
**Python:** no requerido.  
**Docker:** no requerido.  
**Inicio:** proceso nativo administrado por HomeDroid Deployments.  
**Panel + API:** un servicio HTTP en el puerto 8787 (o el puerto asignado por Deployments).  
**SMB:** Samba nativo del host Linux, TCP 445.

## Arquitectura y alcance

El panel/API se ejecuta como servicio Node.js desde HomeDroid Deployments. No se instala ni se inicia el servicio en el Xiaomi Mi Box S. Deployments debe ejecutar este proyecto en un host Linux conectado a la misma LAN que Windows y las cámaras, con almacenamiento persistente.

GitHub contiene el código y la configuración, pero no ejecuta el servicio ni proporciona el disco de videos. La plataforma debe tener capacidad de ejecutar Node.js en la red local y montar un directorio persistente.

## Configuración para Deployments

| Campo | Valor |
|---|---|
| Repositorio | pru3bad0s-creator/Nas |
| Rama | main |
| Runtime | Node.js 20+ |
| Build | `npm run build` |
| Start | `npm start` |
| Puerto HTTP | `8787` |
| Health check | `/healthz` |
| Persistencia | `/var/lib/nas-video` |
| Variable | `NAS_DATA_DIR=/var/lib/nas-video` |

El manifiesto `homedroid-deploy.json` declara esta configuración. Si Deployments usa un esquema propio, mapear runtime, build, start, puerto, health check y persistencia a esos campos. No se presupone que GitHub active automáticamente el Deployment.

El build solo ejecuta `node --check`: no descarga paquetes ni requiere Python, pip, virtualenv o Docker.

## SMB para Windows y Xiaomi

El panel/API no reemplaza el protocolo SMB. Para que Windows y las cámaras usen el NAS, Samba debe estar instalado y activo en el mismo host Linux que ejecuta Deployments, compartiendo exactamente el directorio persistente de videos.

La preparación de Samba es una tarea de infraestructura del host (una sola vez, con permisos de administrador), no un contenedor ni un runtime Python:

```bash
sudo sh scripts/install-samba-host.sh
```

El script instala/habilita Samba, crea el usuario `nasuser`, configura SMB2/SMB3 y solicita una contraseña interactiva. No guarda credenciales en GitHub. El recurso configurado es `Videos`, con ruta `/var/lib/nas-video/videos`.

En Windows: `\\IP_DEL_HOST\Videos`.  
En Mi Home: configurar almacenamiento NAS con IP del host, recurso `Videos` y credenciales Samba.

**Condición:** Deployments debe permitir que Samba del host comparta el volumen persistente. Si el sistema ejecuta cada aplicación en un entorno aislado sin acceso al servicio SMB del host, el panel funcionará pero Windows/Xiaomi no podrán usarlo como NAS SMB. No se puede resolver esa limitación únicamente con JavaScript.

## Variables

| Variable | Default | Uso |
|---|---|---|
| `HOST` | `0.0.0.0` | Interfaz de escucha |
| `PORT` | `8787` | Puerto HTTP |
| `NAS_DATA_DIR` | `./data` | Directorio persistente |
| `LOCAL_STORAGE_PATH` | `$NAS_DATA_DIR/videos` | Videos locales |
| `REMOTE_STORAGE_PATH` | vacío | Directorio remoto ya montado en el host |
| `ACTIVE_STORAGE` | `local` | Modo inicial |

El modo remoto solo se activa si el directorio está montado y accesible. Cambiar de ubicación no copia ni sincroniza archivos; tampoco crea por sí solo un montaje SMB/NFS.

## Funciones

- Dashboard: salud del servicio, cantidad de videos y espacio disponible.
- Listado y búsqueda por nombre/ruta.
- Reproducción HTML5 con soporte de solicitudes HTTP Range.
- Descarga de videos.
- Movimiento y renombrado dentro del almacenamiento activo.
- Eliminación permanente con confirmación.
- Selección de almacenamiento local o remoto previamente montado.
- Persistencia del modo activo tras reinicios.
- API REST y documentación de endpoints en este README.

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

## Seguridad y límites

- Mantener el panel/API y SMB dentro de la LAN; no exponer TCP 445 a Internet.
- Esta versión no incorpora autenticación HTTP propia: limitar acceso a la red local o protegerlo desde Deployments.
- La eliminación es permanente; mantener backups independientes.
- El cambio local/remoto no migra archivos.
- La reproducción depende de códecs del navegador.
- Compatibilidad Xiaomi depende del modelo y firmware; algunos modelos requieren microSD y SMB en la misma LAN.
- No subir videos, contraseñas ni archivos de configuración privada al repositorio.

## Validaciones

Build: `npm run build`.  
Inicio: `npm start`.  
Health: `GET /healthz`.  
Pruebas de red pendientes de ejecutar en el host de Deployments: escritura real en disco persistente, acceso SMB desde Windows, detección/transferencia desde cámara Xiaomi y persistencia tras reinicio del host.
