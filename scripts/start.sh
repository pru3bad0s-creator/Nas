#!/bin/sh
set -eu
PYTHON_BIN="${PYTHON_BIN:-python3}"
PORT="${PORT:-8787}"
HOST="${HOST:-0.0.0.0}"
exec "$PYTHON_BIN" -m uvicorn app.main:app --app-dir backend --host "$HOST" --port "$PORT" --proxy-headers
