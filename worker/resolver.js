// Resolvedor de enlaces cortos de Google Maps (Cloudflare Worker, plan gratuito).
//
// Para qué: maps.app.goo.gl/XXXX redirige a la URL larga con origen/destino, pero un navegador
// no puede seguir esa redirección desde una web (CORS). Este Worker la sigue y devuelve solo
// {"url": "<enlace largo>"}.
//
// Cómo desplegarlo (gratis, sin tarjeta):
//   1. Crea cuenta en https://dash.cloudflare.com
//   2. Workers & Pages → Create → Create Worker → "Hello World" → Deploy
//   3. Edit code → borra todo, pega este archivo → Deploy
//   4. Copia la URL https://<nombre>.<usuario>.workers.dev y pégala en la app:
//      Ajustes → "Resolvedor de enlaces cortos".
//
// Seguridad: solo acepta enlaces cortos de Google, solo sigue redirecciones hacia dominios de
// Google, solo contesta a peticiones desde ORIGENES y solo devuelve el enlace final (nunca el
// contenido de la página).

const ORIGENES = ['https://eldeldani.github.io'];
const CORTOS = /^(maps\.app\.goo\.gl|goo\.gl)$/i;
const SALTOS = /^(maps\.app\.goo\.gl|goo\.gl|(www\.|maps\.|consent\.)?google\.[a-z]{2,3}(?:\.[a-z]{2})?)$/i;
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const MAX_SALTOS = 8;

const json = (obj, status, origin) => new Response(JSON.stringify(obj), {
  status,
  headers: {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    ...(origin ? { 'access-control-allow-origin': origin, vary: 'Origin' } : {}),
  },
});

const hostOk = (u, re) => u.protocol === 'https:' && re.test(u.hostname);

export default {
  async fetch(req) {
    const origin = req.headers.get('Origin');
    if (!origin || !ORIGENES.includes(origin)) return json({ error: 'origen no permitido' }, 403);
    if (req.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: {
        'access-control-allow-origin': origin, 'access-control-allow-methods': 'GET, OPTIONS',
        'access-control-max-age': '86400', vary: 'Origin' } });
    }
    if (req.method !== 'GET') return json({ error: 'método no permitido' }, 405, origin);

    let cur;
    try { cur = new URL(new URL(req.url).searchParams.get('u') || ''); } catch (e) { return json({ error: 'enlace no válido' }, 400, origin); }
    if (!hostOk(cur, CORTOS) || (/^goo\.gl$/i.test(cur.hostname) && !cur.pathname.startsWith('/maps'))) {
      return json({ error: 'solo enlaces cortos de Google Maps' }, 400, origin);
    }

    try {
      for (let i = 0; i < MAX_SALTOS; i++) {
        const r = await fetch(cur.href, { redirect: 'manual', headers: { 'user-agent': UA, 'accept-language': 'es-ES,es;q=0.9' } });
        if (r.status >= 300 && r.status < 400) {
          const loc = r.headers.get('location');
          if (!loc) return json({ error: 'redirección sin destino' }, 502, origin);
          let next = new URL(loc, cur);
          if (!hostOk(next, SALTOS)) return json({ error: 'redirección a un dominio no permitido' }, 400, origin);
          // Pantalla de consentimiento: el enlace real viene en ?continue=
          if (/^consent\./i.test(next.hostname)) {
            const c = next.searchParams.get('continue');
            let t; try { t = new URL(c); } catch (e) { return json({ error: 'consentimiento sin destino' }, 502, origin); }
            if (!hostOk(t, SALTOS)) return json({ error: 'redirección a un dominio no permitido' }, 400, origin);
            next = t;
          }
          cur = next;
          if (/^(www\.|maps\.)?google\.[a-z]{2,3}(?:\.[a-z]{2})?$/i.test(cur.hostname) && /\/maps\/(dir|place|search)\//i.test(cur.pathname)) {
            return json({ url: cur.href }, 200, origin);
          }
          continue;
        }
        if (r.status === 200) { // a veces Google responde HTML con el enlace dentro
          const html = (await r.text()).slice(0, 400000).replace(/\\u0026/g, '&').replace(/&amp;/g, '&');
          const m = html.match(/https:\/\/www\.google\.[a-z]{2,3}(?:\.[a-z]{2})?\/maps\/(?:dir|place|search)\/[^"'<>\s\\]+/i);
          if (m) { let t; try { t = new URL(m[0]); } catch (e) {} if (t && hostOk(t, SALTOS)) return json({ url: t.href }, 200, origin); }
          if (/\/maps\//i.test(cur.pathname) && /^(www\.)?google\./i.test(cur.hostname)) return json({ url: cur.href }, 200, origin);
        }
        return json({ error: 'Google respondió ' + r.status }, 502, origin);
      }
      return json({ error: 'demasiadas redirecciones' }, 502, origin);
    } catch (e) {
      return json({ error: 'no se pudo contactar con Google' }, 502, origin);
    }
  },
};
