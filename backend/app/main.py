import json
import os
import shutil
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

BASE_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = Path(os.getenv("NAS_DATA_DIR", str(BASE_DIR / "data"))).expanduser().resolve()
LOCAL_ROOT = Path(os.getenv("LOCAL_STORAGE_PATH", str(DATA_DIR / "videos"))).expanduser().resolve()
REMOTE_ROOT = Path(os.getenv("REMOTE_STORAGE_PATH", str(DATA_DIR / "remote"))).expanduser().resolve()
CONFIG_FILE = DATA_DIR / "settings.json"
ALLOWED_EXTENSIONS = {".mp4", ".mkv", ".avi", ".mov", ".m4v", ".webm", ".mpeg", ".mpg"}

for root in (LOCAL_ROOT,):
    root.mkdir(parents=True, exist_ok=True)
DATA_DIR.mkdir(parents=True, exist_ok=True)

def load_mode() -> str:
    env_mode = os.getenv("ACTIVE_STORAGE")
    if env_mode in {"local", "remote"}:
        return env_mode
    try:
        mode = json.loads(CONFIG_FILE.read_text(encoding="utf-8")).get("mode", "local")
        return mode if mode in {"local", "remote"} else "local"
    except (OSError, ValueError, AttributeError):
        return "local"

ACTIVE_STORAGE = load_mode()
app = FastAPI(title="NAS Video", version="1.1.0", description="NAS local: gestión de videos y almacenamiento SMB.")

class StorageSelection(BaseModel):
    mode: Literal["local", "remote"]

class MoveRequest(BaseModel):
    source: str = Field(min_length=1, max_length=1024)
    destination: str = Field(min_length=1, max_length=1024)

def active_root() -> Path:
    return LOCAL_ROOT if ACTIVE_STORAGE == "local" else REMOTE_ROOT

def remote_is_ready() -> bool:
    return REMOTE_ROOT.exists() and os.path.ismount(REMOTE_ROOT)

def safe_path(root: Path, relative: str) -> Path:
    if not relative or "\x00" in relative:
        raise HTTPException(status_code=400, detail="Ruta no válida")
    candidate = (root / relative).resolve()
    try:
        candidate.relative_to(root.resolve())
    except ValueError:
        raise HTTPException(status_code=400, detail="Ruta fuera del almacenamiento permitido")
    if candidate == root.resolve():
        raise HTTPException(status_code=400, detail="Se requiere una ruta de archivo")
    return candidate

def video_files(root: Path):
    if not root.exists():
        return []
    files = []
    for path in root.rglob("*"):
        try:
            if path.is_file() and path.suffix.lower() in ALLOWED_EXTENSIONS:
                files.append(path)
        except OSError:
            continue
    return sorted(files, key=lambda p: p.stat().st_mtime, reverse=True)

def persist_mode(mode: str):
    temporary = CONFIG_FILE.with_suffix(".tmp")
    temporary.write_text(json.dumps({"mode": mode}, ensure_ascii=False), encoding="utf-8")
    temporary.replace(CONFIG_FILE)

@app.get("/health")
@app.get("/healthz")
def health():
    root = active_root()
    return {
        "status": "ok",
        "service": "nas-video",
        "version": app.version,
        "storage_mode": ACTIVE_STORAGE,
        "storage_writable": os.access(root, os.W_OK) if root.exists() else False,
    }

@app.get("/api/status")
def status():
    root = active_root()
    if not root.exists():
        raise HTTPException(status_code=503, detail="El almacenamiento activo no está disponible")
    usage = shutil.disk_usage(root)
    return {
        "service": "healthy",
        "storage_mode": ACTIVE_STORAGE,
        "storage_path": str(root),
        "total_bytes": usage.total,
        "used_bytes": usage.used,
        "free_bytes": usage.free,
        "video_count": len(video_files(root)),
        "remote_mounted": remote_is_ready(),
    }

@app.get("/api/storage")
def get_storage():
    return {
        "mode": ACTIVE_STORAGE,
        "local_available": LOCAL_ROOT.exists() and os.access(LOCAL_ROOT, os.W_OK),
        "remote_available": remote_is_ready(),
        "remote_mounted": remote_is_ready(),
    }

@app.put("/api/storage")
def set_storage(selection: StorageSelection):
    global ACTIVE_STORAGE
    if selection.mode == "remote" and not remote_is_ready():
        raise HTTPException(status_code=409, detail="El almacenamiento remoto no está montado en el host.")
    if selection.mode == "local" and not LOCAL_ROOT.exists():
        raise HTTPException(status_code=503, detail="El almacenamiento local no está disponible.")
    persist_mode(selection.mode)
    ACTIVE_STORAGE = selection.mode
    return {"mode": ACTIVE_STORAGE, "note": "Solo cambia la ubicación activa; no migra ni copia archivos."}

@app.get("/api/videos")
def list_videos(q: str | None = Query(default=None, max_length=200)):
    root = active_root()
    if not root.exists():
        raise HTTPException(status_code=503, detail="Almacenamiento no disponible")
    items = []
    for path in video_files(root):
        try:
            rel = path.relative_to(root).as_posix()
            if q and q.casefold() not in rel.casefold():
                continue
            stat = path.stat()
            items.append({"path": rel, "name": path.name, "size_bytes": stat.st_size,
                          "modified": stat.st_mtime, "extension": path.suffix.lower()})
        except OSError:
            continue
    return {"items": items, "count": len(items), "storage_mode": ACTIVE_STORAGE}

def require_video(path: Path):
    if not path.is_file() or path.suffix.lower() not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=404, detail="Video no encontrado")

@app.get("/api/videos/{relative_path:path}/download")
def download_video(relative_path: str):
    path = safe_path(active_root(), relative_path)
    require_video(path)
    return FileResponse(path, filename=path.name, media_type="application/octet-stream")

@app.get("/api/videos/{relative_path:path}/stream")
def stream_video(relative_path: str):
    path = safe_path(active_root(), relative_path)
    require_video(path)
    media = "video/mp4" if path.suffix.lower() == ".mp4" else "application/octet-stream"
    return FileResponse(path, media_type=media)

@app.delete("/api/videos/{relative_path:path}")
def delete_video(relative_path: str):
    path = safe_path(active_root(), relative_path)
    require_video(path)
    path.unlink()
    return {"deleted": relative_path, "permanent": True}

@app.post("/api/videos/move")
def move_video(request: MoveRequest):
    root = active_root()
    source = safe_path(root, request.source)
    destination = safe_path(root, request.destination)
    require_video(source)
    if destination.exists():
        raise HTTPException(status_code=409, detail="El destino ya existe")
    if destination.suffix.lower() not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=400, detail="El destino debe conservar una extensión de video admitida")
    destination.parent.mkdir(parents=True, exist_ok=True)
    try:
        shutil.move(str(source), str(destination))
    except OSError as exc:
        raise HTTPException(status_code=500, detail=f"No se pudo mover el archivo: {exc}")
    return {"moved": request.source, "to": request.destination}

frontend_dir = BASE_DIR / "frontend"
if frontend_dir.is_dir():
    app.mount("/", StaticFiles(directory=str(frontend_dir), html=True), name="frontend")
