/* Llena personal/{uid}: la lista de barberos y administradores que usan las
 * reglas de la base y api/ (docs/datos.md › Roles).
 *
 * Toma los correos de siteConfig/config/barbers (y, si faltan, los mismos de
 * respaldo que usa el panel), busca cada cuenta de correo y clave en Firebase
 * Auth y escribe { id, correo, admin } bajo su uid. No borra nada.
 *
 *   node herramientas/personal.mjs                 base de pruebas, solo muestra el plan
 *   node herramientas/personal.mjs --aplicar       base de pruebas, escribe
 *   node herramientas/personal.mjs --real          base real, solo muestra el plan
 *   node herramientas/personal.mjs --real --aplicar
 *
 * Antes de --aplicar, confirma cada fila: si alguien registró el correo de un
 * barbero antes que la barbería, la fecha de creación no cuadra; esa fila se
 * quita en la consola de Firebase Auth y se vuelve a correr.
 *
 * Con --real necesita FIREBASE_SERVICE_ACCOUNT en el entorno (nunca en un
 * archivo del repo) y es un paso de la fase 5: se corre ANTES de aplicar las
 * reglas nuevas, o el panel se queda sin datos.
 */
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { PUERTOS, PROYECTO } from '../pruebas/entorno.mjs';

const args = new Set(process.argv.slice(2));
const real = args.has('--real'), aplicar = args.has('--aplicar');
if (real) {
  if (!process.env.FIREBASE_SERVICE_ACCOUNT) { console.error('Falta FIREBASE_SERVICE_ACCOUNT en el entorno'); process.exit(1); }
  delete process.env.FIREBASE_DATABASE_EMULATOR_HOST;
  delete process.env.FIREBASE_AUTH_EMULATOR_HOST;
} else {
  Object.assign(process.env, { FIREBASE_DATABASE_EMULATOR_HOST: '127.0.0.1:' + PUERTOS.base, FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:' + PUERTOS.acceso, GCLOUD_PROJECT: PROYECTO });
}
const c = createRequire(import.meta.url)('../api/_comun.js');

/* Los mismos correos de respaldo que BARBER_MAP en panel-barbero.html */
const RESPALDO = [
  { email: 'barbero1@9smnexo.com', id: 'b1', admin: true },
  { email: 'barbero2@9smnexo.com', id: 'b2' },
  { email: 'barbero3@9smnexo.com', id: 'b3' },
  { email: 'admin@9smnexo.com', id: 'admin', admin: true },
];

export async function planPersonal() {
  const cfg = (await c.db().ref('siteConfig/config/barbers').once('value')).val() || [];
  const lista = (Array.isArray(cfg) ? cfg : Object.values(cfg)).filter((b) => b && b.id && b.email);
  const porCorreo = new Map(lista.map((b) => [String(b.email).toLowerCase(), { email: b.email, id: b.id, admin: b.admin }]));
  for (const r of RESPALDO) {
    const k = r.email.toLowerCase();
    if (!porCorreo.has(k)) porCorreo.set(k, r);
    else if (porCorreo.get(k).admin !== true && porCorreo.get(k).admin !== false) porCorreo.get(k).admin = r.admin;
  }
  const plan = {}, notas = [], creadas = {};
  for (const [correo, b] of porCorreo) {
    let u;
    try { u = await c.admin.auth(c.db().app).getUserByEmail(correo); } catch { notas.push(`${correo}: sin cuenta en Firebase Auth (se omite)`); continue; }
    if (!u.providerData.some((p) => p.providerId === 'password')) { notas.push(`${correo}: no entra con correo y clave (se omite)`); continue; }
    plan[u.uid] = { id: b.id, correo, admin: b.admin === true };
    creadas[u.uid] = u.metadata && u.metadata.creationTime;
  }
  return { plan, notas, creadas };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!real) {
    try { await fetch(`http://127.0.0.1:${PUERTOS.base}/.json?ns=x`); } catch { console.error('No responde la base de pruebas: enciende «npm run emuladores»'); process.exit(1); }
  }
  const { plan, notas, creadas } = await planPersonal();
  console.log(`Base: ${real ? 'REAL' : 'de pruebas'}`);
  for (const [uid, p] of Object.entries(plan)) console.log(`  ${p.correo} → ${p.id}${p.admin ? ' (administrador)' : ''}  uid ${uid}  cuenta creada ${creadas[uid] || '?'}`);
  for (const n of notas) console.log('  ' + n);
  if (!aplicar) { console.log('Solo el plan. Agrega --aplicar para escribirlo.'); process.exit(0); }
  await c.db().ref('personal').update(plan);
  console.log(`Escritos ${Object.keys(plan).length} en personal/.`);
  process.exit(0);
}
