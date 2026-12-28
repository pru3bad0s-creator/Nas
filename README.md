# NAS Video Server

NAS local para centralizar videos, compartirlos por SMB con Windows y cámaras Xiaomi compatibles, y administrarlos desde una interfaz web.

> **Estado:** primera versión funcional en desarrollo (V1). El servidor está pensado para ejecutarse en un PC/mini-PC Linux dentro de la LAN mediante Docker Compose. No es un servicio cloud ni requiere exponer SMB a Internet.

## Funciones incluidas
- Compartición SMB para Windows y cámaras Xiaomi que admitan almacenamiento NAS mediante SMB.
- Panel web con estado del servicio y capacidad del almacenamiento.
- Listado, búsqueda, descarga, reproducción en navegador, movimiento y eliminación de videos.
- Selección entre almacenamiento local y una ruta remota previamente montada en el host.
- API REST y endpoint de salud.
- Validaciones de rutas para impedir path traversal y pruebas automatizadas básicas.

## Arquitectura
- **Samba:** acceso SMB/CIFS en TCP 445 para dispositivos de la LAN.
- **API:** FastAPI en TCP 8000; gestiona archivos bajo el directorio activo.
- **Web:** interfaz servida por FastAPI en TCP 8080.
- **Persistencia:** los videos permanecen en el volumen del host; SQLite/configuración no se usa para almacenar los videos.

## Requisitos
- Linux x86_64 o ARM64 con Docker Engine y Docker Compose plugin.
- Disco montado de forma estable.
- LAN privada; reserva DHCP recomendada para el servidor.
- Para cámaras Xiaomi: confirmar el modelo y firmware. La compatibilidad NAS no es universal. En varios modelos la cámara transfiere clips desde la microSD al NAS cuando corresponde; no implica necesariamente grabación continua directa.

## Inicio rápido
1. Copiar `.env.example` a `.env` y cambiar credenciales SMB.
2. Crear carpetas persistentes:
   ```bash
   sudo mkdir -p ./data/videos ./data/remote
   sudo chown -R 1000:1000 ./data
   ```
3. Ejecutar:
   ```bash
   docker compose up -d --build
   docker compose ps
   curl http://localhost:8000/health
   ```
4. Abrir `http://IP_DEL_SERVIDOR:8080`.
5. En Windows, abrir `\\IP_DEL_SERVIDOR\Videos` e iniciar sesión con las credenciales SMB configuradas.

## Cámara Xiaomi
En Mi Home, configurar el almacenamiento NAS usando la IP del servidor, recurso compartido `Videos`, usuario y contraseña SMB. La cámara y NAS deben estar en la misma LAN. Insertar microSD cuando el modelo la requiera. Si la cámara no detecta el recurso, comprobar SMB, credenciales, permisos y compatibilidad del modelo/firmware.

## Almacenamiento remoto
El modo remoto no crea una conexión SMB saliente por sí solo. Se debe montar primero el recurso remoto en el host Linux (por ejemplo, CIFS en `/mnt/nas-remote`) y mapearlo en el contenedor mediante `REMOTE_STORAGE_PATH`. Después se cambia el modo desde el panel o API. Cambiar de ubicación **no migra archivos**: evita que una selección accidental mueva o borre grandes volúmenes de datos sin validación.

Ejemplo de montaje host (adaptar credenciales y recurso; preferir un archivo credentials con permisos 600):
```bash
sudo mount -t cifs //192.168.1.20/Videos /mnt/nas-remote -o credentials=/root/.smb-credentials,vers=3.0,uid=1000,gid=1000
```

## API
- `GET /health` — salud.
- `GET /api/status` — capacidad y ubicación activa.
- `GET /api/videos` — listado; acepta `q`.
- `GET /api/videos/{path:path}/download` — descarga.
- `DELETE /api/videos/{path:path}` — eliminación.
- `POST /api/videos/move` — mover dentro del almacenamiento activo.
- `GET /api/storage` y `PUT /api/storage` — consultar/cambiar `local|remote`.

La documentación interactiva de FastAPI está en `/docs`.

## Seguridad y límites
- Cambiar las credenciales de ejemplo antes de iniciar.
- No publicar TCP 445 ni el panel/API directamente en Internet. Para acceso remoto usar VPN (WireGuard/Tailscale) y controles adicionales.
- El panel inicial no incorpora autenticación web; mantenerlo en una LAN confiable o detrás de un proxy autenticado.
- La papelera y restauración no están incluidas aún: la eliminación es permanente.
- El modo remoto requiere un montaje válido del host.
- El servidor no convierte formatos ni sincroniza automáticamente entre ubicaciones.
- Hacer backup independiente; RAID no es backup.

## Validación
```bash
docker compose config
docker compose up -d --build
curl -f http://localhost:8000/health
python -m pytest
```

Ver [docs/TEST_PLAN.md](docs/TEST_PLAN.md) y [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
