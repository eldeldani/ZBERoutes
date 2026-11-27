const fs = require('fs'), assert = require('assert');
const { parseGMaps, GM_RE, isShortLink } = new Function(fs.readFileSync(__dirname + '/.build/links.js', 'utf8') + '; return { parseGMaps, GM_RE, isShortLink };')();
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const near = (a, b) => Math.abs(a - b) < 1e-6;

// 1 nombres + blob data con coordenadas exactas
let g = parseGMaps('https://www.google.com/maps/dir/Plaça+de+Catalunya,+Barcelona/Sagrada+Família,+Barcelona/@41.39,2.16,14z/data=!4m14!4m13!1m5!1m1!1s0x0:0x1!2m2!1d2.1700!2d41.3870!1m5!1m1!1s0x0:0x2!2m2!1d2.1744!2d41.4036!3e0');
ok(g.kind === 'dir' && g.stops.length === 2 && g.ignored === 0, 'dir 2 paradas');
ok(g.stops[0].text.startsWith('Plaça de Catalunya') && near(g.stops[0].lat, 41.3870) && near(g.stops[1].lng, 2.1744), 'coords del data');
// 2 coords en la ruta
g = parseGMaps('https://www.google.com/maps/dir/41.3870,2.1700/41.4036,2.1744/@41.39,2.17,14z');
ok(near(g.stops[0].lat, 41.387) && near(g.stops[1].lng, 2.1744), 'coords en path');
// 3 origen vacío (tu ubicación)
g = parseGMaps('https://www.google.com/maps/dir//Sagrada+Fam%C3%ADlia/@41.4,2.17,15z/data=!4m5!4m4!1m0!1m1!4e1');
ok(g.stops[0].here && g.stops[1].text === 'Sagrada Família', 'origen vacío');
g = parseGMaps('https://www.google.com/maps/dir/Tu+ubicación/Parc+Güell/');
ok(g.stops[0].here && g.stops[1].text === 'Parc Güell', 'tu ubicación');
// 4 solo destino
g = parseGMaps('https://www.google.com/maps/dir/Parc+Güell/');
ok(g.stops.length === 2 && g.stops[0].here, 'un solo stop → origen aquí');
// 5 paradas intermedias
g = parseGMaps('https://www.google.com/maps/dir/A+calle/B+calle/C+calle/D+calle/@41,2,10z');
ok(g.stops.length === 4 && g.ignored === 2 && g.stops[3].text === 'D calle', 'ignoradas 2');
// 6 api=1
g = parseGMaps('https://www.google.com/maps/dir/?api=1&origin=Plaza+Mayor&destination=41.4,2.17&waypoints=X|Y&travelmode=driving');
ok(g.stops[0].text === 'Plaza Mayor' && near(g.stops[3].lat, 41.4) && g.ignored === 2, 'api=1');
g = parseGMaps('https://www.google.com/maps?saddr=Origen&daddr=Destino');
ok(g.stops.length === 2 && g.stops[1].text === 'Destino', 'saddr/daddr');
g = parseGMaps('https://www.google.com/maps/dir/?api=1&destination=Destino');
ok(g.stops[0].here, 'api sin origen');
// 7 place
g = parseGMaps('https://www.google.com/maps/place/Casa+Batlló/@41.3916,2.1649,17z/data=!3m1!4b1!4m6!3m5!1s0x1:0x2!8m2!3d41.3917!4d2.1650!16s');
ok(g.kind === 'place' && near(g.stops[0].lat, 41.3917) && g.stops[0].text === 'Casa Batlló', 'place !3d!4d');
g = parseGMaps('https://www.google.com/maps/place/Casa+Batlló/@41.3916,2.1649,17z');
ok(near(g.stops[0].lat, 41.3916), 'place @');
g = parseGMaps('https://www.google.com/maps/place/Casa+Batlló');
ok(g.stops[0].lat === undefined && g.stops[0].text === 'Casa Batlló', 'place solo nombre');
// 8 search / q
g = parseGMaps('https://www.google.com/maps/search/bar+pepe+barcelona/@41,2,14z');
ok(g.kind === 'place' && g.stops[0].text === 'bar pepe barcelona', 'search');
g = parseGMaps('https://www.google.com/maps?q=41.39,2.17');
ok(near(g.stops[0].lat, 41.39), 'q coords');
// 9 no válidos
ok(parseGMaps('https://example.com/maps/dir/a/b') === null, 'otro dominio');
ok(parseGMaps('https://www.google.com.evil.com/maps/dir/a/b') === null, 'dominio falso');
ok(parseGMaps('hola') === null && parseGMaps('') === null, 'basura');
ok(parseGMaps('https://www.google.com/maps/') === null, 'sin ruta');
// 10 texto alrededor (compartir desde la app)
const t = 'Ruta a casa https://maps.app.goo.gl/AbC123xyz gracias';
ok(GM_RE.exec(t)[0] === 'https://maps.app.goo.gl/AbC123xyz' && isShortLink(GM_RE.exec(t)[0]), 'extrae enlace corto');
g = parseGMaps('mira: https://www.google.es/maps/dir/A/B/ ok');
ok(g && g.stops.length === 2, 'texto alrededor');
// 11 falso positivo del viewport !1d..!2d..!3d (no es 2m2)
g = parseGMaps('https://www.google.com/maps/dir/A/B/data=!3m1!1e3!4m2!1d2.1!2d41.3!3d5');
ok(g.stops[0].lat === undefined, 'no usa viewport');
// 12 negativas y fuera de rango
g = parseGMaps('https://www.google.com/maps/dir/-33.86,151.2/-34.0,-58.4/');
ok(near(g.stops[1].lng, -58.4), 'negativas');
g = parseGMaps('https://www.google.com/maps/dir/99.9,200/Foo/');
ok(g.stops[0].text === '99.9,200', 'fuera de rango → texto');
console.log('LINKS OK', n, 'aserciones');
