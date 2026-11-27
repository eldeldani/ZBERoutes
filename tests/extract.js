// Saca de index.html los trozos de JS que se prueban por separado (geometría y enlaces).
const fs = require('fs'), path = require('path');
const out = path.join(__dirname, '.build'); fs.mkdirSync(out, { recursive: true });
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const js = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1])[0];
const part = (a, b) => js.split(a)[1].split(b)[0];
fs.writeFileSync(out + '/main.js', js);
fs.writeFileSync(out + '/geo.js', part('// ---- geometría ----', '// ---- fin geometría ----'));
fs.writeFileSync(out + '/links.js', part('// ---- enlaces ----', '// ---- fin enlaces ----'));
fs.copyFileSync(path.join(__dirname, '..', 'worker', 'resolver.js'), out + '/resolver.mjs');
