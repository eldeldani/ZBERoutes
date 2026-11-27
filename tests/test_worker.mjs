import assert from 'assert';
import W from './.build/resolver.mjs';
const O = 'https://eldeldani.github.io';
const LONG = 'https://www.google.com/maps/dir/A/B/@41,2,14z';
let calls, routes, n = 0;
const ok = (c, m) => { assert(c, m); n++; };
const R = (status, headers = {}, body = '') => new Response(body, { status, headers });
globalThis.fetch = async (u, o) => { calls.push(u); assert(o.redirect === 'manual'); const r = routes[u]; if (!r) throw new Error('sin ruta ' + u); if (r instanceof Error) throw r; return r; };
const call = async (u, { origin = O, method = 'GET' } = {}) => {
  calls = [];
  const h = origin ? { Origin: origin } : {};
  const res = await W.fetch(new Request('https://w.dev/?u=' + encodeURIComponent(u), { method, headers: h }));
  return { res, body: res.status === 204 ? null : await res.json() };
};
const SHORT = 'https://maps.app.goo.gl/abc';
// cadena normal
routes = { [SHORT]: R(302, { location: 'https://maps.google.com/maps?x=1' }), 'https://maps.google.com/maps?x=1': R(301, { location: LONG }) };
let r = await call(SHORT);
ok(r.res.status === 200 && r.body.url === LONG && r.res.headers.get('access-control-allow-origin') === O, 'cadena');
// goo.gl/maps
routes = { 'https://goo.gl/maps/xyz': R(302, { location: LONG }) };
r = await call('https://goo.gl/maps/xyz'); ok(r.body.url === LONG, 'goo.gl/maps');
// consentimiento
routes = { [SHORT]: R(302, { location: 'https://consent.google.com/ml?continue=' + encodeURIComponent(LONG) + '&gl=ES' }) };
r = await call(SHORT); ok(r.body.url === LONG, 'consent');
// consent con continue malicioso
routes = { [SHORT]: R(302, { location: 'https://consent.google.com/ml?continue=' + encodeURIComponent('https://evil.com/x') }) };
r = await call(SHORT); ok(r.res.status === 400 && calls.length === 1, 'consent evil');
// dominio malicioso nunca se consulta
routes = { [SHORT]: R(302, { location: 'https://evil.com/maps/dir/a/b' }), 'https://evil.com/maps/dir/a/b': R(200, {}, 'x') };
r = await call(SHORT); ok(r.res.status === 400 && calls.length === 1, 'evil no consultado');
routes = { [SHORT]: R(302, { location: 'https://www.google.com.evil.com/maps/dir/a/b' }) };
r = await call(SHORT); ok(r.res.status === 400 && calls.length === 1, 'google.com.evil.com rechazado');
routes = { [SHORT]: R(302, { location: 'http://www.google.com/maps/dir/a/b' }) };
r = await call(SHORT); ok(r.res.status === 400, 'http rechazado');
// entradas no válidas
for (const bad of ['', 'nonsense', 'https://evil.com/x', 'https://goo.gl/other', 'https://maps.app.goo.gl.evil.com/a', 'http://maps.app.goo.gl/a', 'https://www.google.com/maps/dir/a/b', 'http://169.254.169.254/']) {
  routes = {}; r = await call(bad); ok(r.res.status === 400 && calls.length === 0, 'rechaza ' + bad);
}
// origen
routes = {}; r = await call(SHORT, { origin: 'https://evil.com' }); ok(r.res.status === 403 && calls.length === 0 && !r.res.headers.get('access-control-allow-origin'), '403 origen');
r = await call(SHORT, { origin: null }); ok(r.res.status === 403, '403 sin origin');
r = await call(SHORT, { method: 'OPTIONS' }); ok(r.res.status === 204 && r.res.headers.get('access-control-allow-origin') === O, 'OPTIONS');
r = await call(SHORT, { method: 'POST' }); ok(r.res.status === 405, 'POST');
// HTML 200 con enlace dentro
routes = { [SHORT]: R(200, {}, '<a href="https://www.google.com/maps/dir/A/B/@1,2,3z/data=!1\\u0026x">') };
r = await call(SHORT); ok(r.res.status === 200 && r.body.url.startsWith('https://www.google.com/maps/dir/A/B/') && r.body.url.includes('&x'), 'html fallback');
// 200 sin nada
routes = { [SHORT]: R(200, {}, '<html>nada</html>') }; r = await call(SHORT); ok(r.res.status === 502, '200 vacío');
// 404, sin location, bucle, fetch lanza
routes = { [SHORT]: R(404) }; r = await call(SHORT); ok(r.res.status === 502, '404');
routes = { [SHORT]: R(302) }; r = await call(SHORT); ok(r.res.status === 502, 'sin location');
routes = { [SHORT]: R(302, { location: SHORT }) }; r = await call(SHORT); ok(r.res.status === 502 && calls.length === 8, 'límite de saltos');
routes = { [SHORT]: new Error('boom') }; r = await call(SHORT); ok(r.res.status === 502, 'fetch falla');
// Location relativa
routes = { [SHORT]: R(302, { location: '/other' }), 'https://maps.app.goo.gl/other': R(302, { location: LONG }) };
r = await call(SHORT); ok(r.body.url === LONG, 'relativa');
// la respuesta nunca incluye contenido de la página
routes = { [SHORT]: R(200, {}, 'SECRETO') }; r = await call(SHORT); ok(!JSON.stringify(r.body).includes('SECRETO'), 'no filtra contenido');
console.log('WORKER OK', n, 'aserciones');
