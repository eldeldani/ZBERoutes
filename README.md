# ZBERoutes

Aplicación web para el móvil que calcula rutas de A a B **evitando los puntos de un mapa** (por defecto, las cámaras de la ZBE de Barcelona). Está pensada para usarla en moto: pantalla grande, navegación paso a paso con voz y sin instalar nada.

**Úsala aquí:** https://eldeldani.github.io/ZBERoutes/

## Qué hace

- **Evita los puntos** de los archivos `maps/*.kml` y `.kmz`: se carga todo lo que haya en esa carpeta. También puedes añadir archivos a mano desde Ajustes.
- **Origen y destino** por dirección (con autocompletado mientras escribes), tocando el mapa o con tu posición. Se pueden intercambiar.
- **Navegación en directo**: tu posición en el mapa, instrucciones giro a giro, avisos de voz, recálculo si te sales de la ruta y aviso de llegada. Mantiene la pantalla encendida.
- **Navegación libre** (botón 🧭 Libre): sin origen ni destino, sigue tu posición (abajo, con el mapa en tu sentido de marcha) y solo muestra algo cuando hay una cámara por delante. A **menos de 500 m** sale un aviso discreto (banner pequeño, sin voz) con el botón **Desvío**, que calcula una ruta que evita la cámara hasta un punto 400 m más allá y, al llegar, vuelve solo al modo libre. A **menos de 200 m** el aviso pasa a rojo, con voz y vibración. Solo cuenta lo que está en tu sentido de marcha y no repite el aviso de la misma cámara.
- **Rutas alternativas**: «Ver ruta» pide hasta 3 rutas que evitan los puntos. Se eligen con las pestañas bajo el mapa o tocando la ruta gris; «Navegar» sigue la elegida. Si el servicio no admite alternativas para ese trayecto, calcula solo la mejor y lo avisa.
- **Posición suave**: tu punto se desliza entre lecturas del GPS (no da saltos), se pega a la carretera cuando vas por la ruta y se descartan las lecturas muy imprecisas o imposibles.
- **Vista 3D**: en navegación tu posición va abajo al centro y el mapa se inclina como en Google Maps. El botón 3D/2D la quita si va justa de rendimiento. En navegación la voz se activa/desactiva con un botón pequeño del mapa.
- **Mapa en el sentido de la marcha**: en navegación (con ruta o libre) el mapa gira para que tu rumbo quede siempre arriba. El botón 🧭 Rumbo/Norte vuelve al norte arriba y al revés. Con el mapa girado se bloquea el arrastre y se usan los botones ＋ －.
- **Favoritos** (casa, parking…): se guardan en el navegador, se pueden renombrar, exportar e importar. Pulsación larga en el mapa para guardar un punto.
- **Importar desde Google Maps**: pega un enlace de ruta o de un sitio en el campo de origen o destino. La app lee el origen y el destino y calcula su propia ruta evitando los puntos. Las paradas intermedias se ignoran, y se te avisa de cuántas.
- **Tema según la luz** (Ajustes → Tema): usa el sensor de luz del dispositivo si el navegador lo permite (oscuro por debajo de ~20 lux, claro por encima de ~60) y, si no, cambia según el amanecer y el atardecer en tu posición.
- **Exportar GPX**, tema claro/oscuro y **app instalable** (PWA). En Chrome también aparece en Compartir de Google Maps.

## Cómo se usa

1. Abre la página y entra en **Ajustes**.
2. Pega tu **clave gratuita de HeiGIT / OpenRouteService** ([registro](https://account.heigit.org/)). Se guarda solo en tu navegador, sin cifrar.
3. Escribe o toca origen y destino, y pulsa **Ver ruta** o **Navegar**.

### Enlaces cortos de Google Maps (`maps.app.goo.gl`)

Un navegador no puede abrirlos, así que hace falta un resolvedor gratuito en Cloudflare. Las instrucciones están al principio de [`worker/resolver.js`](worker/resolver.js). Cuando lo tengas, pega su dirección en Ajustes. Sin él, abre el enlace en el navegador y pega la dirección larga de la barra.

## Actualizar los puntos

Sustituye o añade archivos en [`maps/`](maps/) (KML o KMZ con puntos). La app los lista sola desde el repositorio, no hay que tocar código. No existe una fuente oficial de cámaras ZBE, así que conviene revisar de vez en cuando que el mapa esté al día. **Una cámara que no esté en el archivo no se evitará.**

[`maps/pendientes.json`](maps/pendientes.json) lista cámaras de Sant Cugat y El Prat que la prensa sitúa por calles pero sin coordenadas. La app las geocodifica con tu clave de HeiGIT (una sola vez, se guardan en el móvil) y las dibuja en naranja como puntos aproximados. Cornellà (5 cámaras) y la Av. del Canal del Prat no se incluyen porque no hay calles concretas.

## Cómo está hecho

- Un único [`index.html`](index.html) sin compilación, con Leaflet, OpenStreetMap y JSZip desde CDN.
- Rutas, geocodificación y autocompletado: API de HeiGIT (`api.heigit.org`), perfil `driving-car` con polígonos a evitar.
- Despliegue: GitHub Pages desde `main`. Cada cambio que se sube queda publicado.
- Pruebas: `sh tests/run.sh` (véase [`tests/README.md`](tests/README.md)).

## Limitaciones

- El perfil es de coche, no de moto: puede mandarte por vías no aptas o no aprovechar las permitidas solo a motos.
- Evitar puntos reduce el riesgo, pero no lo elimina: cerca del origen o del destino puede ser inevitable pasar junto a una cámara, y la app lo avisa.
- Los límites de la API gratuita de HeiGIT son diarios y limitan las búsquedas y rutas.
- No es una herramienta oficial ni un sustituto de la señalización: respeta siempre las normas de tráfico.


## Solo asfalto (estricto)

Por defecto (interruptor «Solo asfalto» en Ajustes) la app descarta cualquier ruta con más de 30 m de pista, camino o superficie sin asfaltar (se ignoran los 150 m junto al origen y al destino). Pide a HeiGIT el tipo de vía y la superficie de cada tramo; si la mejor ruta los lleva, prueba las alternativas y, si todas los llevan, bloquea esos tramos con pequeños cuadrados de 12 m y vuelve a pedir la ruta (hasta 6 veces). Si no consigue una ruta limpia, da un error en vez de mostrarla. Los vados se evitan siempre.

Limitaciones: depende de cómo esté etiquetado OpenStreetMap. Un camino sin superficie indicada no se detecta, y una carretera asfaltada mal etiquetada como pista puede provocar un rodeo o un «no hay ruta».

## Indicador de carril

A menos de 800 m de un giro, un desvío o una salida la app consulta OpenStreetMap (servicio Overpass, sin clave) por la etiqueta `turn:lanes` de la vía por la que llegas. Si hay datos, muestra bajo la instrucción los carriles con una flecha cada uno y resalta los válidos para tu maniobra; a unos 350 m lo dice también por voz («Usa el carril de la izquierda»). Si la vía no tiene carriles etiquetados, o todos valen, no muestra nada. Limitaciones: depende de que el mapa tenga los carriles etiquetados (más completo en ciudades grandes que en carreteras comarcales); la ruta no indica carriles por sí sola, y en vías de doble sentido solo se usan las etiquetas `:forward` o `:backward`.

## Mover el mapa durante la navegación

Con el mapa orientado a tu marcha puedes arrastrarlo con un dedo y hacer zoom con dos (el pellizco cambia el zoom de nivel en nivel). En cuanto lo mueves aparece **Centrar**; si no lo tocas durante 5 segundos, el mapa vuelve solo a tu posición (el zoom que dejaste se mantiene). Con el norte arriba el arrastre y el zoom son los normales de Leaflet y también activan Centrar.
