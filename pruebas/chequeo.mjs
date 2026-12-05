/* Chequeo rápido: sintaxis de api/, pruebas/ y los <script> de cada página. */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { RAIZ } from './entorno.mjs';
import { paraPruebas } from './desvio.mjs';

let errores = 0;
const js = ['sw.js', ...['api', 'js', 'pruebas', 'pruebas/e2e', 'pruebas/reglas', 'pruebas/pantallas', 'pruebas/herramientas', 'herramientas'].flatMap((d) =>
  fs.readdirSync(path.join(RAIZ, d)).filter((f) => /\.m?js$/.test(f)).map((f) => d + '/' + f))];
for (const f of js) {
  try { execFileSync(process.execPath, ['--check', path.join(RAIZ, f)], { stdio: 'pipe' }); }
  catch (e) { errores++; console.error(f + '\n' + e.stderr); }
}
for (const f of fs.readdirSync(RAIZ).filter((f) => f.endsWith('.html'))) {
  const html = fs.readFileSync(path.join(RAIZ, f), 'utf8');
  for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
    try { new vm.Script(m[1], { filename: f }); }
    catch (e) { errores++; console.error(`${f} (línea ${html.slice(0, m.index).split('\n').length}): ${e.message}`); }
  }
}
// web-9sm-nexo.html es la copia de index.html
if (!fs.readFileSync(path.join(RAIZ, 'index.html')).equals(fs.readFileSync(path.join(RAIZ, 'web-9sm-nexo.html')))) {
  errores++; console.error('index.html y web-9sm-nexo.html deben ser iguales');
}
// Cada página debe poder desviarse a la base de pruebas
for (const f of fs.readdirSync(RAIZ).filter((f) => f.endsWith('.html'))) {
  try { paraPruebas(fs.readFileSync(path.join(RAIZ, f), 'utf8'), f); }
  catch (e) { errores++; console.error(e.message); }
}
if (errores) process.exit(1);
console.log('Chequeo correcto.');
