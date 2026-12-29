# NAS Video — HomeDroid Deployments

Servicio NAS de video en Node.js 20+, panel/API HTTP, almacenamiento local y destinos remotos independientes. Sin Docker y sin runtime Python.

## Despliegue solicitado

| Campo | Valor |
|---|---|
| Source | Git · `pru3bad0s-creator/Nas` |
| Branch | `main` |
| Runtime | Node.js |
| Port | `3004` |
| URL LAN | `http://192.168.100.40:3004` |
| Build | `npm run build` |
| Start | `npm start` |
| Health | `/healthz` |
| Persistencia local | `/var/lib/nas-video` |

Deployments debe proporcionar Node.js 20+, persistencia y el puerto 3004. El manifiesto no sustituye la configuración real de la plataforma.

## Almacenamiento: separado del servicio

El selector del panel cambia el filesystem activo. Los destinos remotos no se mezclan con la carpeta local ni se presentan como disponibles hasta que su punto de montaje está activo. Cambiar de destino **no copia ni sincroniza** archivos.

1. **Local:** volumen persistente `NAS_DATA_DIR/videos`.
2. **USB:** unidad conectada y montada en el host Linux. Se detectan montajes bajo `/media`, `/mnt`, `/run/media`, `/mnt/usb` y `/mnt/disks`; ampliar con `NAS_USB_MOUNT_ROOTS`.
3. **Volumen de red:** SMB/NFS/WebDAV montado en el host y registrado mediante `REMOTE_STORAGE_PATH`.
4. **Otro repositorio/carpeta:** segunda ruta montada mediante `NAS_REPOSITORY_PATH`.
5. **Nube independiente:** Google Drive, OneDrive, Dropbox, S3 compatible, WebDAV y pCloud pueden exponerse mediante puntos de montaje de rclone. La aplicación no guarda tokens ni contraseñas y no necesita SDK cloud.

### Google Drive y otros proveedores

La integración se realiza a través de rclone en el host, no mediante el repositorio Git ni mediante una URL pegada en el navegador. El administrador configura un remoto OAuth fuera del repositorio y lo monta en una ruta estable. Ejemplo conceptual para Google Drive:

```bash
rclone config
sudo mkdir -p /mnt/cloud/google-drive
rclone mount gdrive: /mnt/cloud/google-drive --vfs-cache-mode writes --daemon
```

El nombre `gdrive:` debe coincidir con el remoto guardado desde el panel. El host requiere rclone, FUSE, permisos de montaje y que el proceso NAS vea ese montaje (mismo namespace de montaje). En `.env` de Deployments definir:

```env
NAS_CLOUD_MOUNTS={"google-drive":"/mnt/cloud/google-drive","onedrive":"/mnt/cloud/onedrive","dropbox":"/mnt/cloud/dropbox","s3":"/mnt/cloud/s3","webdav":"/mnt/cloud/webdav"}
```

Solo se listan como seleccionables los destinos cuyo directorio está realmente montado. Configura únicamente los proveedores que uses. Las credenciales OAuth y el archivo de configuración de rclone deben guardarse fuera de GitHub, con permisos restrictivos. La plataforma debe permitir el montaje persistente y compartirlo con el proceso Node; si el contenedor/sandbox de Deployments no comparte el montaje del host, no podrá acceder a la nube.

**Rendimiento:** para video grande, streaming y escritura sostenida, USB o SMB/NFS local suelen ser más estables. Google Drive y otros servicios cloud dependen de Internet, cuotas/API, latencia y caché VFS; no se garantiza que una cámara Xiaomi pueda escribir directamente a Google Drive. La cámara debe usar SMB compatible en LAN, no rclone ni Google Drive como protocolo.

## Variables de entorno

| Variable | Función |
|---|---|
| `HOST` | Interfaz HTTP; default `0.0.0.0` |
| `PORT` | Puerto HTTP; Deployments: `3004` |
| `NAS_DATA_DIR` | Datos persistentes locales |
| `NAS_ADMIN_TOKEN` | Secret largo aleatorio | Protege la carga de configuración rclone |
| `LOCAL_STORAGE_PATH` | Sobrescribe la carpeta local de videos |
| `REMOTE_STORAGE_PATH` | Punto de montaje de volumen remoto SMB/NFS/USB |
| `NAS_REPOSITORY_PATH` | Segundo volumen/carpeta montada |
| `NAS_USB_MOUNT_ROOTS` | Prefijos de detección de USB |
| `NAS_CLOUD_MOUNTS` | JSON: IDs de proveedor a puntos de montaje rclone |

## Administración de servicios desde el dashboard

El dashboard incorpora **Administración de servicios** para activar/desactivar WebDAV, HTTPS y SFTP, definir credenciales y seleccionar los puertos TCP de HTTPS/SFTP. La configuración se guarda en `settings.json` dentro de `NAS_DATA_DIR` con permisos restrictivos (0600); las contraseñas no se devuelven al navegador y los campos vacíos conservan la contraseña almacenada.

Antes de usar el módulo, define `NAS_ADMIN_TOKEN` como Secret en HomeDroid Deployments. El token protege tanto este módulo como la carga de configuración rclone. Sin token, la API de administración devuelve 503; un token incorrecto devuelve 401.

- **HTTP/dashboard:** puerto principal gestionado por Deployments; no se puede abrir ni publicar un puerto externo desde la aplicación.
- **WebDAV:** activa/desactiva y establece usuario/contraseña. Comparte el puerto HTTP mediante `/dav/`.
- **HTTPS:** activa/desactiva, configura puerto y rutas a la clave/certificado PEM. Los archivos deben existir y estar montados en el contenedor.
- **SFTP:** activa/desactiva, configura puerto, usuario, contraseña de al menos 12 caracteres y ruta a la clave privada de host persistente.

Al guardar, el panel indica que es necesario **reiniciar/redeploy** para aplicar cambios de HTTPS/SFTP y puertos. Además, los puertos TCP 3443/2222 deben publicarse explícitamente en HomeDroid Deployments; el panel no puede modificar el firewall, proxy ni la publicación de puertos de la plataforma. WebDAV usa Basic Auth y debe exponerse solo en LAN confiable o bajo HTTPS.

API administrativa: `GET /api/services/config` y `PUT /api/services/config`, ambos con `Authorization: Bearer <NAS_ADMIN_TOKEN>`. La respuesta GET omite las contraseñas.

## Funciones del panel/API

- Estado de salud y capacidad del filesystem activo.
- Selector separado de local, USB, volumen de red, repositorio adicional y nube configurada.
- Búsqueda, reproducción HTTP Range, descarga, mover y eliminar videos.
- Preferencia de destino persistida en `settings.json`.
- Los destinos remotos no montados se muestran deshabilitados y no se pueden activar.

Endpoints: `GET /healthz`, `GET /api/status`, `GET /api/storage`, `PUT /api/storage`, `GET /api/videos?q=`, `GET /api/videos/{ruta}/stream`, `GET /api/videos/{ruta}/download`, `POST /api/videos/move`, `DELETE /api/videos/{ruta}`.

## Servicios de red Node.js (sin Samba)

El servicio ya no necesita Samba, systemd, sudo ni herramientas de sistema para compartir archivos. Los protocolos se ejecutan desde el proceso Node.js:

- **HTTP:** panel/API en el puerto publicado por Deployments (3004).
- **HTTPS:** servidor TLS opcional en 3443, con certificado y clave PEM montados como secretos/archivos.
- **WebDAV:** sobre HTTP en `/dav/`, compatible con clientes WebDAV; soporta OPTIONS, PROPFIND, GET, HEAD, PUT, MKCOL, MOVE, COPY y DELETE. Requiere `NAS_WEBDAV_USER` y `NAS_WEBDAV_PASSWORD`.
- **SFTP:** servidor SSH/SFTP independiente (biblioteca Node `ssh2`) en 2222. Requiere `SFTP_ENABLED=true`, `NAS_SFTP_USER`, `NAS_SFTP_PASSWORD` (mínimo 12 caracteres) y `SFTP_HOST_KEY` con una clave privada OpenSSH persistente.

### Variables de Deployments

Configura las variables siguientes en el servicio. Los valores de contraseñas son **Secrets**, nunca los escribas en Git:

| Variable | Valor de ejemplo | Uso |
|---|---|---|
| `HOST` | `0.0.0.0` | Escucha HTTP |
| `PORT` | `3004` | Puerto HTTP principal |
| `NAS_DATA_DIR` | `/var/lib/nas-video` | Volumen persistente |\n| `NAS_ADMIN_TOKEN` | Secret largo aleatorio | Protege la carga de configuración rclone |
| `NAS_WEBDAV_USER` | `nasdav` | Usuario WebDAV |
| `NAS_WEBDAV_PASSWORD` | Secret | Contraseña WebDAV |
| `HTTPS_PORT` | `3443` | Puerto HTTPS |
| `HTTPS_KEY_FILE` | `/run/secrets/nas-key.pem` | Archivo PEM privado |
| `HTTPS_CERT_FILE` | `/run/secrets/nas-cert.pem` | Certificado PEM |
| `SFTP_ENABLED` | `true` | Habilita SFTP |
| `SFTP_HOST` | `0.0.0.0` | Interfaz SFTP |
| `SFTP_PORT` | `2222` | Puerto SSH/SFTP |
| `NAS_SFTP_USER` | `nassftp` | Usuario SFTP |
| `NAS_SFTP_PASSWORD` | Secret de 12+ caracteres | Contraseña SFTP |
| `SFTP_HOST_KEY` | `/var/lib/nas-video/ssh/host_ed25519` | Clave privada de host SSH persistente |\n| `SNMP_ENABLED` | `true` | Activa SNMPv2c |\n| `SNMP_HOST` | `0.0.0.0` | Interfaz UDP |\n| `SNMP_PORT` | `1161` | Puerto UDP |\n| `SNMP_COMMUNITY` | Secret de 16+ caracteres | Community SNMPv2c |\n| `SNMP_SYSNAME` | `nas-video` | Nombre del equipo |

Genera una clave de host en un entorno confiable y almacénala en el volumen persistente (no la regeneres en cada reinicio). Ejemplo de generación en Linux: `ssh-keygen -t ed25519 -N "" -f host_ed25519`. Monta el archivo en el contenedor/servicio y define `SFTP_HOST_KEY` con esa ruta. Si el entorno no permite persistencia de claves o puertos TCP adicionales, no habilites SFTP allí.

### Publicación de puertos en HomeDroid Deployments

1. Source Git: `pru3bad0s-creator/Nas`, branch `main`.
2. Runtime Node.js 20+, Build `npm run build`, Start `npm start`.
3. Publica HTTP TCP 3004 para el dashboard y API.
4. Si la plataforma permite puertos adicionales, publica TCP 3443 para HTTPS, TCP 2222 para SFTP y UDP 1161 para SNMP. No son rutas HTTP ni se deben mapear detrás de un proxy HTTP genérico.
5. Asigna un volumen persistente a `/var/lib/nas-video`; monta los archivos PEM y la clave SSH en rutas de solo lectura (excepto la clave persistente).
6. Añade las variables anteriores y los Secrets. Reinicia/redeploy para aplicar cambios.
7. Verifica `GET /healthz` y `GET /api/services/status`. El dashboard muestra si HTTPS, WebDAV y SFTP están habilitados por configuración.

**WebDAV URL:** `http://HOST:3004/dav/` (o `https://HOST:3443/dav/` si TLS está configurado).  
**SFTP:** host de Deployments, puerto 2222, protocolo SFTP, usuario y contraseña configurados.  
**HTTPS:** utiliza un certificado válido para el hostname; no uses certificados autofirmados en clientes de producción.

### Límites de la plataforma y seguridad

- HTTP y WebDAV comparten el puerto 3004; HTTPS y SFTP necesitan listeners TCP adicionales. Si HomeDroid Deployments solo expone un puerto HTTP, el panel y WebDAV funcionarán, pero HTTPS/SFTP no serán accesibles externamente hasta publicar sus puertos.
- HTTPS no se activa sin certificado y clave. No se genera un certificado autofirmado automáticamente.
- WebDAV usa autenticación Basic: úsalo únicamente detrás de HTTPS o en una LAN confiable; no envíes credenciales Basic por Internet en HTTP.
- SFTP requiere secreto fuerte y clave de host persistente. La implementación expone solo SFTP, no shell ni ejecución remota.
- El almacenamiento SFTP/WebDAV es el filesystem activo seleccionado en el panel.
- El workflow de GitHub Actions instala dependencias y ejecuta build/tests en cada push; la ejecución del último commit debe confirmarse en la pestaña Actions. CI no prueba puertos, TLS, SFTP ni WebDAV en la instancia real de Deployments.
- SMB/Samba queda fuera de esta arquitectura; Windows puede usar WebDAV o SFTP mediante clientes compatibles. La cámara Xiaomi solo podrá usar WebDAV/SFTP si su modelo/firmware los admite; si exige SMB, no será compatible con este servicio sin un servidor SMB externo.


## SNMPv2c nativo (solo lectura)

Se incorpora un agente SNMPv2c UDP en Node.js, sin snmpd ni dependencias externas. Actívalo desde el dashboard y configura puerto UDP, community (mínimo 16 caracteres) y sysName. Solo responde GET; no admite SET, traps ni SNMPv3. Puerto predeterminado UDP 1161 (no requiere bind privilegiado); publica UDP 1161 en Deployments, no TCP. OID: sysDescr .1.3.6.1.2.1.1.1.0; sysName .1.3.6.1.2.1.1.5.0; videos .1.3.6.1.4.1.55555.1.1.0; espacio libre .1.3.6.1.4.1.55555.1.2.0; modo .1.3.6.1.4.1.55555.1.3.0. SNMPv2c no cifra community; restringe el acceso a la LAN o red de gestión.


## Solución de arranque SFTP y despliegues antiguos

La versión 2.3.1 corrige la importación de `ssh2`: se utiliza `require('ssh2').Server` y los códigos SFTP v3 se definen localmente. No se debe desestructurar `sftp.STATUS_CODE` desde `require('ssh2')`, porque esa propiedad no existe en la exportación raíz de ssh2. Si los logs de Deployments aún muestran `nas-video@2.2.0` o la línea antigua `sftp:{STATUS_CODE,OPEN_MODE}`, la instancia está ejecutando un checkout/build anterior. Fuerza un redeploy desde la rama `main`, limpia la caché de build si existe y verifica en el log de arranque que aparezca `nas-video@2.3.1`. El runtime Node.js 26.15.1 no requiere cambiarse por este error. La clave de host SFTP debe existir, y las variables SFTP deben estar configuradas para que el listener se inicie.
