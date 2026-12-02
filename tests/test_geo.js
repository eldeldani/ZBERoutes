const fs = require('fs'), assert = require('assert');
const G = new Function(fs.readFileSync(__dirname + '/.build/geo.js', 'utf8') + '; return { hav, squares, buildRoute, project, evalFix, fmt, sayDist, bearing, angDiff, camerasAhead, sunAlt, offroadM, offroadPts, badSegs, nextHeading, parseLanes, lanesTag, laneInfo, approachPoint, matchWay, laneSpeech };')();
const { hav, squares, buildRoute, evalFix, fmt, sayDist } = G;

// Ruta sintética (formato ORS geojson): 2 km hacia el este, giro, 1 km hacia el norte. Puntos cada ~50 m.
const lat0 = 41.39, lon0 = 2.17, mx = 1 / (111320 * Math.cos(lat0 * Math.PI / 180)), my = 1 / 111320;
const coords = [];
for (let m = 0; m <= 2000; m += 50) coords.push([lon0 + m * mx, lat0]);
for (let m = 50; m <= 1000; m += 50) coords.push([lon0 + 2000 * mx, lat0 + m * my]);
const iTurn = 40, iEnd = coords.length - 1;
const f = { geometry: { coordinates: coords }, properties: { summary: { distance: 3000, duration: 360 }, segments: [{ steps: [
  { type: 11, instruction: 'Dirígete al este por Calle A', way_points: [0, iTurn] },
  { type: 0, instruction: 'Gira a la izquierda en Calle B', way_points: [iTurn, iEnd] },
  { type: 10, instruction: 'Has llegado a tu destino', way_points: [iEnd, iEnd] }] }] } };
const rt = buildRoute(f);
const at = (m, off = 0) => m <= 2000 ? [lat0 + off * my, lon0 + m * mx] : [lat0 + (m - 2000) * my, lon0 + 2000 * mx + off * mx];

// 1) Longitud acumulada ~ 3000 m
assert(Math.abs(rt.total - 3000) < 15, 'total ' + rt.total);

// 2) Al principio: próxima maniobra = giro (índice 1), a ~2000 m
let e = evalFix(rt, ...at(10), 8);
assert(!e.off && e.si === 1 && Math.abs(e.stepDist - 1990) < 15, JSON.stringify(e));

// 3) A 300 m del giro, avanzando: distancia al giro ~300, queda ~1300 m
e = evalFix(rt, ...at(1700), 8); rt.last = e.i;
assert(!e.off && e.si === 1 && Math.abs(e.stepDist - 300) < 15 && Math.abs(e.left - 1300) < 15, JSON.stringify(e));

// 4) Pasado el giro: la próxima maniobra es la llegada (índice 2)
e = evalFix(rt, ...at(2100), 8); rt.last = e.i;
assert(!e.off && e.si === 2 && Math.abs(e.stepDist - 900) < 15, JSON.stringify(e));

// 5) Desvío de 30 m (dentro del margen de 45 m): sigue en ruta; de 100 m: fuera de ruta
assert(!evalFix(rt, ...at(500, 30), 8).off);
assert(evalFix(rt, ...at(500, 100), 8).off);

// 6) Con mala precisión GPS (40 m) el margen sube a 80 m: 60 m de desvío no cuenta como salirse
assert(!evalFix(rt, ...at(500, 60), 40).off);

// 7) Recuperación en ventana ancha: si el último índice quedó lejos, vuelve a encajar en la ruta
rt.last = 0; e = evalFix(rt, ...at(2600), 8);
assert(!e.off && Math.abs(e.along - 2600) < 15, JSON.stringify(e));

// 8) Llegada: a 20 m del final queda < 35 m
e = evalFix(rt, ...at(2980), 8);
assert(e.left < 35, JSON.stringify(e));

// 9) Simulación completa a ~14 m/s con ruido GPS de ±10 m: nunca "fuera de ruta" y el avance es monótono
rt.last = 0; let prev = -1, offs = 0;
for (let m = 0; m <= 3000; m += 14) {
  const [la, lo] = at(m, (Math.random() - .5) * 20);
  const r = evalFix(rt, la, lo, 10); if (r.off) offs++; else { rt.last = r.i; assert(r.along >= prev - 25, 'retrocede'); prev = r.along; }
}
assert.strictEqual(offs, 0, 'falsos fuera de ruta: ' + offs);

// 10) Formatos
assert.strictEqual(fmt(8), 'Ahora'); assert.strictEqual(fmt(240), '240 m'); assert.strictEqual(fmt(1850), '1,9 km');
assert.strictEqual(sayDist(63), '60 metros'); assert.strictEqual(sayDist(263), '250 metros'); assert.strictEqual(sayDist(1500), '1,5 kilómetros');

// 11) Cuadrados a evitar: 131 puntos -> 131 polígonos cerrados de 5 vértices, ~80 m de lado con radio 40
const sq = squares([[41.39, 2.17]], 40)[0][0];
assert.strictEqual(sq.length, 5); assert.deepStrictEqual(sq[0], sq[4]);
const side = hav([sq[0][1], sq[0][0]], [sq[1][1], sq[1][0]]); assert(Math.abs(side - 80) < 1, 'lado ' + side);

console.log('TODOS LOS TESTS DE NAVEGACIÓN OK');

// ---- Cámaras por delante (navegación libre) ----
{
  const { bearing, angDiff, camerasAhead } = G;
  const m = (la0, lo0, dn, de) => [la0 + dn / 111320, lo0 + de / (111320 * Math.cos(la0 * Math.PI / 180))]; // desplaza norte/este en metros
  const O = [41.39, 2.17];
  const t = (c, msg) => assert(c, msg);
  t(Math.abs(bearing(O, m(...O, 100, 0)) - 0) < 0.1 && Math.abs(bearing(O, m(...O, 0, 100)) - 90) < 0.1 && Math.abs(bearing(O, m(...O, -100, 0)) - 180) < 0.1 && Math.abs(bearing(O, m(...O, 0, -100)) - 270) < 0.1, 'rumbos cardinales');
  t(angDiff(350, 10) === 20 && angDiff(10, 350) === -20 && Math.abs(angDiff(0, 180)) === 180, 'angDiff');
  const east = [m(...O, 0, 150)], head = 90;
  let r = camerasAhead(east, ...O, head, 8);
  t(r.length === 1 && Math.abs(r[0].d - 150) < 1, 'cámara de frente a 150 m');
  t(camerasAhead([m(...O, 0, 210)], ...O, head, 8).length === 0, 'a 210 m no avisa');
  t(camerasAhead([m(...O, 0, 199)], ...O, head, 8).length === 1, 'a 199 m avisa');
  t(camerasAhead([m(...O, 0, -150)], ...O, head, 8).length === 0, 'detrás no avisa');
  t(camerasAhead([m(...O, 150, 0)], ...O, head, 8).length === 0, 'a un lado (perpendicular) no avisa');
  t(camerasAhead([m(...O, 30, 150)], ...O, head, 8).length === 1, 'desviada 30 m del eje: avisa');
  t(camerasAhead([m(...O, 80, 150)], ...O, head, 8).length === 0, 'desviada 80 m del eje: no avisa');
  t(camerasAhead([m(...O, 55, 150)], ...O, head, 40).length === 1, 'con GPS impreciso (40 m) el margen lateral crece');
  t(camerasAhead([m(...O, 0, -5)], ...O, head, 8).length === 1, 'recién pasada (5 m detrás) sigue marcada');
  t(camerasAhead([m(...O, 0, -30)], ...O, head, 8).length === 0, 'ya pasada (30 m detrás) no');
  t(camerasAhead(east, ...O, 270, 8).length === 0, 'yendo en sentido contrario no avisa');
  const many = [m(...O, 0, 180), m(...O, 5, 60), m(...O, 0, 400), [50, 10]];
  r = camerasAhead(many, ...O, head, 8);
  t(r.length === 2 && r[0].i === 1 && r[1].i === 0, 'ordenadas de más cerca a más lejos, ignora lejanas');
  t(camerasAhead([], ...O, head, 8).length === 0, 'sin puntos');
  t(camerasAhead([m(...O, 0, 480)], ...O, head, 8, 500).length === 1 && camerasAhead([m(...O, 0, 520)], ...O, head, 8, 500).length === 0, 'radio de 500 m');
  t(camerasAhead([m(...O, 0, 480)], 41.39 + 0.0, 2.17, head, 8).length === 0, 'por defecto 200 m');
  console.log('camerasAhead OK');
}

// ---- Posición pegada a la carretera y rumbo de la ruta ----
{
  const e1 = evalFix(rt, lat0 + 12 / 111320, lon0 + 500 * mx, 8);   // 12 m al norte del tramo este
  assert(!e1.off && Math.abs(e1.pt[0] - lat0) < 1e-7 && Math.abs(e1.pt[1] - (lon0 + 500 * mx)) < 1e-6, 'pt sobre la ruta');
  assert(Math.abs(e1.hd - 90) < 0.5, 'rumbo este: ' + e1.hd);
  const e2 = evalFix(rt, lat0 + 500 * my, lon0 + 2000 * mx + 10 * mx, 8);
  assert(!e2.off && Math.abs(e2.hd) < 0.5 || Math.abs(e2.hd - 360) < 0.5, 'rumbo norte: ' + e2.hd);
  console.log('pt/hd de evalFix OK');
}

// ---- Altura del sol (tema según la luz) ----
{
  const { sunAlt } = G, ms = s => Date.parse(s);
  const near = (a, b, tol, m) => assert(Math.abs(a - b) <= tol, m + ': ' + a.toFixed(2) + ' vs ' + b);
  near(sunAlt(ms('2026-12-21T11:49:00Z'), 41.39, 2.17), 25.2, 1, 'mediodía solar, solsticio de invierno (90-41,39-23,44)');
  near(sunAlt(ms('2026-06-21T11:53:00Z'), 41.39, 2.17), 72.0, 1, 'mediodía solar, solsticio de verano');
  assert(sunAlt(ms('2026-12-21T22:00:00Z'), 41.39, 2.17) < -30, 'medianoche: bajo el horizonte');
  assert(sunAlt(ms('2026-12-21T07:00:00Z'), 41.39, 2.17) < -1 && sunAlt(ms('2026-12-21T08:30:00Z'), 41.39, 2.17) > 0, 'amanecer de invierno ~ 7:30 UTC (8:30 local)');
  assert(sunAlt(ms('2026-06-21T04:30:00Z'), 41.39, 2.17) > 0 && sunAlt(ms('2026-06-21T03:30:00Z'), 41.39, 2.17) < 0, 'amanecer de verano ~ 4:15 UTC');
  near(sunAlt(ms('2026-03-20T12:00:00Z'), 0, 0), 90 - 0 - 0, 3, 'equinoccio en el ecuador y meridiano 0: casi cenit');
  console.log('sunAlt OK');
}

// Pistas y caminos: metros por waytype 4/5 o superficie sin asfaltar, sin contar dos veces el solapamiento
{
  const { offroadM } = G;
  const g = { geometry: { coordinates: coords }, properties: { extras: { waytype: { values: [[0, 10, 3], [10, 20, 5], [20, iEnd, 3]] }, surface: { values: [[0, 15, 1], [15, 25, 11], [25, iEnd, 3]] } } } };
  assert(Math.abs(offroadM(g) - 750) < 20, 'offroad ' + offroadM(g)); // tramos 10-24 (unión de pista y sin asfaltar), 15 x 50 m
  assert.strictEqual(offroadM({ geometry: { coordinates: coords }, properties: {} }), 0);
  console.log('offroadM: OK');
}

{
  const { offroadM, offroadPts } = G;
  const g = { geometry: { coordinates: coords }, properties: { extras: { waytype: { values: [[0, 10, 5], [10, 30, 3], [30, 34, 5], [34, iEnd, 3]] } } } };
  const ends = [[lat0, lon0], at(3000)]; // el tramo 0-10 (0-500 m) queda a >150 m del origen salvo los primeros 150 m
  assert(Math.abs(offroadM(g) - 14 * 50) < 15);
  assert(offroadM(g, ends) < 14 * 50 && offroadM(g, ends) >= 11 * 50 - 15, 'sin extremos: ' + offroadM(g, ends)); // los tramos 0-2 (a <150 m del origen) no cuentan
  const pts20 = offroadPts(g, ends); assert(pts20.length > 20 && pts20.every(p => hav(p, ends[0]) > 100));
  console.log('badSegs/offroadPts: OK');
}

{
  const { nextHeading } = G;
  let r = nextHeading(null, null, 90, 0); assert.deepStrictEqual(r, { head: 90, pend: null });
  r = nextHeading(90, null, 100, 1); assert.strictEqual(r.head, 100);                       // cambio pequeño: pasa
  r = nextHeading(90, null, 270, 2); assert.deepStrictEqual(r, { head: 90, pend: 270 });     // vuelta de 180° a poca velocidad: se retiene
  r = nextHeading(r.head, r.pend, 265, 2); assert.deepStrictEqual(r, { head: 265, pend: null }); // confirmada: giro real
  r = nextHeading(90, 270, 200, 2); assert.deepStrictEqual(r, { head: 90, pend: 200 });        // otra lectura distinta: sigue retenido
  r = nextHeading(90, null, 270, 12); assert.strictEqual(r.head, 270);                       // a >8 m/s se acepta
  console.log('nextHeading: OK');
}

// Carriles
{
  const { parseLanes, lanesTag, laneInfo, approachPoint, matchWay, laneSpeech } = G;
  assert.deepStrictEqual(parseLanes('left|through|through;right|'), [['left'], ['through'], ['through', 'right'], ['none']]);
  const one = { highway: 'primary', oneway: 'yes', 'turn:lanes': 'left|through|through;right' };
  let li = laneInfo(one, true, 0); assert.deepStrictEqual(li.map(l => l.ok), [true, false, false]);   // izquierda: solo el carril 'left'
  li = laneInfo(one, true, 1); assert.deepStrictEqual(li.map(l => l.ok), [false, false, true]);       // derecha: el carril 'through;right'
  assert.strictEqual(laneInfo(one, true, 6), null, 'recto: sin indicador');
  assert.strictEqual(laneInfo(one, false, 0), null, 'contra el sentido de una vía de sentido único: nada');
  assert.strictEqual(laneInfo({ highway: 'primary', 'turn:lanes': 'left|right' }, true, 0), null, 'doble sentido sin :forward es ambiguo');
  const two = { highway: 'primary', 'turn:lanes:forward': 'through|right', 'turn:lanes:backward': 'left|through' };
  assert.deepStrictEqual(laneInfo(two, true, 1).map(l => l.ok), [false, true]);
  assert.deepStrictEqual(laneInfo(two, false, 0).map(l => l.ok), [true, false]);
  assert.strictEqual(laneInfo({ oneway: 'yes', 'turn:lanes': 'right|right' }, true, 1), null, 'todos valen: sin indicador');
  assert.strictEqual(laneSpeech([{ ok: true }, { ok: false }, { ok: false }]), 'el carril de la izquierda');
  assert.strictEqual(laneSpeech([{ ok: false }, { ok: true }, { ok: true }]), 'los dos carriles de la derecha');
  assert.strictEqual(laneSpeech([{ ok: false }, { ok: true }, { ok: false }]), 'el carril central');
  // approachPoint / matchWay sobre la ruta sintética (hacia el este): vía en el mismo sentido, otra en sentido contrario y otra lejana
  const ap = approachPoint(rt, iTurn); assert(Math.abs(ap.hd - 90) < 1 && hav(ap.p, at(2000)) > 25 && hav(ap.p, at(2000)) < 60, 'punto 30 m antes: ' + hav(ap.p, at(2000)));
  const way = (name, dir, dy) => ({ tags: { highway: 'primary', name }, geometry: [-100, 100].map(m => ({ lat: lat0 + dy * my, lon: lon0 + (ap.p[1] - lon0) + (dir * m) * mx })) });
  const ws = [way('lejos', 1, 60), way('igual', 1, 3), way('contraria', -1, 8)];
  const mt = matchWay(ws, ap); assert.strictEqual(mt.w.tags.name, 'igual'); assert.strictEqual(mt.forward, true);
  assert.strictEqual(matchWay([ws[2]], ap).forward, false);
  assert.strictEqual(matchWay([ws[0]], ap), null);
  console.log('carriles: OK');
}
