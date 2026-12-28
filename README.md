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
| `LOCAL_STORAGE_PATH` | Sobrescribe la carpeta local de videos |
| `REMOTE_STORAGE_PATH` | Punto de montaje de volumen remoto SMB/NFS/USB |
| `NAS_REPOSITORY_PATH` | Segundo volumen/carpeta montada |
| `NAS_USB_MOUNT_ROOTS` | Prefijos de detección de USB |
| `NAS_CLOUD_MOUNTS` | JSON: IDs de proveedor a puntos de montaje rclone |

## Funciones del panel/API

- Estado de salud y capacidad del filesystem activo.
- Selector separado de local, USB, volumen de red, repositorio adicional y nube configurada.
- Búsqueda, reproducción HTTP Range, descarga, mover y eliminar videos.
- Preferencia de destino persistida en `settings.json`.
- Los destinos remotos no montados se muestran deshabilitados y no se pueden activar.

Endpoints: `GET /healthz`, `GET /api/status`, `GET /api/storage`, `PUT /api/storage`, `GET /api/videos?q=`, `GET /api/videos/{ruta}/stream`, `GET /api/videos/{ruta}/download`, `POST /api/videos/move`, `DELETE /api/videos/{ruta}`.

## Acceso de archivos: HTTP, WebDAV, HTTPS y SFTP

El servicio de archivos se ejecuta dentro del proceso Node.js; no necesita Samba, systemd, sudo ni un demonio SMB en el host.

- **HTTP:** `http://HOST:3004/files/` permite navegar, descargar y subir archivos mediante `PUT`.
- **WebDAV:** `http://HOST:3004/dav/` implementa `OPTIONS`, `PROPFIND`, `GET`, `HEAD`, `PUT`, `DELETE`, `MKCOL`, `MOVE` y `COPY`. Comparte el puerto HTTP 3004.
- **HTTPS:** listener TLS nativo opcional. Define `NAS_TLS_KEY_FILE`, `NAS_TLS_CERT_FILE` y opcionalmente `NAS_HTTPS_PORT` (default 3443). Los certificados deben existir y ser legibles por el proceso Node.
- **SFTP:** servidor SSH/SFTP opcional dentro de Node.js mediante la biblioteca mantenida `ssh2`. Activa `NAS_SFTP_ENABLED=true`, define `NAS_SFTP_USER`, `NAS_SFTP_PASSWORD` (mínimo 12 caracteres) y opcionalmente `NAS_SFTP_PORT` (default 2222). Se genera una clave Ed25519 persistente en `NAS_DATA_DIR/sftp_host_ed25519`; protege el volumen persistente y verifica la huella del host en el primer acceso.

### Credenciales y seguridad

HTTP/WebDAV requieren `NAS_FILE_USER` y `NAS_FILE_PASSWORD`. Si no están definidos, el endpoint responde 503 y no expone archivos. La autenticación básica debe usarse sobre HTTPS en redes no confiables. SFTP usa autenticación por contraseña y comparación de credenciales en tiempo constante. No publiques estos puertos en Internet sin TLS, firewall y controles adicionales.

Endpoints de servicio: `GET /api/services` informa el estado de HTTP, WebDAV, HTTPS y SFTP. WebDAV y HTTP comparten el filesystem activo seleccionado en el panel; SFTP usa exactamente el mismo destino. La API de videos existente permanece disponible.

**Compatibilidad:** Windows 11 puede acceder por WebDAV o HTTP; SFTP requiere un cliente SFTP. Las cámaras Xiaomi varían por modelo y firmware: si un modelo exige SMB, no podrá conectarse directamente a WebDAV/SFTP. Esta alternativa elimina la dependencia de Samba, pero no garantiza compatibilidad con cámaras que solo implementan SMB.

## Seguridad y límites

- API sin autenticación propia: limitar a LAN confiable o proteger mediante proxy/autenticación de Deployments.
- No almacenar secretos cloud en GitHub ni en el frontend.
- Un cambio de destino solo cambia la ubicación activa; no realiza migración, replicación ni backup.
- GitHub Actions valida build y pruebas Node. No valida USB físico, OAuth, rclone, montaje real, SMB host ni cámara.


## SMB integrado con Windows y cámaras

El panel administra credenciales Samba y permite guardar `rclone.conf` mediante un helper privilegiado instalado en el host. Las aplicaciones cliente (Windows y cámara Xiaomi compatible) no requieren instalar Samba ni software adicional: usan SMB integrado; Samba se ejecuta únicamente en el servidor/host que publica el NAS. El mismo campo `NAS_ADMIN_TOKEN` protege ambas operaciones. Configura NAS_ADMIN_TOKEN como secreto en Deployments y ejecuta `sudo bash scripts/install-samba-host.sh USUARIO_RUNTIME_NODE` en un host Debian/Ubuntu, reemplazando el argumento por el usuario Linux real del proceso Node.js con systemd, apt y permisos de administrador. El helper queda instalado como root y sudo solo permite ejecutar ese helper específico. La contraseña se entrega a smbpasswd y no se persiste en la aplicación. El recurso HOMEDROID_NAS apunta a la ubicación activa mediante un enlace simbólico administrado por el servicio.

Si HomeDroid Deployments ejecuta la aplicación en un contenedor aislado sin acceso a systemd/sudo ni a la red del host, el SMB debe instalarse en el host de Deployments por separado; declarar TCP 445 en el manifiesto no crea el servidor SMB. No exponer el puerto 445 a Internet.
