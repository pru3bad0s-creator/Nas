#!/bin/sh
set -eu
PYTHON_BIN="${PYTHON_BIN:-python3}"
VENV_DIR="${VENV_DIR:-.venv}"
echo "[NAS] Python:"
"$PYTHON_BIN" --version
if [ ! -x "$VENV_DIR/bin/python" ]; then
  echo "[NAS] Creando entorno virtual en $VENV_DIR"
  "$PYTHON_BIN" -m venv "$VENV_DIR"
fi
echo "[NAS] Instalando dependencias dentro del entorno virtual"
"$VENV_DIR/bin/python" -m pip install --disable-pip-version-check -r backend/requirements.txt
echo "[NAS] Build completado"
"$VENV_DIR/bin/python" -c "import fastapi, uvicorn; print('FastAPI', fastapi.__version__, '| Uvicorn', uvicorn.__version__)"
