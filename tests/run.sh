#!/bin/sh
# Pruebas de ZBERoutes. Uso: sh tests/run.sh   (desde la raíz del repo)
# Requisitos: Node 18+; para la prueba e2e, Playwright con Chromium y el paquete jszip
# (variables opcionales: PLAYWRIGHT_BROWSERS_PATH, NODE_PATH, JSZIP_DIR).
set -e
cd "$(dirname "$0")"
node --check ../worker/resolver.js
node extract.js
node --check .build/main.js
node test_geo.js
node test_links.js
node test_worker.mjs
[ "$1" = "--rapido" ] || node e2e.js
