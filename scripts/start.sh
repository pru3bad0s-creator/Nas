#!/bin/sh
set -eu
ROOT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
cd "$ROOT_DIR"
VENV_DIR="${VENV_DIR:-$ROOT_DIR/.venv}"
PYTHON_BIN="${PYTHON_BIN:-$VENV_DIR/bin/python}"
PORT="${PORT:-3004}"
HOST="${HOST:-0.0.0.0}"
if [ ! -x "$PYTHON_BIN" ]; then
  echo "[NAS] ERROR: no existe el Python del entorno virtual: $PYTHON_BIN" >&2
  echo "[NAS] Ejecuta primero el Build: sh scripts/build.sh" >&2
  exit 1
fi
exec "$PYTHON_BIN" -m uvicorn app.main:app --app-dir "$ROOT_DIR/backend" --host "$HOST" --port "$PORT" --proxy-headers
