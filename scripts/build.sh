#!/bin/sh
set -eu
node --version
node --check server.js
echo "[NAS] Build Node.js completado; no requiere instalar dependencias."
