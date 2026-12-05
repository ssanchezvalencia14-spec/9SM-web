/* Direcciones y nombres de la base de pruebas. Todo es local y ficticio:
 * un proyecto «demo-» de Firebase no existe en la nube. */
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PROYECTO = 'demo-9sm';
export const NS = 'demo-9sm-default-rtdb';
export const PUERTOS = { web: 5310, base: 9310, acceso: 9311 };
export const WEB = 'http://127.0.0.1:' + PUERTOS.web;
export const BASE = 'http://127.0.0.1:' + PUERTOS.base;
export const ACCESO = 'http://127.0.0.1:' + PUERTOS.acceso;
export const CRON_SECRET = 'secreto-de-pruebas';
export const CLAVE_BARBERO = 'prueba123';
