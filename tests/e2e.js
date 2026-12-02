const { chromium } = require('playwright');
const fs = require('fs'), assert = require('assert');
const REPO = require('path').resolve(__dirname, '..');
const BUILD = __dirname + '/.build'; fs.mkdirSync(BUILD, { recursive: true });
const ORIGIN = 'https://eldeldani.github.io';
const KMLNAME = fs.readdirSync(REPO + '/maps').find(n => /\.kml$/i.test(n));
const kml = fs.readFileSync(REPO + '/maps/' + KMLNAME);
const firstPt = kml.toString().match(/<coordinates>\s*([-\d.]+),([-\d.]+)/);
const START = { lon: +firstPt[1], lat: +firstPt[2] };   // origen pegado a una cámara real del KML
const KEY = 'CLAVE_DE_PRUEBA';
const LONGURL = 'https://www.google.com/maps/dir/Sagrada+Fam%C3%ADlia/Pla%C3%A7a+de+Catalunya/@41.39,2.17,14z/data=!4m2!4m1!3e0';

const LSTUB = `(function(){
  const chain = () => { const o = {}; ['addTo','bindTooltip','fitBounds','panTo','invalidateSize','clearLayers','on','setStyle','closePopup','setContent','openOn','setLatLng'].forEach(k => o[k] = function(){ return o; }); return o; };
  const L = {}; window.__views = []; window.__h = {}; window.__markers = []; window.__popups = 0;
  L.latLng = (a, b) => ({ lat: a, lng: b });
  L.latLngBounds = () => ({});
  L.divIcon = o => o;
  L.tileLayer = chain; L.layerGroup = chain; L.circleMarker = chain; L.geoJSON = () => { const o = chain(); o.getBounds = () => ({}); return o; };
  L.popup = () => { window.__popups++; return chain(); };
  L.control = { zoom: chain };
  L.circle = () => { const o = chain(); o.setLatLng = () => o; o.setRadius = () => o; o.remove = () => {}; return o; };
  L.map = () => { const m = chain(); window.__lock = []; ['dragging','touchZoom','doubleClickZoom','scrollWheel'].forEach(k => m[k] = { enable: () => window.__lock.push(k + ':on'), disable: () => window.__lock.push(k + ':off') }); m.zoomIn = () => { window.__zoom = (window.__zoom || 0) + 1; }; m.zoomOut = () => { window.__zoom = (window.__zoom || 0) - 1; }; m.getCenter = () => ({ lat: 41.39, lng: 2.17 }); window.__pans = []; m.panBy = (v, o) => { window.__pans.push(v); return m; };
    m.setView = (ll, z) => { window.__views.push([ll, z]); return m; };
    m.on = (ev, fn) => { window.__h[ev] = fn; return m; }; return m; };
  L.marker = (ll, opts) => { const el = document.createElement('div'); el.innerHTML = '<div class="mer"><svg><path class="hd"></path></svg></div>';
    const o = chain(); o.iconClass = opts && opts.icon && opts.icon.className; o.isMe = o.iconClass === 'me-icon'; o.isFav = o.iconClass === 'fav-icon';
    o._ll = ll; o.getLatLng = () => o._ll; o.setLatLng = l => { o._ll = l; return o; };
    o.remove = () => { o.removed = true; }; o.getElement = () => el;
    const on = o.on; o.on = (ev, fn) => { o['_' + ev] = fn; return o; };
    window.__markers.push(o); return o; };
  window.L = L;
})();`;
const INIT = `
  window.AmbientLightSensor = class { constructor() { window.__als = this; this.illuminance = null; window.__alsStopped = false; } start() { window.__alsStarted = true; } stop() { window.__alsStopped = true; } };
  window.__spoken = []; window.__off = 0; const _n = Date.now.bind(Date); Date.now = () => _n() + window.__off;
  Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: function (t) { this.text = t; }, configurable: true });
  Object.defineProperty(window, 'speechSynthesis', { value: { speak: u => window.__spoken.push(u.text), cancel: () => {} }, configurable: true });
  let cb = null; window.__watching = false;
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: {
    watchPosition: s => { cb = s; window.__watching = true; return 7; },
    clearWatch: () => { cb = null; window.__watching = false; },
    getCurrentPosition: s => s({ coords: { latitude: ${START.lat}, longitude: ${START.lon} } }) } });
  window.__emit = (la, lo, acc, h, sp) => cb && cb({ coords: { latitude: la, longitude: lo, accuracy: acc, heading: h, speed: sp } });
  window.__emitTs = (la, lo, acc, h, sp, ts) => cb && cb({ timestamp: ts, coords: { latitude: la, longitude: lo, accuracy: acc, heading: h, speed: sp } });
`;

function orsRoute(from, withAlt) {
  const [lo0, la0] = from, mx = 1 / (111320 * Math.cos(la0 * Math.PI / 180)), my = 1 / 111320, c = [];
  for (let m = 0; m <= 2000; m += 50) c.push([lo0 + m * mx, la0]);
  for (let m = 50; m <= 1000; m += 50) c.push([lo0 + 2000 * mx, la0 + m * my]);
  const iT = 40, iE = c.length - 1;
  const fc = { type: 'FeatureCollection', features: [{ type: 'Feature', geometry: { type: 'LineString', coordinates: c },
    properties: { summary: { distance: 3000, duration: 360 }, segments: [{ steps: [
      { type: 11, instruction: 'Dirígete al este por Carrer A', way_points: [0, iT] },
      { type: 0, instruction: 'Gira a la izquierda en Carrer B', way_points: [iT, iE] },
      { type: 10, instruction: 'Has llegado a tu destino', way_points: [iE, iE] }] }] } }] };
  if (withAlt) { const alt = JSON.parse(JSON.stringify(fc.features[0])); alt.geometry.coordinates = alt.geometry.coordinates.map(([lo, la]) => [lo, la + 120 * my]); alt.properties.summary = { distance: 3400, duration: 480 }; fc.features.push(alt); }
  return fc;
}
const at = (m, off = 0) => { const mx = 1 / (111320 * Math.cos(START.lat * Math.PI / 180)), my = 1 / 111320;
  return m <= 2000 ? [START.lat + off * my, START.lon + m * mx] : [START.lat + (m - 2000) * my, START.lon + 2000 * mx + off * mx]; };

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, acceptDownloads: true });
  const page = await ctx.newPage();
  let altMode = 'ok', extraOn = false, trackMode = false, lanesOn = false; const resolverReqs = [], errors = [], reqs = [], acReqs = [], searchReqs = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.addInitScript(INIT);
  const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization,content-type', 'access-control-allow-methods': 'GET,POST,OPTIONS' };
  await ctx.route('**/*', async route => {
    const rq = route.request(), u = new URL(rq.url());
    if (rq.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    if (u.host === 'eldeldani.github.io') {
      if (u.pathname.endsWith('/maps/pendientes.json') && !extraOn) return route.fulfill({ contentType: 'application/json', body: '{"puntos":[]}' });
      const rel = decodeURIComponent(u.pathname.replace('/ZBERoutes/', '')) || 'index.html';
      const f = REPO + '/' + rel;
      if (u.pathname.startsWith('/ZBERoutes/') && fs.existsSync(f) && fs.statSync(f).isFile()) {
        const type = { html: 'text/html', json: 'application/json', png: 'image/png', kml: 'application/vnd.google-earth.kml+xml' }[rel.split('.').pop()] || 'application/octet-stream';
        return route.fulfill({ contentType: type, body: fs.readFileSync(f) });
      }
    }
    if (u.host === 'resolver.test') {
      resolverReqs.push(u.searchParams.get('u'));
      if (/FALLA/.test(u.searchParams.get('u'))) return route.fulfill({ status: 502, headers: CORS, json: { error: 'Google respondió 404' } });
      return route.fulfill({ headers: CORS, json: { url: LONGURL } });
    }
    if (u.host === 'overpass-api.de') { // vía de aproximación con carriles, hacia el este, alrededor del punto pedido
      const m = /around:25,([\d.]+),([\d.]+)/.exec(decodeURIComponent(rq.postData() || ''));
      if (!m || !lanesOn) return route.fulfill({ headers: CORS, json: { elements: [] } });
      const la = +m[1], lo = +m[2], mx = 1 / (111320 * Math.cos(la * Math.PI / 180));
      return route.fulfill({ headers: CORS, json: { elements: [{ type: 'way', tags: { highway: 'primary', oneway: 'yes', 'turn:lanes': 'left|through|through;right' },
        geometry: [-80, 80].map(d => ({ lat: la, lon: lo + d * mx })) }] } });
    }
    if (u.host === 'api.github.com') return route.fulfill({ headers: CORS, json: [{ name: KMLNAME }, { name: 'README.md' }] });
    if (u.host === 'cdnjs.cloudflare.com') {
      if (u.pathname.includes('leaflet.min.js')) return route.fulfill({ contentType: 'text/javascript', body: LSTUB });
      if (u.pathname.includes('jszip')) return route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(require.resolve('jszip/dist/jszip.min.js', { paths: [process.env.JSZIP_DIR || '/opt/npm-tools/node_modules', __dirname] })) });
      return route.fulfill({ contentType: 'text/css', body: '' });
    }
    if (u.host === 'api.heigit.org') {
      if (u.pathname.startsWith('/pelias/v1/autocomplete')) {
        const t = u.searchParams.get('text'); acReqs.push(t);
        if (t === 'pla') await new Promise(r => setTimeout(r, 900));
        return route.fulfill({ headers: CORS, json: { features: [1, 2, 3].map(i => ({ geometry: { coordinates: [2.17 + i / 100, 41.38] }, properties: { label: t + ' — resultado ' + i } })) } });
      }
      if (u.pathname.startsWith('/pelias/v1/search')) { const t = u.searchParams.get('text'); searchReqs.push(t);
        if (/^Sagrada/.test(t)) return route.fulfill({ headers: CORS, json: { features: [{ geometry: { coordinates: [2.1744, 41.4036] }, properties: { label: 'Sagrada Família, Barcelona' } }] } });
        if (/^Nadaquever/.test(t)) return route.fulfill({ headers: CORS, json: { features: [] } });
        return route.fulfill({ headers: CORS, json: { features: [{ geometry: { coordinates: [2.17, 41.387] }, properties: { label: 'Plaça de Catalunya, Barcelona' } }] } }); }
      const b = rq.postDataJSON(), polys = b.options && b.options.avoid_polygons ? b.options.avoid_polygons.coordinates.length : 0;
      if (altMode === 'reject' && b.alternative_routes) { reqs.push({ alt: true, rejected: true, polys }); return route.fulfill({ status: 400, headers: CORS, json: { error: { code: 2004, message: 'alternative routes not available' } } }); }
      reqs.push({ to: b.coordinates[1], alt: !!b.alternative_routes, auth: rq.headers()['authorization'], polys, instr: b.instructions, lang: b.language, from: b.coordinates[0], url: u.pathname });
      const fromStart = Math.abs(b.coordinates[0][0] - START.lon) < 1e-7 && Math.abs(b.coordinates[0][1] - START.lat) < 1e-7;
      if (polys === 131 && fromStart) return route.fulfill({ status: 404, headers: CORS, json: { error: { code: 2010, message: 'Could not find routable point' } } });
      if (trackMode) { // 'sucio': siempre va por pista; 'bloqueable': queda limpia en cuanto se envían cuadrados extra; 'alt': solo la alternativa es asfalto
        const fc = orsRoute(b.coordinates[0], true); if (!b.alternative_routes) fc.features.length = 1;
        const dirty = { waytype: { values: [[0, 30, 5], [30, 60, 3]] } };
        if (trackMode === 'sucio' || (trackMode === 'bloqueable' && polys <= 131) || trackMode === 'alt') fc.features[0].properties.extras = dirty;
        if ((trackMode === 'sucio' || (trackMode === 'bloqueable' && polys <= 131)) && fc.features[1]) fc.features[1].properties.extras = dirty;
        return route.fulfill({ headers: CORS, json: fc });
      }
      return route.fulfill({ headers: CORS, json: orsRoute(b.coordinates[0], !!b.alternative_routes) });
    }
    return route.fulfill({ status: 204, body: '' });
  });

  const txt = id => page.$eval('#' + id, e => e.textContent);
  const val = id => page.inputValue('#' + id);
  const spoken = () => page.evaluate(() => window.__spoken.slice());
  const emit = (la, lo, acc = 8, h = 90, sp = 13) => page.evaluate(a => window.__emit(...a), [la, lo, acc, h, sp]);
  const nav = () => page.evaluate(() => document.body.classList.contains('nav'));
  const sheetOpen = () => page.$eval('#sheet', e => !e.hidden);
  const sugg = () => page.$$eval('#sug .lb', bs => bs.map(b => b.textContent));
  const favNames = () => page.$$eval('#favlist .nm', ns => ns.map(n => n.textContent));
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('favs') || '[]'));
  const mapClick = (lat, lng) => page.evaluate(a => window.__h.click({ latlng: { lat: a[0], lng: a[1] } }), [lat, lng]);
  const settle = () => page.waitForTimeout(250);

  await page.goto(ORIGIN + '/ZBERoutes/');
  await page.waitForFunction(() => /Mapas cargados/.test(document.getElementById('msg').textContent), null, { timeout: 8000 });
  const count = await txt('count');
  console.log('1) KML desde maps/ vía API de GitHub:', count, '|', await txt('msg'));
  assert(/131 puntos/.test(count), count);
  assert(/Añade tu clave/.test(await txt('msg')), 'sin clave avisa');
  const manifest = await page.evaluate(async () => (await (await fetch('manifest.json')).json()).display);
  assert.strictEqual(manifest, 'standalone');

  // Toques en el mapa sin campo activo: primero A, luego B; después se borran con la ✕
  await mapClick(41.4, 2.15); assert.strictEqual(await val('qa'), 'Punto del mapa'); assert.strictEqual(await txt('msg'), 'Ahora toca el destino (B)');
  await mapClick(41.42, 2.19); assert.strictEqual(await val('qb'), 'Punto del mapa'); assert.strictEqual(await txt('msg'), 'Listo: pulsa Navegar o Ver ruta');
  await page.click('#xa'); await page.click('#xb');
  assert.strictEqual(await val('qa'), ''); assert.strictEqual(await val('qb'), '');
  console.log('1b) Toques en el mapa y botones ✕: OK');

  await page.click('#cfg'); assert(await sheetOpen());
  await page.fill('#key', KEY); await page.dispatchEvent('#key', 'change'); await page.click('#sheet-x');
  assert(!(await sheetOpen()));
  await page.fill('#qb', 'Plaça de Catalunya'); await page.press('#qb', 'Enter');
  await page.waitForFunction(() => /Destino fijado/.test(document.getElementById('msg').textContent));
  console.log('2) Dirección de destino (Enter):', await val('qb'));
  assert.deepStrictEqual(searchReqs, ['Plaça de Catalunya']);

  // --- Autocompletado ---
  acReqs.length = 0;
  await page.fill('#qa', ''); await page.type('#qa', 'pl', { delay: 40 }); await page.waitForTimeout(600);
  assert.strictEqual(acReqs.length, 0, 'con 2 letras no consulta');
  await page.type('#qa', 'a', { delay: 40 }); await page.waitForTimeout(500);       // 'pla' sale y tarda 900 ms
  await page.type('#qa', 'ça', { delay: 40 });                                      // sigues escribiendo
  await page.waitForFunction(() => document.querySelector('#sug button'), null, { timeout: 4000 });
  await page.waitForTimeout(1200);                                                  // llega la respuesta vieja
  console.log('2b) Autocompletado, peticiones:', JSON.stringify(acReqs), '| sugerencias:', JSON.stringify(await sugg()));
  assert.deepStrictEqual(acReqs, ['pla', 'plaça'], 'una por pausa al teclear, no una por letra');
  assert.deepStrictEqual(await sugg(), ['plaça — resultado 1', 'plaça — resultado 2', 'plaça — resultado 3'], 'solo se ven las del texto actual');
  await page.fill('#qa', ''); await page.type('#qa', 'plaça', { delay: 20 }); await page.waitForTimeout(700);
  assert.strictEqual(acReqs.length, 2, 'la misma búsqueda sale de la caché');
  await page.click('#sug button:nth-child(2)');
  assert.strictEqual(await val('qa'), 'plaça — resultado 2');
  assert.strictEqual(await txt('msg'), 'Origen fijado'); assert.deepStrictEqual(await sugg(), []);
  await page.waitForTimeout(600);
  assert.strictEqual(acReqs.length, 2, 'elegir una sugerencia no lanza otra consulta');
  await page.fill('#qb', 'Plaça de Catalunya'); await page.press('#qb', 'Enter');
  await page.waitForFunction(() => /Destino fijado/.test(document.getElementById('msg').textContent));
  await page.waitForTimeout(600);
  assert.strictEqual(acReqs.length, 2, 'Enter anula el autocompletado en espera');
  console.log('   caché, mínimo de letras, elegir sugerencia y Enter: OK');

  // --- Navegación ---
  await page.click('#go');
  assert(await nav(), 'debe entrar en modo navegación');
  assert.strictEqual(await txt('go'), 'Parar');
  assert(await page.evaluate(() => window.__watching), 'debe vigilar la posición');
  assert(!(await page.isVisible('#top')), 'la tarjeta de búsqueda se oculta al navegar');
  assert((await spoken()).includes('Navegación iniciada'));
  await emit(...at(0));
  try { await page.waitForFunction(() => document.getElementById('nd').textContent !== '', null, { timeout: 6000 }); }
  catch (e) { console.log('DEBUG msg:', await txt('msg'), '| reqs:', JSON.stringify(reqs), '| errors:', errors); throw e; }
  console.log('3) Peticiones a la API:', reqs.map(r => r.polys + ' polígonos').join(' -> '));
  assert.strictEqual(reqs.length, 2, 'intento + reintento'); assert.strictEqual(reqs[0].polys, 131); assert(reqs[1].polys < 131);
  assert(reqs.every(r => r.auth === KEY && r.instr === true && r.lang === 'es' && r.url === '/openrouteservice/v2/directions/driving-car/geojson'));
  assert(Math.abs(reqs[0].from[1] - START.lat) < 1e-6, 'sale de la posición GPS');
  console.log('   aviso en pantalla:', await txt('msg'));
  console.log('   banner:', await txt('nic'), await txt('nd'), '|', await txt('nt'));
  assert(/ojo: 3 punto\(s\) junto al origen/.test(await txt('msg')));
  assert.strictEqual(await txt('nt'), 'Gira a la izquierda en Carrer B');
  assert.strictEqual(await txt('nic'), '⬅');
  assert((await spoken()).includes('Ruta calculada'));
  assert(await page.evaluate(() => window.__views.some(v => v[1] === 17)), 'zoom 17 al seguirte');
  await page.screenshot({ path: BUILD + '/nav.png' });

  await emit(...at(600)); await settle(); await emit(...at(1500)); await settle();
  console.log('4) A 500 m del giro:', await txt('nd'), '|', await txt('msg'));
  assert.strictEqual(await txt('nd'), '500 m'); assert(/^1\.5 km/.test(await txt('msg')));
  await emit(...at(1700)); await settle();
  await emit(...at(1960)); await settle();
  const sp = await spoken(); console.log('   voz:', JSON.stringify(sp.slice(-2)));
  assert(sp.includes('En 300 metros, gira a la izquierda en Carrer B'), 'aviso a 300 m');
  assert(sp.includes('Gira a la izquierda en Carrer B'), 'aviso a <70 m');
  assert.strictEqual(sp.filter(s => s.includes('Carrer B')).length, 2, 'cada aviso una sola vez');
  await emit(...at(1960)); await settle();
  assert.strictEqual((await spoken()).filter(s => s.includes('Carrer B')).length, 2, 'no repite');
  await emit(...at(2200)); await settle();
  console.log('5) Tras el giro:', await txt('nic'), await txt('nd'), '|', await txt('nt'));
  assert.strictEqual(await txt('nt'), 'Has llegado a tu destino');
  const rot = await page.evaluate(() => window.__markers.filter(m => m.isMe && !m.removed).pop().getElement().querySelector('.mer').style.transform);
  console.log('6) Flecha según el rumbo de la ruta (tramo norte):', rot); assert.strictEqual(rot, 'rotate(0deg)');

  // CAR) Indicador de carril antes de una maniobra, con datos de OpenStreetMap (turn:lanes)
  await page.evaluate(() => { spoken = {}; route.lanes = {}; });
  lanesOn = true;
  await emit(...at(1300), 8, 90, 12); await settle();   // a 700 m del giro a la izquierda: pide los carriles
  await page.waitForSelector('#lanes:not([hidden]) .ln', { timeout: 4000 });
  assert.deepStrictEqual(await page.$$eval('#lanes .ln', ns => ns.map(n => n.className.includes('ok'))), [true, false, false]);
  assert.deepStrictEqual(await page.$$eval('#lanes .ln', ns => ns.map(n => n.textContent)), ['⬅', '⬆', '⬆➡']);
  await emit(...at(1700), 8, 90, 12); await settle();   // a 300 m: aviso de voz con el carril
  assert((await spoken()).some(t => /Usa el carril de la izquierda/.test(t)), 'voz: ' + JSON.stringify(await spoken()));
  await emit(...at(2050), 8, 90, 12); await settle();   // pasado el giro: el indicador desaparece
  assert.strictEqual(await page.isVisible('#lanes'), false);
  lanesOn = false; await page.evaluate(() => { spoken = {}; route.lanes = {}; });
  await emit(...at(1300), 8, 90, 12); await settle(); await emit(...at(1500), 8, 90, 12); await settle();
  assert.strictEqual(await page.isVisible('#lanes'), false, 'sin datos de carriles no se muestra nada');
  console.log('CAR1) Carriles: se piden a 800 m, se resalta el válido, avisa por voz y se oculta sin datos: OK');

  // MV) Mover el mapa a mano en navegación: arrastre y pellizco con el mapa girado, botón Centrar y vuelta automática a los 5 s
  const fvis2 = () => page.$eval('#follow', e => getComputedStyle(e).display !== 'none');
  assert.strictEqual(await fvis2(), false);
  await page.evaluate(() => { window.__pans.length = 0; });
  await page.mouse.move(200, 300); await page.mouse.down(); await page.mouse.move(230, 300, { steps: 3 }); await page.mouse.move(260, 300, { steps: 3 }); await page.mouse.up();
  const pn = await page.evaluate(() => window.__pans.reduce((a, v) => [a[0] + v[0], a[1] + v[1]], [0, 0]));
  assert(pn[0] > -1 && pn[0] < 1 && Math.abs(pn[1] + 60 / Math.cos(0)) < 2, 'arrastrar 60 px a la derecha con el mapa mirando al este: ' + JSON.stringify(pn));
  assert.strictEqual(await fvis2(), true); assert.strictEqual(await txt('follow'), '🎯Centrar');
  const z0 = await page.evaluate(() => window.__zoom || 0);
  await page.evaluate(() => { const w = document.getElementById('mapwrap'), ev = (t, id, x) => w.dispatchEvent(new PointerEvent(t, { pointerId: id, clientX: x, clientY: 300, bubbles: true }));
    ev('pointerdown', 11, 100); ev('pointerdown', 12, 200); [250, 300, 350, 400].forEach(x => ev('pointermove', 12, x)); ev('pointerup', 12, 400); ev('pointerup', 11, 100); });
  assert((await page.evaluate(() => window.__zoom || 0)) - z0 >= 1, 'pellizco hacia fuera: zoom in');
  await page.waitForTimeout(5400);
  assert.strictEqual(await fvis2(), false, 'a los 5 s vuelve a centrarse y se oculta Centrar');
  await page.mouse.move(200, 300); await page.mouse.down(); await page.mouse.move(240, 330, { steps: 4 }); await page.mouse.up();
  assert.strictEqual(await fvis2(), true); await page.click('#follow'); assert.strictEqual(await fvis2(), false, 'el botón centra al momento');
  console.log('MV1) Arrastre y pellizco con el mapa girado; Centrar aparece al moverlo y vuelve solo a los 5 s: OK');

  const before = reqs.length;
  await page.evaluate(() => window.__off += 25000);
  for (let i = 0; i < 3; i++) { await emit(...at(2400 + i * 10, 300)); await settle(); }
  await page.waitForFunction(() => !/Recalculando/.test(document.getElementById('msg').textContent), null, { timeout: 5000 });
  await settle();
  console.log('7) Fuera de ruta -> peticiones extra:', reqs.length - before, '| voz:', (await spoken()).slice(-2).join(' / '));
  assert(reqs.length > before, 'debe recalcular');
  assert((await spoken()).includes('Recalculando ruta'));
  const reFrom = reqs[reqs.length - 1].from, off = at(2420, 300);
  assert(Math.abs(reFrom[1] - off[0]) < 1e-6 && Math.abs(reFrom[0] - off[1]) < 1e-6, 'recalcula desde donde estás');
  assert.strictEqual(reqs[reqs.length - 1].polys, 131, 'el recálculo también esquiva todos los puntos');
  assert.strictEqual(await txt('nt'), 'Gira a la izquierda en Carrer B', 'nueva ruta con sus pasos');

  const rt2 = reqs[reqs.length - 1].from, my = 1 / 111320, mx = 1 / (111320 * Math.cos(rt2[1] * Math.PI / 180));
  await emit(rt2[1] + 960 * my, rt2[0] + 2000 * mx); await settle();
  await emit(rt2[1] + 985 * my, rt2[0] + 2000 * mx); await settle();
  console.log('8) Llegada:', await txt('msg'), '| modo nav:', await nav());
  assert(/llegado/i.test(await txt('msg'))); assert(!(await nav()));
  assert((await spoken()).includes('Has llegado a tu destino'));
  assert(!(await page.evaluate(() => window.__watching)), 'deja de vigilar el GPS');
  assert(await page.isVisible('#top'), 'vuelve la tarjeta de búsqueda');

  await page.click('#voice'); assert.strictEqual(await page.getAttribute('#voice', 'aria-pressed'), 'false'); assert.strictEqual(await txt('voice'), '🔇Voz');
  await page.click('#voice'); assert.strictEqual(await page.getAttribute('#voice', 'aria-pressed'), 'true'); assert.strictEqual(await txt('voice'), '🔊Voz');
  await page.click('#go'); await emit(...at(0)); await settle();
  assert(await nav()); await page.click('#go');
  assert(!(await nav())); assert.strictEqual(await txt('msg'), 'Navegación detenida');
  console.log('9) Parar y botón de voz: OK');

  // Ya no hay botón Seguir: "Centrar" solo aparece al arrastrar el mapa mientras navegas
  const fvis = () => page.$eval('#follow', e => getComputedStyle(e).display !== 'none');
  assert.strictEqual(await fvis(), false);
  await page.click('#free'); await emit(...at(0)); await settle();
  assert.strictEqual(await fvis(), false);
  await page.evaluate(() => window.__h.dragstart()); assert.strictEqual(await fvis(), true); assert.strictEqual(await txt('follow'), '🎯Centrar');
  await page.click('#follow'); assert.strictEqual(await fvis(), false);
  await page.click('#go'); assert(!(await nav()));
  console.log('10) Centrar solo tras arrastrar el mapa, sin botón Seguir: OK');

  // ================= FAVORITOS =================
  // P1: guardar el origen con la ☆ y un toque en "Casa"
  assert.strictEqual(await txt('fa'), '☆');
  await page.click('#fa'); assert(await sheetOpen()); assert.strictEqual(await val('favname'), 'plaça — resultado 2');  // propone el texto del campo (hasta la primera coma)
  await page.click('#favquick [data-n="Casa"]');
  assert(!(await sheetOpen()), 'guarda y cierra'); assert.strictEqual(await txt('msg'), 'Guardado en favoritos: Casa');
  assert.strictEqual(await txt('fa'), '★');
  let st = await stored(); assert.strictEqual(st.length, 1); assert.strictEqual(st[0].name, 'Casa');
  assert(Math.abs(st[0].lat - 41.38) < 1e-6 && Math.abs(st[0].lng - 2.19) < 1e-6);
  assert.strictEqual(await page.evaluate(() => window.__markers.filter(m => m.isFav).length), 1, 'marcador en el mapa');
  console.log('F1) Guardar con ☆ + chip Casa: OK', JSON.stringify(st[0]));

  // P3: borrar el origen y elegir "Casa" de la lista que sale al enfocar el campo vacío
  await page.click('#xa'); assert.strictEqual(await val('qa'), ''); assert.strictEqual(await txt('fa'), '☆');
  await page.click('#qa');
  assert.deepStrictEqual(await sugg(), ['Mi ubicación', 'Casa'], 'campo vacío: mi ubicación + favoritos');
  await page.click('#sug button:nth-child(2)');
  assert.strictEqual(await val('qa'), 'Casa'); assert.strictEqual(await txt('msg'), 'Origen fijado'); assert.strictEqual(await txt('fa'), '★');
  console.log('F2) Elegir favorito al enfocar el campo: OK');

  // P4: al escribir, el favorito sale al instante y luego llegan las direcciones
  const ac0 = acReqs.length;
  await page.fill('#qa', ''); await page.type('#qa', 'cas', { delay: 10 }); await page.waitForTimeout(120);
  assert.deepStrictEqual(await sugg(), ['Casa'], 'favorito inmediato, sin esperar a la API'); assert.strictEqual(acReqs.length, ac0);
  await page.waitForTimeout(800);
  assert.deepStrictEqual(await sugg(), ['Casa', 'cas — resultado 1', 'cas — resultado 2', 'cas — resultado 3']);
  // P5: Enter con el nombre exacto elige el favorito sin gastar búsqueda
  const s0 = searchReqs.length, a1 = acReqs.length;
  await page.fill('#qa', 'casa'); await page.press('#qa', 'Enter'); await settle();
  assert.strictEqual(await val('qa'), 'Casa'); assert.strictEqual(searchReqs.length, s0); assert.strictEqual(acReqs.length, a1);
  console.log('F3) Favorito inmediato y Enter con nombre exacto (sin gastar cuota): OK');

  // P6: "Guardar mi ubicación" como Parking desde la hoja de favoritos
  await page.click('#favs'); assert.deepStrictEqual(await favNames(), ['Casa']);
  await page.click('#favhere'); assert.strictEqual(await page.$eval('#sheet-title', e => e.textContent), 'Guardar favorito');
  await page.click('#favquick [data-n="Parking"]');
  assert(await sheetOpen()); assert.deepStrictEqual(await favNames(), ['Casa', 'Parking'], 'vuelve a la lista');
  st = await stored(); const pk = st.find(f => f.name === 'Parking');
  assert(Math.abs(pk.lat - START.lat) < 1e-5 && Math.abs(pk.lng - START.lon) < 1e-5, 'Parking en mi posición');
  assert.strictEqual(await page.$$eval('#favlist .ic', ns => ns.map(n => n.textContent).join('')), '🏠🅿️');
  await page.click('#sheet-x');
  console.log('F4) Guardar mi ubicación como Parking (iconos 🏠 🅿️): OK');

  // P7: guardar otro punto con el mismo nombre actualiza el favorito (cambias la moto de sitio)
  await page.click('#fb'); assert.strictEqual(await val('favname'), 'Plaça de Catalunya');
  await page.fill('#favname', 'parking'); await page.press('#favname', 'Enter');
  st = await stored(); assert.strictEqual(st.length, 2, 'sin duplicados'); const pk2 = st.find(f => /parking/i.test(f.name));
  assert(Math.abs(pk2.lat - 41.387) < 1e-6 && Math.abs(pk2.lng - 2.17) < 1e-6, 'coordenadas actualizadas'); assert.strictEqual(pk2.name, 'parking');
  console.log('F5) Mismo nombre = actualiza posición, sin duplicar: OK');

  // P8: renombrar; P9: borrar con doble toque
  await page.click('#favs'); await page.click('[aria-label="Renombrar Casa"]');
  assert.strictEqual(await val('favname'), 'Casa'); await page.fill('#favname', 'Casa Dani'); await page.press('#favname', 'Enter');
  assert.deepStrictEqual(await favNames(), ['Casa Dani', 'parking']);
  assert(Math.abs((await stored())[0].lat - 41.38) < 1e-6, 'al renombrar conserva las coordenadas');
  await page.click('[aria-label="Borrar parking"]'); assert.strictEqual(await txt('favlist').then(t => /¿Borrar\?/.test(t)), true);
  assert.deepStrictEqual(await favNames(), ['Casa Dani', 'parking'], 'un toque no borra');
  await page.click('[aria-label="Borrar parking"]');
  assert.deepStrictEqual(await favNames(), ['Casa Dani']); assert.strictEqual((await stored()).length, 1);
  console.log('F6) Renombrar y borrar (doble toque): OK');
  await page.click('#sheet-x');

  // P10: mantener pulsado el mapa guarda ese punto; el "click" que sigue se ignora
  await page.evaluate(() => window.__h.contextmenu({ latlng: { lat: 41.41, lng: 2.2 } }));
  assert(await sheetOpen()); const qbBefore = await val('qb');
  await mapClick(41.5, 2.3); assert.strictEqual(await val('qb'), qbBefore, 'el click tras la pulsación larga no mueve nada');
  await page.fill('#favname', 'Gasolinera Repsol'); await page.press('#favname', 'Enter');
  assert(!(await sheetOpen())); await page.click('#favs');
  assert.deepStrictEqual(await favNames(), ['Casa Dani', 'Gasolinera Repsol']);
  assert.strictEqual(await page.$$eval('#favlist .ic', ns => ns.map(n => n.textContent).join('')), '🏠⛽');
  console.log('F7) Pulsación larga en el mapa -> favorito con icono ⛽: OK');

  // P11: exportar e importar (con entradas inválidas y un nombre malicioso)
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#favexp')]);
  const exported = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
  assert.strictEqual(dl.suggestedFilename(), 'favoritos.json'); assert.deepStrictEqual(exported.map(f => f.name), ['Casa Dani', 'Gasolinera Repsol']);
  await page.setInputFiles('#favimp', { name: 'f.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify([
    { name: 'Válido', lat: 41.4, lng: 2.2 }, { name: 'Lat texto', lat: '41', lng: 2 }, { name: 'Fuera', lat: 999, lng: 2 },
    { name: '', lat: 1, lng: 1 }, { name: '<img src=x onerror=window.__xss=1>', lat: 41.5, lng: 2.1 }, 'basura', null])) });
  await page.waitForFunction(() => /importados/.test(document.getElementById('msg').textContent));
  assert.strictEqual(await txt('msg'), '2 favoritos importados', 'solo las 2 entradas válidas');
  assert.deepStrictEqual(await favNames(), ['Casa Dani', 'Gasolinera Repsol', 'Válido', '<img src=x onerror=window.__xss=1>']);
  assert.strictEqual(await page.$$eval('#favlist img', n => n.length), 0, 'el nombre se muestra como texto, no como HTML');
  assert.strictEqual(await page.evaluate(() => window.__xss), undefined, 'no se ejecuta código');
  await page.click('#sheet-x');
  await page.evaluate(() => window.__markers.filter(m => m.isFav).forEach(m => m._click && m._click()));
  assert(await page.evaluate(() => window.__popups) >= 4, 'cada marcador abre su ventana');
  console.log('F8) Exportar/importar, validación y nombres con HTML: OK');
  // persistencia: tras recargar siguen ahí
  await page.reload(); await page.waitForFunction(() => /Mapas cargados/.test(document.getElementById('msg').textContent));
  assert.strictEqual((await stored()).length, 4); await page.click('#favs'); assert.strictEqual((await favNames()).length, 4); await page.click('#sheet-x');
  console.log('F9) Siguen guardados al recargar la página: OK');

  // ================= INTERFAZ =================
  // Intercambiar origen/destino y estrellas
  await page.fill('#qa', ''); await page.type('#qa', 'plaça', { delay: 10 }); await page.waitForSelector('#sug .sg:nth-child(3)'); await page.click('#sug button:nth-child(1)');
  await page.click('#qb'); await page.click('#sug button:nth-child(2)');         // 1.º "Mi ubicación"; 2.º el primer favorito: Casa Dani
  assert.strictEqual(await val('qb'), 'Casa Dani'); const [va, vb] = [await val('qa'), await val('qb')];
  await page.click('#swap'); assert.strictEqual(await val('qa'), vb); assert.strictEqual(await val('qb'), va);
  assert.strictEqual(await txt('fa'), '★'); assert.strictEqual(await txt('fb'), '☆'); assert.strictEqual(await txt('msg'), 'Origen y destino intercambiados');
  console.log('U1) Intercambiar origen/destino (y estrellas): OK');

  // Tras borrar un campo, el siguiente toque en el mapa lo rellena
  await page.click('#xb'); assert.strictEqual(await txt('msg'), 'Destino borrado');
  await mapClick(41.45, 2.2); assert.strictEqual(await val('qb'), 'Punto del mapa'); assert.strictEqual(await val('qa'), 'Casa Dani');
  console.log('U2) Toque en el mapa rellena el campo vacío activo: OK');

  // "Ver ruta" sin origen: sale de donde estás
  await page.click('#xa'); const r0 = reqs.length;
  await page.click('#calc'); await page.waitForFunction(() => /km ·/.test(document.getElementById('msg').textContent));
  assert.strictEqual(await val('qa'), 'Mi ubicación'); assert(reqs.length > r0);
  assert(Math.abs(reqs[r0].from[1] - START.lat) < 1e-6, 'origen = GPS'); assert(/ojo: no se evitan 3/.test(await txt('msg')));
  await page.click('#xa'); await page.click('#xb'); await page.click('#calc'); assert.strictEqual(await txt('msg'), 'Indica primero el destino');
  console.log('U3) Ver ruta sin origen usa mi posición: OK');

  // Tema
  await page.click('#cfg'); await page.selectOption('#theme', 'dark');
  assert.strictEqual(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
  assert.strictEqual(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(23, 24, 26)');
  assert.strictEqual(await page.evaluate(() => localStorage.getItem('theme')), 'dark');
  await page.screenshot({ path: BUILD + '/cfg-dark.png' });
  await page.selectOption('#theme', 'light'); assert.strictEqual(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(244, 246, 248)');
  await page.selectOption('#theme', 'auto'); assert.strictEqual(await page.evaluate(() => document.documentElement.dataset.theme), undefined);
  await page.click('#sheet-x');
  console.log('U4) Tema oscuro/claro/automático: OK');


  // ---- Importar enlaces de Google Maps ----
  const clearAll = async () => { await page.click('#xa'); await page.click('#xb'); };
  const waitMsg = re => page.waitForFunction(r => new RegExp(r).test(document.getElementById('msg').textContent), re.source, { timeout: 5000 });
  const lk0 = searchReqs.length;
  await clearAll();
  // L1: enlace largo con coordenadas exactas en data= -> no gasta búsquedas
  await page.fill('#qb', 'https://www.google.com/maps/dir/Plaça+de+Catalunya,+Barcelona/Sagrada+Família,+Barcelona/@41.39,2.16,14z/data=!4m8!4m7!1m2!2m2!1d2.1700!2d41.3870!1m2!2m2!1d2.1744!2d41.4036!3e0');
  await waitMsg(/Importado de Google Maps/);
  assert.strictEqual(searchReqs.length, lk0, 'con coordenadas no busca');
  assert(/Plaça de Catalunya/.test(await val('qa')) && /Sagrada/.test(await val('qb')), await val('qa') + ' | ' + await val('qb'));
  assert(!/ignoré/.test(await txt('msg')));
  const lkr = reqs.length; await page.click('#calc'); await page.waitForFunction(() => /km ·/.test(document.getElementById('msg').textContent));
  assert(reqs.length > lkr, 'calcula la ruta importada');
  console.log('L1) Enlace largo con coordenadas: importa A y B sin buscar y calcula:', await txt('msg'));

  // L2: enlace corto sin resolvedor -> explica qué hacer y limpia el campo
  await clearAll();
  await page.fill('#qb', 'https://maps.app.goo.gl/AbC123');
  await waitMsg(/resolvedor/);
  assert.strictEqual(await val('qb'), ''); assert.strictEqual(resolverReqs.length, 0);
  console.log('L2) Enlace corto sin resolvedor: avisa y limpia:', await txt('msg'));

  // L3: con resolvedor, enlace corto -> nombres buscados por la API
  await page.click('#cfg'); await page.fill('#resolver', 'https://resolver.test/'); await page.dispatchEvent('#resolver', 'change'); await page.click('#sheet-x');
  assert.strictEqual(await page.evaluate(() => localStorage.getItem('resolver')), 'https://resolver.test/');
  const lk1 = searchReqs.length;
  await page.fill('#qb', 'Mira esta ruta https://maps.app.goo.gl/AbC123 gracias');
  await waitMsg(/Importado de Google Maps/);
  assert.deepStrictEqual(resolverReqs, ['https://maps.app.goo.gl/AbC123']);
  assert.deepStrictEqual(searchReqs.slice(lk1), ['Sagrada Família', 'Plaça de Catalunya']);
  assert.strictEqual(await val('qa'), 'Sagrada Família, Barcelona'); assert.strictEqual(await val('qb'), 'Plaça de Catalunya, Barcelona');
  console.log('L3) Enlace corto + resolvedor: A/B por nombre:', await txt('msg'));

  // L4: Enter con un enlace pegado en A (misma ruta)
  await clearAll(); await page.fill('#qa', 'https://maps.app.goo.gl/XyZ'); await page.press('#qa', 'Enter');
  await waitMsg(/Importado/); assert.strictEqual(await val('qb'), 'Plaça de Catalunya, Barcelona');
  console.log('L4) Pegar en el campo A también importa la ruta completa: OK');

  // L5: error del resolvedor -> mensaje y campo limpio
  await clearAll(); await page.fill('#qb', 'https://maps.app.goo.gl/FALLA');
  await waitMsg(/^Error: Google respondió 404/); assert.strictEqual(await val('qb'), '');
  console.log('L5) Fallo del resolvedor: mensaje claro:', await txt('msg'));

  // L6: tu ubicación como origen (campo A vacío) + paradas intermedias ignoradas
  await clearAll();
  await page.fill('#qb', 'https://www.google.com/maps/dir//Sagrada+Fam%C3%ADlia/@41.4,2.17,15z/data=!4m5!4m4!1m0!1m1!4e1');
  await waitMsg(/Importado de Google Maps: tu posición → Sagrada/); assert.strictEqual(await val('qa'), '');
  await clearAll();
  await page.fill('#qb', 'https://www.google.com/maps/dir/Sagrada+Fam%C3%ADlia/Plaça+X/Plaça+Y/Plaça+de+Catalunya/@41,2,10z');
  await waitMsg(/ignoré 2 paradas intermedias/);
  console.log('L6) Origen vacío = mi posición; paradas intermedias ignoradas y avisadas: OK');

  // L7: enlace de un sitio rellena solo el campo donde se pega
  await clearAll(); await page.fill('#qb', 'https://www.google.com/maps/place/Casa+Batlló/@41.3916,2.1649,17z/data=!3m1!4b1!4m6!3m5!1s0x1:0x2!8m2!3d41.3917!4d2.1650');
  await waitMsg(/Importado de Google Maps: destino/); assert.strictEqual(await val('qa'), '');
  assert.strictEqual(await txt('fb'), '☆');
  console.log('L7) Enlace de un sitio: solo destino:', await txt('msg'));

  // L8: nombre que no existe -> error, sin dejar medio importado
  await clearAll(); await page.fill('#qb', 'https://www.google.com/maps/dir/Nadaquever+xyz/Sagrada+Fam%C3%ADlia/');
  await waitMsg(/^Error: No encontré «Nadaquever xyz»/); assert.strictEqual(await val('qb'), '');
  console.log('L8) Nombre inexistente: error claro:', await txt('msg'));

  // L9: texto que no es un enlace sigue yendo al autocompletado
  await clearAll(); const lkac = acReqs.length; await page.fill('#qb', 'Carrer de Mallorca'); await page.waitForSelector('#sug .sg');
  assert(acReqs.length > lkac && !/Error|Importado/.test(await txt('msg')));
  console.log('L9) Texto normal: sigue el autocompletado: OK');

  // L10: compartir desde la app de Google Maps (share target) -> /ZBERoutes/?text=...
  await page.goto(ORIGIN + '/ZBERoutes/?title=Ruta&text=' + encodeURIComponent('Ruta a casa https://maps.app.goo.gl/Share99'));
  await waitMsg(/Importado de Google Maps/);
  assert.strictEqual(resolverReqs[resolverReqs.length - 1], 'https://maps.app.goo.gl/Share99');
  assert.strictEqual(await val('qb'), 'Plaça de Catalunya, Barcelona'); assert(!/text=/.test(page.url()), 'limpia la URL');
  const sh = await page.evaluate(async () => (await (await fetch('manifest.json')).json()).share_target);
  assert.strictEqual(sh.method, 'GET'); assert.strictEqual(sh.params.text, 'text');
  console.log('L10) Compartir a la app (share target) + manifest: OK');


  // ---- Navegación libre + mapa en el sentido de la marcha ----
  const frTr = () => page.$eval('#map', el => el.style.transform);
  const frRot = () => frTr().then(t => { const m = t.match(/rotate\((-?[\d.]+)deg\)/); return m ? -parseFloat(m[1]) : null; });
  const frCams = async () => (await spoken()).filter(t => /^Atención, cámara a/.test(t));
  const hasRot = () => page.evaluate(() => document.body.classList.contains('rot'));
  const warn = () => page.$eval('#nav', el => el.classList.contains('warn'));
  await page.evaluate(() => { window.__spoken.length = 0; });
  const fr0 = reqs.length;
  await page.click('#free');
  assert(await nav() && await page.evaluate(() => window.__watching), 'modo libre activo con GPS');
  assert.strictEqual(await txt('go'), 'Parar'); assert.strictEqual(await page.isVisible('#nav'), false, 'sin banner mientras no haya cámaras'); assert(/esperando tu posición/.test(await txt('msg')));
  assert((await spoken()).includes('Navegación libre activada'));
  assert.strictEqual(await page.isVisible('#free'), false, 'el botón Libre se oculta en marcha');
  console.log('FL1) Modo libre: sin A/B, banner, voz y GPS activos: OK');

  // sin rumbo conocido todavía: pide moverse
  await emit(...at(-400), 8, null, null);
  assert(/muévete para detectar el rumbo/.test(await txt('msg'))); assert.strictEqual(await hasRot(), true, 'tu posición ya va abajo aunque aún no haya rumbo');
  assert(Math.abs(await frRot()) < 1 || Math.abs(await frRot() - 360) < 1, 'norte arriba hasta tener rumbo: ' + await frTr());
  // rumbo calculado por desplazamiento (el GPS no da heading): >20 m hacia el este
  await emit(...at(-370), 8, null, null);
  assert.strictEqual(await hasRot(), true);
  assert(Math.abs((await frRot()) - 90) < 2, 'mapa girado al este: ' + await frTr());
  console.log('FL2) Sin heading del GPS: rumbo por desplazamiento y mapa girado a', await frRot() + '°');

  // FLH) Rumbo estable: parado o muy despacio el GPS da rumbos falsos (incluso opuestos) y el mapa no debe girar
  await emit(...at(-368), 8, 90, 12);
  await emit(...at(-368), 8, 270, 0.4);                       // parado: rumbo basura
  assert(Math.abs((await frRot()) - 90) < 2, 'parado: sigue al este ' + await frTr());
  await emit(...at(-367), 8, 270, 2);                         // despacio (<3 m/s): se ignora el rumbo del GPS
  assert(Math.abs((await frRot()) - 90) < 2, 'despacio: sigue al este ' + await frTr());
  await emit(...at(-366), 8, 270, 6);                         // 6 m/s con vuelta de 180° sin confirmar: se retiene
  assert(Math.abs((await frRot()) - 90) < 2, 'vuelta sin confirmar: sigue al este ' + await frTr());
  await emit(...at(-365), 8, 270, 6);                         // la siguiente lectura lo confirma: giro real
  assert(Math.abs(((await frRot()) - 270 + 540) % 360 - 180) < 2, 'giro confirmado: ' + await frTr());
  await emit(...at(-364), 8, 90, 12);                         // vuelve a ir al este (a >8 m/s se acepta directo)
  assert(Math.abs(((await frRot()) - 90 + 540) % 360 - 180) < 2, await frTr());
  console.log('FLH) Rumbo estable al ir despacio o parado, y un giro real se acepta tras confirmarlo: OK');

  // lejos de todo (>200 m): sin aviso
  await emit(...at(-300), 8, 90, 10);
  assert.strictEqual(await warn(), false); assert.strictEqual((await frCams()).length, 0);
  // a 190 m de una cámara por delante: aviso en banner (rojo) y por voz, una sola vez
  await emit(...at(-190), 8, 90, 10);
  assert.strictEqual(await warn(), true, 'banner en rojo'); assert(/Cámara por delante/.test(await txt('nt')));
  const frD = parseInt((await txt('nd')).replace(/\D/g, ''), 10); assert(frD <= 200 && frD > 50, 'distancia mostrada: ' + await txt('nd'));
  assert.strictEqual((await frCams()).length, 1, JSON.stringify(await spoken()));
  assert(/⚠ Cámara a/.test(await txt('msg')));
  await emit(...at(-120), 8, 90, 10); await emit(...at(-60), 8, 90, 10);
  assert.strictEqual((await frCams()).length, 1, 'no repite el aviso de la misma cámara');
  console.log('FL3) Cámara a <200 m por delante: aviso rojo + voz una vez:', await txt('nd'), await txt('nt'));

  // cámara ya pasada / en sentido contrario: sin aviso
  await emit(...at(60), 8, 90, 10); await emit(...at(120), 8, 90, 10);
  assert(/Sin cámaras|Cámara/.test(await txt('nt')));
  await page.evaluate(() => { window.__spoken.length = 0; });
  await emit(...at(-170), 8, 270, 10); await emit(...at(-175), 8, 270, 10);
  assert.strictEqual((await frCams()).length, 0, 'yendo hacia el otro lado no avisa de la cámara que queda detrás');
  console.log('FL4) Sin avisos de cámaras ya pasadas o a la espalda: OK');

  // orientación: botón de brújula (norte arriba <-> rumbo arriba) y zoom propio
  await emit(...at(-300), 8, 90, 10);
  assert.strictEqual(await hasRot(), true); assert(/Rumbo/.test(await txt('compass')));
  await page.click('#compass');
  assert.strictEqual(await hasRot(), false); assert.strictEqual(await frTr(), ''); assert(/Norte/.test(await txt('compass')));
  await emit(...at(-290), 8, 90, 10); assert.strictEqual(await hasRot(), false, 'con norte arriba no vuelve a girar');
  await page.click('#compass'); assert.strictEqual(await hasRot(), true);
  await page.click('#zin'); await page.click('#zout'); await page.click('#zin');
  assert.strictEqual(await page.evaluate(() => window.__zoom), 1);
  const lk = await page.evaluate(() => window.__lock);
  assert(lk.includes('dragging:off') && lk.includes('dragging:on'), 'arrastre bloqueado al girar y liberado al volver al norte: ' + lk.join());
  // hacia el norte: el contenedor gira -rumbo
  await emit(...at(-100, 0), 8, 0, 10); assert(Math.abs(((await frRot()) + 360) % 360) < 3 || Math.abs((await frRot()) - 360) < 3, 'rumbo norte: ' + await frTr());
  console.log('FL5) Brújula Rumbo/Norte, zoom propio y arrastre bloqueado al girar: OK');

  // parar: todo vuelve a la normalidad
  await page.click('#go');
  assert.strictEqual(await nav(), false); assert.strictEqual(await hasRot(), false); assert.strictEqual(await frTr(), '');
  assert.strictEqual(await warn(), false); assert.strictEqual(await page.evaluate(() => window.__watching), false);
  assert.strictEqual(reqs.length, fr0, 'el modo libre no gasta peticiones de ruta');
  // al volver a empezar, se re-arman los avisos
  await page.evaluate(() => { window.__spoken.length = 0; });
  await page.click('#free'); await emit(...at(-210), 8, 90, 10); await emit(...at(-190), 8, 90, 10);
  assert.strictEqual((await frCams()).length, 1, 're-aviso tras reiniciar');
  await page.click('#go');
  console.log('FL6) Parar restaura mapa/banner/GPS, sin peticiones de ruta; reinicio re-arma avisos: OK');

  // navegación con ruta: el mapa también gira con el rumbo
  await page.fill('#qa', ''); await clearAll(); await mapClick(41.4, 2.15); await mapClick(41.42, 2.19);
  await page.click('#go'); await emit(START.lat, START.lon, 8, 90, 13);
  await page.waitForFunction(() => /km ·/.test(document.getElementById('msg').textContent));
  assert.strictEqual(await hasRot(), true); assert(Math.abs((await frRot()) - 90) < 2);
  await page.click('#go'); assert.strictEqual(await hasRot(), false);
  console.log('FL7) Navegación con ruta: mapa orientado al rumbo y restaurado al parar: OK');



  // ---- Modo libre: aviso discreto a 500 m, sin mensaje de "sin cámaras" y desvío ----
  const fmx = 1 / (111320 * Math.cos(START.lat * Math.PI / 180)), fmy = 1 / 111320;
  assert(!/Sin cámaras/.test(fs.readFileSync(REPO + '/index.html', 'utf8')), 'el mensaje "sin cámaras" ya no existe');
  await page.evaluate(() => { window.__spoken.length = 0; });
  await page.click('#free');
  await emit(41.0, 2.0, 8, 90, 10); await emit(41.0, 2.01, 8, 90, 10); // lejos de todas las cámaras
  assert.strictEqual(await page.isVisible('#nav'), false, 'sin cámaras cerca: ningún banner'); assert(/^Navegación libre · \d+ km\/h$/.test(await txt('msg')), await txt('msg'));
  await emit(...at(-480), 8, 90, 10);
  assert.strictEqual(await page.isVisible('#nav'), true); assert.strictEqual(await page.$eval('#nav', el => el.classList.contains('soft') && !el.classList.contains('warn')), true, 'aviso discreto, no rojo');
  assert(/Cámara por delante/.test(await txt('nt')) && parseInt(await txt('nd'), 10) > 200 && parseInt(await txt('nd'), 10) <= 500, 'distancia entre 200 y 500 m: ' + await txt('nd'));
  assert.strictEqual((await frCams()).length, 0, 'sin voz a 500 m'); assert.strictEqual(await page.isVisible('#detour'), true, 'opción de desvío');
  const bh = await page.$eval('#nav', el => el.getBoundingClientRect().height); assert(bh < 70, 'banner discreto: ' + bh + ' px');
  console.log('FL8) A <500 m: banner discreto (' + Math.round(bh) + ' px) con distancia', await txt('nd'), 'y botón Desvío, sin voz: OK');

  // pulsar Desvío: ruta hasta 400 m más allá de la cámara, guiado, y vuelta automática a modo libre
  const dv0 = reqs.length; await page.click('#detour');
  await waitMsg(/Desvío: 3\.0 km · 6 min/);
  const dq = reqs[dv0]; assert(dq && dq.alt === false, 'sin alternativas'); assert(dq.to[0] > START.lon - 480 * fmx + 400 * fmx, 'destino más allá de la cámara: ' + dq.to);
  assert.strictEqual(await page.evaluate(() => document.body.classList.contains('free')), false); assert.strictEqual(await page.isVisible('#nav'), true, 'banner de giros del desvío');
  assert((await spoken()).includes('Desvío para evitar la cámara'));
  const endPos = [at(-480)[0] + 1000 * fmy, at(-480)[1] + 2000 * fmx];
  await emit(...endPos, 8, 0, 10);
  await waitMsg(/Desvío completado/);
  assert.strictEqual(await page.evaluate(() => document.body.classList.contains('free') && document.body.classList.contains('nav')), true, 'vuelve a modo libre');
  assert.strictEqual(await val('qb'), ''); assert.strictEqual(await page.evaluate(() => window.__watching), true, 'el GPS no se para');
  assert((await spoken()).includes('Desvío completado. Navegación libre'));
  console.log('FL9) Desvío: ruta 400 m más allá de la cámara, guiado y vuelta automática a libre: OK');
  await page.click('#go');

  // ---- Posición suave, pegada a la carretera, abajo y en 3D ----
  const meMk = () => page.evaluate(() => { const m = window.__markers.filter(x => x.isMe && !x.removed).pop(); return m ? { la: m._ll.lat, lo: m._ll.lng } : null; });
  const smx = 1 / (111320 * Math.cos(START.lat * Math.PI / 180)), smy = 1 / 111320;
  const rawEmit = (la, lo, acc, h, sp, ts) => page.evaluate(a => window.__emitTs(...a), [la, lo, acc, h, sp, ts]);
  await clearAll(); await mapClick(41.4, 2.15); await mapClick(41.42, 2.19);
  await page.click('#go'); await emit(START.lat, START.lon, 8, 90, 13);
  await page.waitForFunction(() => /km ·/.test(document.getElementById('msg').textContent));
  await page.waitForTimeout(1700); // acaba cualquier desplazamiento pendiente
  // SM1: 15 m al norte de la carretera -> el punto se dibuja sobre ella (y no a 15 m)
  await emit(...at(500, 15), 8, 0, 13);
  await page.waitForFunction(([lo]) => { const m = window.__markers.filter(x => x.isMe && !x.removed).pop(); return m && m._ll.lng >= lo - 2e-6; }, [START.lon + 500 * smx], { timeout: 4000 });
  const sn = await meMk(); assert(Math.abs(sn.la - START.lat) < 0.3e-5, 'sobre la carretera, no a 15 m: ' + (sn.la - START.lat) / smy + ' m');
  console.log('SM1) Fix a 15 m de la carretera: se dibuja sobre ella:', sn.la.toFixed(6));
  // SM2: el rumbo sale de la ruta (este) aunque el GPS diga norte
  assert(Math.abs((await frRot()) - 90) < 2, 'mapa orientado por la ruta: ' + await frTr());
  // SM3: se desliza: justo tras la lectura sigue en el punto anterior y llega al nuevo
  const prev = await meMk(); await emit(...at(560), 8, 90, 13);
  const justAfter = await meMk(); assert(Math.abs(justAfter.lo - prev.lo) < 1e-7, 'aún no ha saltado');
  await page.waitForFunction(([lo]) => { const m = window.__markers.filter(x => x.isMe && !x.removed).pop(); return m && m._ll.lng >= lo - 3e-5; }, [START.lon + 560 * smx], { timeout: 4000 });
  console.log('SM3) La posición se desliza hasta la nueva lectura, sin saltos: OK');
  // SM4: lectura muy imprecisa (200 m) con GPS reciente: se ignora
  const pre = await meMk(); await emit(...at(900, 300), 200, 90, 13); await page.waitForTimeout(1700);
  const post = await meMk(); assert(Math.abs(post.la - pre.la) < 3e-5 && post.lo - pre.lo < 90 * smx, 'ignorada: ' + JSON.stringify([pre, post]));
  // SM5: salto imposible (5 km en 1 s): se ignora dos veces y a la tercera se acepta
  await rawEmit(START.lat, START.lon + 700 * smx, 8, 90, 13, 1000000);
  await rawEmit(START.lat + 5000 * smy, START.lon + 700 * smx, 8, 90, 13, 1001000);
  await page.waitForTimeout(300); const j1 = await meMk(); assert(Math.abs(j1.la - START.lat) < 1e-4, 'salto ignorado');
  await rawEmit(START.lat + 5000 * smy, START.lon + 700 * smx, 8, 90, 13, 1002000);
  await rawEmit(START.lat + 5000 * smy, START.lon + 700 * smx, 8, 90, 13, 1003000); // tercera: ya es real
  console.log('SM4/5) Lecturas imprecisas y saltos imposibles se descartan: OK');
  await page.click('#go');

  // SM6: 3D: transform con perspectiva e inclinación, tu posición al 72 % de la altura, botón 2D/3D
  await clearAll(); await mapClick(41.4, 2.15); await mapClick(41.42, 2.19);
  await page.click('#go'); await emit(START.lat, START.lon, 8, 90, 13);
  await page.waitForFunction(() => /km ·/.test(document.getElementById('msg').textContent));
  assert(await hasRot()); await page.waitForTimeout(200);
  let g = await page.evaluate(() => { const m = document.getElementById('map'), w = document.getElementById('mapwrap'); return { tr: m.style.transform, w: parseFloat(m.style.width), h: parseFloat(m.style.height), l: parseFloat(m.style.left), t: parseFloat(m.style.top), W: w.clientWidth, H: w.clientHeight, tilt: document.body.classList.contains('tilt') }; });
  assert(/perspective\(\d+px\) rotateX\(30deg\) rotate\(/.test(g.tr), g.tr); assert(g.tilt);
  assert(Math.abs(g.l + g.w / 2 - g.W / 2) < 1 && Math.abs(g.t + g.h / 2 - g.H * 0.85) < 1, 'contenedor centrado en tu posición (85 % de la altura): ' + JSON.stringify(g));
  assert(g.w === g.h && g.w <= 1820, 'contenedor acotado: ' + g.w);
  await page.click('#tilt'); assert.strictEqual(await txt('tilt'), '2D');
  g = await page.evaluate(() => ({ tr: document.getElementById('map').style.transform, tilt: document.body.classList.contains('tilt'), saved: localStorage.getItem('tilt') }));
  assert(!/perspective/.test(g.tr) && /rotate\(-?[\d.]+deg\)/.test(g.tr) && !g.tilt && g.saved === '0', JSON.stringify(g));
  await page.click('#tilt'); assert.strictEqual(await txt('tilt'), '3D');
  assert(/perspective/.test(await frTr()));
  console.log('SM6) Vista 3D (perspectiva+inclinación), posición abajo y botón 3D/2D: OK');
  await page.click('#go');
  assert.strictEqual(await frTr(), ''); assert.strictEqual(await page.$eval('#map', el => el.style.width), '');


  // ---- Rutas alternativas y botón de voz en el mapa ----
  await clearAll(); await mapClick(41.4, 2.15); await mapClick(41.42, 2.19);
  const al0 = reqs.length; await page.click('#calc');
  await waitMsg(/Ruta 1 de 2: 3\.0 km · 6 min/);
  assert.strictEqual(reqs[al0].alt, true, 'pide alternativas'); assert(reqs.length === al0 + 1);
  assert.strictEqual(await page.isVisible('#alts'), true);
  let chips = await page.$$eval('#alts .alt', bs => bs.map(b => [b.textContent, b.classList.contains('on')]));
  assert.deepStrictEqual(chips, [['Ruta 13.0 km · 6 min', true], ['Ruta 2 (+2 min)3.4 km · 8 min', false]], JSON.stringify(chips));
  await page.click('#alts .alt:nth-child(2)');
  await waitMsg(/Ruta 2 de 2: 3\.4 km · 8 min/);
  chips = await page.$$eval('#alts .alt', bs => bs.map(b => b.classList.contains('on'))); assert.deepStrictEqual(chips, [false, true]);
  assert.strictEqual(await page.evaluate(() => document.getElementById('gpx') && true), true);
  console.log('AL1) Ver ruta pide alternativas, muestra 2 opciones y se puede elegir:', await txt('msg'));

  // en navegación: las opciones se ocultan, el audio pasa a un botón pequeño del mapa y el panel se libera
  const hadAlt = reqs.length; await page.click('#go');
  assert.strictEqual(await nav(), true); assert.strictEqual(await page.isVisible('#alts'), false);
  assert.strictEqual(await page.isVisible('#voice'), false); assert.strictEqual(await page.isVisible('#vbtn'), true);
  assert.strictEqual(reqs.length, hadAlt, 'usa la ruta elegida, sin recalcular');
  const vsz = await page.$eval('#vbtn', el => { const r = el.getBoundingClientRect(); return [r.width, r.height]; }); assert(vsz[0] <= 48 && vsz[1] <= 48, 'botón pequeño ' + vsz);
  const v0 = await txt('vbtn'); await page.click('#vbtn');
  assert.notStrictEqual(await txt('vbtn'), v0); assert.strictEqual(await page.evaluate(() => localStorage.getItem('voice')), v0 === '🔊' ? '0' : '1');
  await page.click('#vbtn'); assert.strictEqual(await txt('vbtn'), v0);
  await page.click('#go'); assert.strictEqual(await page.isVisible('#vbtn'), false); assert.strictEqual(await page.isVisible('#voice'), true);
  console.log('AL2) En navegación: opciones ocultas, voz en un botón pequeño del mapa (' + vsz.map(Math.round) + ' px): OK');

  // el servicio rechaza las alternativas: se reintenta solo con la mejor ruta
  altMode = 'reject'; await clearAll(); await mapClick(41.4, 2.15); await mapClick(41.42, 2.19);
  const al1 = reqs.length; await page.click('#calc');
  await waitMsg(/3\.0 km · 6 min · sin alternativas/);
  assert.deepStrictEqual(reqs.slice(al1).map(r => !!r.alt && !!r.rejected), [true, false]); assert.strictEqual(await page.isVisible('#alts'), false);
  altMode = 'ok';
  console.log('AL3) Servicio sin alternativas: reintenta con una sola ruta y lo avisa: OK');


  // ---- Tema según la luz ----
  const theme = () => page.evaluate(() => document.documentElement.dataset.theme);
  const tinfo = () => txt('themeinfo');
  const setClock = iso => page.evaluate(t => { const real = performance.timeOrigin + performance.now(); window.__off = Date.parse(t) - real; }, iso);
  const offBefore = await page.evaluate(() => window.__off);
  await page.click('#cfg');
  // sin lecturas del sensor: amanecer/atardecer en tu posición (mapa centrado en Barcelona)
  await setClock('2026-12-21T11:50:00Z'); await page.selectOption('#theme', 'luz');
  assert.strictEqual(await theme(), 'light'); assert(/^Sin sensor de luz: sol a 2\d° → claro$/.test(await tinfo()), await tinfo());
  await page.selectOption('#theme', 'auto'); await setClock('2026-12-21T22:00:00Z'); await page.selectOption('#theme', 'luz');
  assert.strictEqual(await theme(), 'dark'); assert(/→ oscuro/.test(await tinfo()), await tinfo());
  assert.strictEqual(await page.evaluate(() => localStorage.getItem('theme')), 'luz');
  console.log('TH1) Según la luz sin sensor: mediodía claro, noche oscuro (' + await tinfo() + ')');
  // con sensor: media de lecturas y margen entre 20 y 60 lux
  const lux = v => page.evaluate(v => { window.__als.illuminance = v; window.__als.onreading(); }, v);
  for (let i = 0; i < 5; i++) await lux(100);
  assert.strictEqual(await theme(), 'light'); assert(/^Sensor de luz: 100 lux → claro$/.test(await tinfo()), await tinfo());
  for (let i = 0; i < 5; i++) await lux(40); assert.strictEqual(await theme(), 'light', 'entre 20 y 60 lux no cambia');
  for (let i = 0; i < 5; i++) await lux(5); assert.strictEqual(await theme(), 'dark'); assert(/Sensor de luz: 5 lux → oscuro/.test(await tinfo()));
  for (let i = 0; i < 5; i++) await lux(40); assert.strictEqual(await theme(), 'dark', 'sigue oscuro entre 20 y 60 lux');
  await lux(100); assert.strictEqual(await theme(), 'dark', 'una lectura suelta no cambia el tema (media de 5)');
  for (let i = 0; i < 5; i++) await lux(120); assert.strictEqual(await theme(), 'light');
  console.log('TH2) Con sensor: oscuro <20 lux, claro >60 lux, sin parpadeos:', await tinfo());
  // sensor con error (sin permiso): vuelve a la hora del sol
  await page.evaluate(() => window.__als.onerror());
  assert(/Sin sensor de luz/.test(await tinfo()));
  // recargar conserva el modo; elegir otro tema detiene el sensor
  await page.reload(); await page.waitForSelector('#theme', { state: 'attached' });
  assert.strictEqual(await page.evaluate(() => document.getElementById('theme').value), 'luz'); assert(['light', 'dark'].includes(await theme()));
  await page.click('#cfg'); await page.selectOption('#theme', 'dark');
  assert.strictEqual(await page.evaluate(() => window.__alsStopped), true); assert.strictEqual(await tinfo(), ''); assert.strictEqual(await theme(), 'dark');
  await page.selectOption('#theme', 'auto'); assert.strictEqual(await theme(), undefined);
  await page.evaluate(o => { window.__off = o; }, offBefore);
  await page.click('#sheet-x');
  console.log('TH3) Persiste tras recargar y se detiene al elegir otro tema: OK');

  // PI) Asfalto estricto: se descartan las rutas con pista; si hace falta se bloquean los tramos y se repite
  const getR = () => page.evaluate(async () => { try { const rs = await fetchRoute(L.latLng(41.39, 2.17), L.latLng(41.4, 2.18), false); return { off: rs.map(f => f.offroad) }; } catch (e) { return { err: e.message }; } });
  trackMode = 'alt'; let n0 = reqs.length; let pr = await getR();
  assert.deepStrictEqual(pr.off, [0], 'solo queda la alternativa asfaltada'); assert.strictEqual(reqs.length - n0, 2);
  trackMode = 'bloqueable'; n0 = reqs.length; pr = await getR();
  assert.deepStrictEqual(pr.off, [0]); assert.ok(reqs.length - n0 >= 2 && reqs[reqs.length - 1].polys > 131, 'reintenta con cuadrados extra: ' + JSON.stringify(reqs.slice(n0).map(r => r.polys)));
  trackMode = 'sucio'; n0 = reqs.length; pr = await getR();
  assert.ok(/solo por asfalto/.test(pr.err || ''), 'sin ruta limpia da error: ' + JSON.stringify(pr));
  assert.ok(reqs.length - n0 <= 8, 'no se queda en bucle: ' + (reqs.length - n0));
  await page.evaluate(() => { document.getElementById('strict').checked = false; });
  pr = await getR(); assert.ok(pr.off && pr.off[0] > 1000, 'con el interruptor apagado devuelve la ruta con pista');
  await page.evaluate(() => { document.getElementById('strict').checked = true; });
  trackMode = false;
  console.log('PI1) Asfalto estricto: descarta pistas, bloquea tramos y reintenta, error si no hay ruta limpia: OK');

  // EX) Cámaras sin coordenadas: se geocodifican, salen en naranja, se cachean y no se repiten peticiones
  extraOn = true; searchReqs.length = 0;
  await page.evaluate(() => localStorage.removeItem('geoextra'));
  await page.reload();
  await page.waitForFunction(() => /aprox/.test(document.getElementById('count').textContent));
  const nPend = JSON.parse(fs.readFileSync(REPO + '/maps/pendientes.json', 'utf8')).puntos.length;
  assert.strictEqual(searchReqs.filter(t => /Sant Cugat|Prat/.test(t)).length, nPend);
  assert.ok(new RegExp(nPend + ' aprox').test(await txt('count')), await txt('count'));
  searchReqs.length = 0; await page.reload();
  await page.waitForFunction(() => /aprox/.test(document.getElementById('count').textContent));
  assert.strictEqual(searchReqs.filter(t => /Sant Cugat|Prat/.test(t)).length, 0, 'segunda carga usa la caché');
  extraOn = false;
  console.log('EX1) Cámaras pendientes: geocodificadas una vez, en naranja y cacheadas: OK');

  const real = errors.filter(e => !/status of (400|404|502)/.test(e)), n404 = errors.length - real.length;
  assert.deepStrictEqual(real, [], 'errores en la página: ' + real.join(' | '));
  assert.strictEqual(n404, 7, 'solo los 404 simulados (2 junto a cámaras) y el 502 del resolvedor');

  // Capturas para revisar el aspecto (el mapa sale vacío porque Leaflet está simulado)
  await page.click('#xa'); await page.click('#xb');
  await page.fill('#qa', 'plaça'); await page.waitForSelector('#sug .sg');
  await page.screenshot({ path: BUILD + '/s-sug.png' });
  await page.fill('#qa', ''); await page.click('#favs'); await page.screenshot({ path: BUILD + '/s-favs.png' });
  await page.click('#sheet-x'); await page.fill('#qb', 'Plaça de Catalunya'); await page.press('#qb', 'Enter');
  await page.waitForFunction(() => /Destino fijado/.test(document.getElementById('msg').textContent)); await page.screenshot({ path: BUILD + '/s-idle.png' });
  console.log('\nTEST E2E COMPLETO OK — sin errores en consola');
  await browser.close();
})().catch(async e => { console.error('FALLO:', e.message); process.exit(1); });
