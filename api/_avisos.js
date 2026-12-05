/* Piezas de los avisos que comparten api/suscribir, api/recordatorios y
 * api/avisar (tarea 5). Empieza por «_»: no cuenta como función en Vercel. */
const c = require('./_comun');
const { RUTAS } = require('./_modelo');

function uidValido(uid) { return typeof uid === 'string' && /^[\w-]{1,128}$/.test(uid); }

/* ¿La cuenta sigue existiendo? Su token (y el uid de sus citas) sobreviven un
   rato al borrado: nunca se escribe nada para una cuenta que ya no está. */
async function existe(uid) {
  if (!uidValido(uid)) return false;
  c.db();     // deja iniciada la aplicación de Firebase
  try { await c.admin.auth().getUser(uid); return true; }
  catch (e) { if (e && e.code === 'auth/user-not-found') return false; throw e; }
}

/* Si la cuenta se borró mientras se escribía, no queda nada suelto */
async function sigue(uid) {
  if (await existe(uid)) return true;
  const quitar = {};
  quitar[RUTAS.cuenta(uid)] = null;
  quitar[RUTAS.subsCuenta(uid)] = null;
  await c.db().ref().update(quitar);
  return false;
}

/* Deja un aviso en la lista de Mi cuenta, sin mandarlo a ningún celular */
async function anotar(uid, aviso) {
  if (!(await existe(uid))) return false;
  await c.db().ref(RUTAS.avisos(uid)).push({
    tipo: aviso.tipo, titulo: aviso.titulo, texto: aviso.texto, url: aviso.url || '/', ts: Date.now(), leido: false
  });
  // Ya quedó escrito: si no se puede volver a comprobar, el aviso sale igual
  try { if (await existe(uid)) return true; }
  catch (e) { console.error('avisos, cuenta ' + uid + ':', e); return true; }
  // Se borró mientras se escribía: se limpia y no se manda nada
  return sigue(uid);
}

/* Envía una sola vez a cada celular aunque esté suscrito en varias rutas (la
   cita y la cuenta), y borra de todas las suscripciones que ya no existen */
async function enviarSinRepetir(rutas, aviso) {
  const equipos = new Map();
  for (const ruta of rutas) {
    const subs = (await c.db().ref(ruta).once('value')).val() || {};
    Object.keys(subs).forEach(function(k) {
      const sub = subs[k];
      if (!sub || !sub.endpoint) return;
      if (!equipos.has(sub.endpoint)) equipos.set(sub.endpoint, { sub: sub, refs: [] });
      equipos.get(sub.endpoint).refs.push(ruta + '/' + k);
    });
  }
  const cuerpo = JSON.stringify(aviso);
  await Promise.all(Array.from(equipos.values()).map(async function(e) {
    try {
      await c.push().sendNotification(e.sub, cuerpo, { TTL: 6 * 3600 });
    } catch (err) {
      if (err && (err.statusCode === 404 || err.statusCode === 410)) {
        for (const r of e.refs) await c.db().ref(r).remove();
      }
    }
  }));
  return equipos.size;
}

/* Aviso de una cita: a los celulares de la cita y a los de su cuenta, sin
   repetir, y a la lista de Mi cuenta si la cita tiene una cuenta que existe */
async function avisarDeCita(clave, cita, aviso) {
  let uid = null;
  // Si no se puede comprobar la cuenta, el aviso de la cita sale igual
  try { if (cita.uid && await existe(cita.uid)) uid = cita.uid; } catch (e) { console.error('avisos, cuenta de ' + clave + ':', e); }
  const rutas = ['pushSubs/citas/' + clave];
  if (uid) {
    rutas.push(RUTAS.subsCuenta(uid));
    try { await anotar(uid, aviso); } catch (e) { console.error('avisos, lista de ' + clave + ':', e); }
  }
  return enviarSinRepetir(rutas, { titulo: aviso.titulo, texto: aviso.texto, url: aviso.url || '/', tag: aviso.tag });
}

/* «AAAA-MM-DD» en Colombia (UTC−5 todo el año) */
function dia(ms) { return new Date(ms - 5 * 3600e3).toISOString().slice(0, 10); }

module.exports = { uidValido, existe, sigue, anotar, enviarSinRepetir, avisarDeCita, dia };
