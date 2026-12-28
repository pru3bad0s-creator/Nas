# Plan de pruebas NAS Video 1.1

| ID | Prueba | Resultado esperado | Tipo |
|---|---|---|---|
| NAS-001 | `npm run build` Node.js 20 | Sin errores de sintaxis | CI |
| NAS-002 | GET /healthz | HTTP 200 y status ok | API |
| NAS-003 | GET /api/status | Capacidad y almacenamiento activo | API |
| NAS-004 | Crear MP4 en directorio persistente | Aparece en listado | Host/API |
| NAS-005 | Descargar video | Contenido íntegro | API |
| NAS-006 | Reproducir MP4 | Navegador reproduce si el códec es compatible | Manual |
| NAS-007 | Mover/renombrar video | Archivo aparece en destino | API |
| NAS-008 | Eliminar video | Se elimina con confirmación; operación permanente | API |
| NAS-009 | Ruta ../ o symlink fuera de raíz | API rechaza acceso | Seguridad |
| NAS-010 | Seleccionar remoto sin montaje | HTTP 409 | API |
| NAS-011 | Reiniciar Deployment | Videos y modo activo persisten | Plataforma |
| NAS-012 | Windows SMB | Lectura y escritura en \\HOST\Videos | LAN físico |
| NAS-013 | Cámara Xiaomi compatible | Detecta recurso y transfiere clips | LAN físico |
| NAS-014 | Desconectar disco | Operación falla de forma controlada | Host físico |
| NAS-015 | Disco lleno | Error controlado; archivos previos permanecen | Host físico |

NAS-012 a NAS-015 requieren infraestructura física. No se consideran aprobadas por pasar pruebas unitarias.
\n| NAS-016 | Primer inicio sin configuración | Selecciona local persistente por defecto | API/CI |\n| NAS-017 | Credenciales rclone sin token admin | HTTP 503/401; no se guarda el archivo | API/CI |\n| NAS-018 | Carga rclone.conf con token válido | Helper valida remotos y guarda archivo con modo 0600 | Host físico |\n| NAS-019 | Selección USB local | Solo permite unidad montada; conserva datos locales separados | Host físico |\n| NAS-020 | Google Drive montado por rclone | Aparece como remoto seleccionable y permite lectura/escritura | Host físico |\n