# Despliegue local

## Recomendación de host
PC o mini-PC Linux conectado por Ethernet al router y con disco de datos dedicado. Windows puede acceder al recurso SMB; no se recomienda alojar el servidor en un servicio PaaS porque las cámaras requieren SMB dentro de la LAN y almacenamiento persistente local.

## Pasos
1. Instalar Docker Engine y el plugin Compose.
2. Clonar el repositorio y crear `.env` desde `.env.example`.
3. Definir una contraseña SMB larga y única. No reutilizar credenciales personales.
4. Crear `data/videos` y `data/remote`; asignar permisos para el UID/GID configurado.
5. Ejecutar `docker compose config` y revisar los puertos.
6. Ejecutar `docker compose up -d --build`.
7. Verificar `http://HOST:8000/health`, panel `http://HOST:8080` y SMB `\\HOST\Videos`.

## Ubicación remota
Montar el recurso remoto en el host, por ejemplo en `/mnt/nas-remote`, y sustituir el volumen `./data/remote:/data/remote` por `/mnt/nas-remote:/data/remote` en Compose. No activar modo remoto hasta confirmar el montaje. La selección cambia la raíz usada por la API, no sincroniza ni migra los datos.

## Puertos
| Puerto | Servicio | Uso |
|---|---|---|
| TCP 445 | Samba | Windows y cámaras compatibles |
| TCP 8080 | Web | Panel de administración |
| TCP 8000 | FastAPI | API y salud |

Restringir los tres puertos a la LAN mediante firewall. SMB no debe exponerse a Internet.

## Operación
- `docker compose logs -f api samba`
- `docker compose restart`
- `docker compose down` (no elimina `./data`)
- Backup periódico de `data/videos` y del montaje remoto.
