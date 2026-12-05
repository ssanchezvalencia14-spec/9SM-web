/* Direcciones y nombres de la base de pruebas. Todo es local y ficticio:
 * un proyecto «demo-» de Firebase no existe en la nube.
 *
 * Puertos: cada hilo de trabajo usa los suyos (docs/plan.md). Se eligen, en
 * este orden, con las variables PUERTO_WEB, PUERTO_BASE y PUERTO_ACCESO, con
 * el archivo .puertos.local.json (lo escribe «npm run puertos -- 5320») o, si
 * no hay nada, 5310, 9310 y 9311. */
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PROYECTO = 'demo-9sm';
export const NS = 'demo-9sm-default-rtdb';
export const ARCHIVO_PUERTOS = path.join(RAIZ, '.puertos.local.json');
export const PUERTOS_INICIALES = { web: 5310, base: 9310, acceso: 9311 };

function leerPuertos() {
  let local = {};
  try { local = JSON.parse(fs.readFileSync(ARCHIVO_PUERTOS, 'utf8')); } catch { /* sin archivo: valores iniciales */ }
  const env = { web: process.env.PUERTO_WEB, base: process.env.PUERTO_BASE, acceso: process.env.PUERTO_ACCESO };
  const out = {};
  for (const k of Object.keys(PUERTOS_INICIALES)) {
    const v = Number(env[k] || local[k] || PUERTOS_INICIALES[k]);
    if (!Number.isInteger(v) || v < 1024 || v > 65535) throw new Error(`Puerto no válido para «${k}»: ${env[k] || local[k]}`);
    out[k] = v;
  }
  if (new Set(Object.values(out)).size !== 3) throw new Error('Los tres puertos deben ser distintos: ' + JSON.stringify(out));
  return out;
}

export const PUERTOS = leerPuertos();
export const WEB = 'http://127.0.0.1:' + PUERTOS.web;
export const BASE = 'http://127.0.0.1:' + PUERTOS.base;
export const ACCESO = 'http://127.0.0.1:' + PUERTOS.acceso;
export const CRON_SECRET = 'secreto-de-pruebas';
export const CLAVE_BARBERO = 'prueba123';
