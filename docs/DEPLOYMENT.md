# HomeDroid Deployments — NAS Video

## Aplicación

- Source: `pru3bad0s-creator/Nas`, branch `main`.
- Runtime: Node.js 20+.
- Build: `npm run build`.
- Start: `npm start`.
- Puerto: `3004` (Deployments debe inyectar `PORT=3004`).
- Health: `/healthz`.
- Volumen persistente: `/var/lib/nas-video`.

No usa Docker ni Python. Mantener persistente `NAS_DATA_DIR`.

## Separación de almacenamiento remoto

El proceso Node solo accede a carpetas. No implementa OAuth ni monta discos/nubes. El host debe montar USB, SMB/NFS o rclone antes de habilitar el destino. Variables:

- `REMOTE_STORAGE_PATH=/mnt/nas-remote`
- `NAS_REPOSITORY_PATH=/srv/nas-extra`
- `NAS_CLOUD_MOUNTS={"google-drive":"/mnt/cloud/google-drive","onedrive":"/mnt/cloud/onedrive"}`
- `NAS_USB_MOUNT_ROOTS=/media,/mnt,/run/media,/srv/usb`

Para Google Drive, carga el `rclone.conf` autorizado desde el panel (se guarda en `/var/lib/nas-video/rclone/rclone.conf`, permisos 0600; requiere `/usr/bin/rclone` en el host). Después, el administrador del host debe montar el remoto (ej. `rclone mount gdrive: /mnt/cloud/google-drive --config /var/lib/nas-video/rclone/rclone.conf --vfs-cache-mode writes --daemon`). El punto debe ser visible en el namespace del proceso Node. La configuración de Deployments debe permitir ese volumen/montaje; si no, el proveedor aparecerá no montado y no podrá seleccionarse.

No poner tokens, contraseñas o `rclone.conf` en GitHub. Asegurar permisos de lectura/escritura y caché para archivos grandes.

## SMB

Samba es un servicio separado en el host. Comparte la carpeta de videos local/remota según el montaje y publica TCP 445 solo en LAN. Un deployment aislado que no comparte el volumen con Samba no puede ofrecer el mismo recurso SMB.

## Validación

1. Deployment Running y `GET /healthz` HTTP 200.
2. `GET /api/storage` lista destinos; remotos sin montaje quedan deshabilitados.
3. Cambiar a un destino montado y comprobar lectura/escritura.
4. Probar streaming y mover archivo grande.
5. Probar OAuth y reconexión del montaje cloud.
6. Probar SMB desde Windows y, si aplica, desde el modelo Xiaomi exacto.

CI no reemplaza las pruebas en el host físico.
\nEl panel permite elegir almacenamiento local persistente o USB montado; los remotos (Google Drive/otros, SMB/NFS) se muestran solo cuando el host los monta y el proceso Node ve el punto de montaje. Las credenciales no deben ponerse en variables públicas ni en el repositorio. `NAS_ADMIN_TOKEN` es un secreto de Deployments y el panel debe usarse únicamente en LAN de confianza; HTTP no cifra el tráfico, por lo que no se debe cargar el archivo rclone.conf desde redes no confiables.\n