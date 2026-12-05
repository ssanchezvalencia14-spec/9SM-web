/* Servidor local: sirve la web y las funciones de api/ contra la base de
 * pruebas. Los archivos del repo no cambian: el HTML se reescribe al vuelo
 * para que apunte a los emuladores.
 *
 * Los avisos push no salen a internet: quedan anotados en /__pruebas/avisos.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { RAIZ, PROYECTO, NS, PUERTOS, BASE, CRON_SECRET } from './entorno.mjs';
import { paraPruebas } from './desvio.mjs';

Object.assign(process.env, {
  FIREBASE_DATABASE_EMULATOR_HOST: '127.0.0.1:' + PUERTOS.base,
  FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:' + PUERTOS.acceso,
  GCLOUD_PROJECT: PROYECTO,
  CRON_SECRET,
});
delete process.env.FIREBASE_SERVICE_ACCOUNT;

const require = createRequire(import.meta.url);
let avisos = [];
const webpush = require('web-push');
webpush.setVapidDetails = () => {};
webpush.sendNotification = async (sub, cuerpo) => { avisos.push({ endpoint: sub.endpoint, ...JSON.parse(cuerpo) }); };

const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.mp4': 'video/mp4', '.webm': 'video/webm', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2' };

function leerCuerpo(req) {
  return new Promise((ok) => { const t = []; req.on('data', (d) => t.push(d)); req.on('end', () => ok(Buffer.concat(t).toString('utf8'))); });
}

/* Imita lo que Vercel añade a req y res */
async function api(nombre, req, res) {
  const archivo = path.join(RAIZ, 'api', nombre + '.js');
  if (!/^[a-z-]+$/.test(nombre) || !fs.existsSync(archivo)) { res.writeHead(404); return res.end(); }
  req.body = await leerCuerpo(req);
  res.status = (c) => { res.statusCode = c; return res; };
  res.json = (o) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)); return res; };
  await require(archivo)(req, res);
}

/* Las llamadas REST de la web (/__db/bookings.json) van al emulador */
async function base(url, req, res) {
  const destino = new URL(BASE + url.pathname.slice('/__db'.length) + url.search);
  destino.searchParams.set('ns', NS);
  const cuerpo = await leerCuerpo(req);
  const r = await fetch(destino, { method: req.method, headers: { 'Content-Type': 'application/json' }, body: cuerpo || undefined });
  res.writeHead(r.status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(await r.text());
}

function estatico(url, res) {
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/') rel = '/index.html';
  const archivo = path.join(RAIZ, rel);
  // Se mira la ruta ya resuelta: así no sirven ni «//pruebas» ni «/API»
  const privado = /^(api|pruebas|node_modules|\.)/i.test(path.relative(RAIZ, archivo));
  if (privado || !archivo.startsWith(RAIZ + path.sep) || !fs.existsSync(archivo) || !fs.statSync(archivo).isFile()) { res.writeHead(404); return res.end('No existe'); }
  const ext = path.extname(archivo).toLowerCase();
  const html = ext === '.html' ? paraPruebas(fs.readFileSync(archivo, 'utf8'), rel) : null;
  res.writeHead(200, { 'Content-Type': TIPOS[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  if (html !== null) return res.end(html);
  fs.createReadStream(archivo).pipe(res);
}

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://local');
    if (url.pathname === '/__pruebas/avisos') {
      if (req.method === 'DELETE') avisos = [];
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify(avisos));
    }
    if (url.pathname.startsWith('/api/')) return await api(url.pathname.slice(5), req, res);
    if (url.pathname.startsWith('/__db/')) return await base(url, req, res);
    return estatico(url, res);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }
}).listen(PUERTOS.web, '127.0.0.1', () => console.log('Web de pruebas en http://127.0.0.1:' + PUERTOS.web));
