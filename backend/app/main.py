import os
import shutil
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

LOCAL_ROOT = Path(os.getenv("LOCAL_STORAGE_PATH", "/data/local")).resolve()
REMOTE_ROOT = Path(os.getenv("REMOTE_STORAGE_PATH", "/data/remote")).resolve()
ACTIVE_STORAGE = os.getenv("ACTIVE_STORAGE", "local").lower()
if ACTIVE_STORAGE not in {"local", "remote"}:
    ACTIVE_STORAGE = "local"

for root in (LOCAL_ROOT, REMOTE_ROOT):
    root.mkdir(parents=True, exist_ok=True)

app = FastAPI(title="NAS Video API", version="1.0.0", description="Local video NAS management API")


class StorageSelection(BaseModel):
    mode: Literal["local", "remote"]


class MoveRequest(BaseModel):
    source: str = Field(min_length=1, max_length=1024)
    destination: str = Field(min_length=1, max_length=1024)


def active_root() -> Path:
    return LOCAL_ROOT if ACTIVE_STORAGE == "local" else REMOTE_ROOT


def safe_path(root: Path, relative: str) -> Path:
    candidate = (root / relative).resolve()
    try:
        candidate.relative_to(root.resolve())
    except ValueError:
        raise HTTPException(status_code=400, detail="Ruta fuera del almacenamiento permitido")
    if candidate == root.resolve():
        raise HTTPException(status_code=400, detail="Se requiere una ruta de archivo")
    return candidate


def video_files(root: Path):
    allowed = {".mp4", ".mkv", ".avi", ".mov", ".m4v", ".webm", ".mpeg", ".mpg"}
    if not root.exists():
        return []
    return sorted((p for p in root.rglob("*") if p.is_file() and p.suffix.lower() in allowed),
                  key=lambda p: p.stat().st_mtime, reverse=True)


@app.get("/health")
def health():
    return {"status": "ok", "service": "nas-api", "version": app.version}


@app.get("/api/status")
def status():
    root = active_root()
    usage = shutil.disk_usage(root)
    return {
        "service": "healthy",
        "storage_mode": ACTIVE_STORAGE,
        "storage_path": str(root),
        "total_bytes": usage.total,
        "used_bytes": usage.used,
        "free_bytes": usage.free,
        "video_count": len(video_files(root)),
        "remote_mounted": REMOTE_ROOT.exists() and os.path.ismount(REMOTE_ROOT),
    }


@app.get("/api/storage")
def get_storage():
    return {"mode": ACTIVE_STORAGE, "local_available": LOCAL_ROOT.exists(),
            "remote_available": REMOTE_ROOT.exists(), "remote_mounted": os.path.ismount(REMOTE_ROOT)}


@app.put("/api/storage")
def set_storage(selection: StorageSelection):
    global ACTIVE_STORAGE
    if selection.mode == "remote" and not REMOTE_ROOT.exists():
        raise HTTPException(status_code=409, detail="La ruta remota no está disponible")
    if selection.mode == "remote" and not os.path.ismount(REMOTE_ROOT):
        raise HTTPException(status_code=409, detail="Monte el recurso remoto en el host antes de activarlo")
    ACTIVE_STORAGE = selection.mode
    return {"mode": ACTIVE_STORAGE, "note": "Solo cambia la ubicación activa; no mueve archivos."}


@app.get("/api/videos")
def list_videos(q: str | None = Query(default=None, max_length=200)):
    root = active_root()
    items = []
    for path in video_files(root):
        rel = path.relative_to(root).as_posix()
        if q and q.casefold() not in rel.casefold():
            continue
        stat = path.stat()
        items.append({"path": rel, "name": path.name, "size_bytes": stat.st_size,
                      "modified": stat.st_mtime, "extension": path.suffix.lower()})
    return {"items": items, "count": len(items), "storage_mode": ACTIVE_STORAGE}


@app.get("/api/videos/{relative_path:path}/download")
def download_video(relative_path: str):
    path = safe_path(active_root(), relative_path)
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Video no encontrado")
    return FileResponse(path, filename=path.name, media_type="application/octet-stream")


@app.get("/api/videos/{relative_path:path}/stream")
def stream_video(relative_path: str):
    path = safe_path(active_root(), relative_path)
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Video no encontrado")
    return FileResponse(path, media_type="video/mp4" if path.suffix.lower() == ".mp4" else "application/octet-stream")


@app.delete("/api/videos/{relative_path:path}")
def delete_video(relative_path: str):
    path = safe_path(active_root(), relative_path)
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Video no encontrado")
    path.unlink()
    return {"deleted": relative_path}


@app.post("/api/videos/move")
def move_video(request: MoveRequest):
    root = active_root()
    source = safe_path(root, request.source)
    destination = safe_path(root, request.destination)
    if not source.is_file():
        raise HTTPException(status_code=404, detail="Archivo de origen no encontrado")
    if destination.exists():
        raise HTTPException(status_code=409, detail="El destino ya existe")
    destination.parent.mkdir(parents=True, exist_ok=True)
    try:
        shutil.move(str(source), str(destination))
    except OSError as exc:
        raise HTTPException(status_code=500, detail=f"No se pudo mover el archivo: {exc}")
    return {"moved": request.source, "to": request.destination}


frontend_dir = Path("/app/frontend")
if frontend_dir.exists():
    app.mount("/", StaticFiles(directory=frontend_dir, html=True), name="frontend")
