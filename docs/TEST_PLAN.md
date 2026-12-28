# Plan de pruebas V1

| ID | Prueba | Resultado esperado |
|---|---|---|
| NAS-001 | `docker compose config` | Configuración válida y variables requeridas resueltas |
| NAS-002 | `GET /health` | HTTP 200 y status ok |
| NAS-003 | Acceso Windows a `\\HOST\Videos` | Autenticación y lectura/escritura |
| NAS-004 | Crear MP4 de prueba | Aparece en el panel y API |
| NAS-005 | Descargar video | Archivo descargado íntegro |
| NAS-006 | Reproducir MP4 | Navegador reproduce si el códec es compatible |
| NAS-007 | Mover archivo a subcarpeta | Archivo aparece en destino |
| NAS-008 | Eliminar archivo | Desaparece; eliminación permanente |
| NAS-009 | Ruta con `../` | API rechaza con HTTP 400 |
| NAS-010 | Activar remoto sin mount | API rechaza con HTTP 409 |
| NAS-011 | Reiniciar contenedores | Videos persisten en volumen |
| NAS-012 | Cámara Xiaomi compatible | Detecta recurso SMB y transfiere clips |
| NAS-013 | Desconectar disco | Se detecta degradación; validar manualmente antes de reanudar |
| NAS-014 | Disco lleno | Escrituras fallan sin corromper datos existentes |

Las pruebas NAS-003, NAS-012, NAS-013 y NAS-014 requieren un entorno físico real; no se consideran aprobadas por existir código. Antes de usar datos importantes, ejecutar una prueba de escritura, lectura y restauración de backup.
