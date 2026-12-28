# Despliegue nativo en HomeDroid Deployments

## Configuración de la aplicación

- Runtime: Python 3.10 o superior.
- Build: `python3 -m pip install -r backend/requirements.txt`
- Start: `sh scripts/start.sh`
- Puerto: variable `PORT` de Deployments (fallback 8787).
- Health check: `/healthz`.
- Persistencia: asignar un volumen/directorio persistente a `NAS_DATA_DIR`.
- Valor sugerido para host local: `/var/lib/nas-video`.

No se usa Docker, Dockerfile ni Compose. El servicio web/API es un proceso nativo iniciado por Deployments.

## Host SMB

El Deployment HTTP no crea por sí solo un servidor SMB. En el host Linux de la misma LAN, instalar Samba una sola vez:

```bash
sudo sh scripts/install-samba-host.sh
```

Este paso requiere privilegios administrativos del host. Si Deployments se ejecuta en un entorno aislado sin acceso al host, el administrador de la plataforma debe habilitar el servicio Samba y el puerto TCP 445 en el host. No se puede sustituir SMB por HTTP para la configuración NAS de la cámara.

Asegurar que Samba y la aplicación usan exactamente el mismo directorio persistente. No usar rutas temporales del runtime.

## Comprobaciones

1. Deployment en estado Running.
2. `GET http://HOST:PORT/healthz` devuelve HTTP 200.
3. `GET /api/status` muestra capacidad y ruta persistente.
4. `smbclient -L localhost -U nasuser` enumera `Videos`.
5. Windows puede crear, leer y borrar un archivo de prueba.
6. La cámara Xiaomi detecta el recurso SMB (solo modelos compatibles).

No marcar SMB ni la cámara como validados hasta completar las pruebas físicas.
