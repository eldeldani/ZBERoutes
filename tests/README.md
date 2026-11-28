# Pruebas

`sh tests/run.sh` ejecuta todo (`--rapido` salta la prueba en navegador).

- `test_geo.js`: geometría y navegación (distancias, proyección sobre la ruta, fuera de ruta, cámaras por delante).
- `test_links.js`: lector de enlaces de Google Maps.
- `test_worker.mjs`: Worker de Cloudflare con `fetch` simulado (dominios no permitidos, consentimiento, límites).
- `e2e.js`: la app completa en Chromium con Leaflet, GPS, voz y API simulados (no usa red real).

Lo que **no** cubren: el mapa real, el GPS real, la API real de HeiGIT ni Google real.
