/* Cuenta del cliente (tarea 2): perfil con WhatsApp, citas propias y borrar
 * la cuenta. Contrato: docs/contratos.md › api/cuenta.
 *
 *   GET                         { uid, nuevo, perfil, proximas, historial }
 *   PUT    { nombre, whatsapp } { ok, perfil }
 *   DELETE                      { ok, citasDesligadas }
 *
 * El uid sale siempre del token verificado, nunca de lo que mande el cliente:
 * así cada cuenta solo lee y borra lo suyo.
 */
const c = require('./_comun');
const { RUTAS, whatsapp } = require('./_modelo');

const CAMPOS = ['date', 'time', 'mins', 'barber', 'barberName', 'service', 'status', 'nombre', 'telefono', 'code', 'seriesId', 'seriesEvery', 'seriesIndex', 'seriesTotal'];
const HISTORIAL_MAX = 50;

/* «AAAA-MM-DD» de hoy en Colombia (UTC−5 todo el año) */
function hoy() { return new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10); }

async function citasDe(uid) {
  return (await c.db().ref('bookings').orderByChild('uid').equalTo(uid).once('value')).val() || {};
}

/* El token sigue siendo válido hasta una hora después de borrar la cuenta:
   sin esto, otro celular con la sesión abierta podría volver a crearla. */
async function acceso(uid) {
  c.db();     // deja iniciada la aplicación de Firebase
  try { return await c.admin.auth().getUser(uid); }
  catch (e) { if (e && e.code === 'auth/user-not-found') return null; throw e; }
}

/* Google puede quedar unido al acceso con clave de un barbero (esté ya o no en
   la lista del personal): borrarlo dejaría al equipo sin panel */
async function esDelEquipo(tok) {
  const [lista, usuario] = await Promise.all([c.personal(tok), acceso(tok.uid)]);
  return !!lista || !!(usuario && usuario.providerData.some(function(p) { return p.providerId === 'password'; }));
}

function publico(perfil) {
  if (!perfil || !perfil.whatsapp) return null;
  return { nombre: perfil.nombre || '', correo: perfil.correo || '', whatsapp: perfil.whatsapp };
}

function soloCampos(cita) {
  const o = {};
  CAMPOS.forEach(function(f) { if (cita[f] != null) o[f] = cita[f]; });
  return o;
}

async function leer(uid) {
  const [perfilSnap, citas] = await Promise.all([c.db().ref(RUTAS.perfil(uid)).once('value'), citasDe(uid)]);
  const dia = hoy();
  const cuando = function(k) { return String(citas[k].date || '') + String(citas[k].time || ''); };
  const claves = Object.keys(citas).filter(function(k) { return citas[k] && citas[k].status !== 'blocked'; });
  const esProxima = function(k) { return citas[k].status === 'pending' && String(citas[k].date || '') >= dia; };
  const proximas = {}, historial = {};
  claves.filter(esProxima).sort(function(a, z) { return cuando(a).localeCompare(cuando(z)); })
    .forEach(function(k) { proximas[k] = soloCampos(citas[k]); });
  claves.filter(function(k) { return !esProxima(k); }).sort(function(a, z) { return cuando(z).localeCompare(cuando(a)); })
    .slice(0, HISTORIAL_MAX).forEach(function(k) { historial[k] = soloCampos(citas[k]); });
  const perfil = publico(perfilSnap.val());
  return { uid: uid, nuevo: !perfil, perfil: perfil, proximas: proximas, historial: historial };
}

async function guardar(tok, datos, res) {
  const nombre = typeof datos.nombre === 'string' ? datos.nombre.replace(/\s+/g, ' ').trim() : '';
  if (!nombre || nombre.length > 80) return c.fallo(res, 400, nombre ? 'El nombre es demasiado largo (máximo 80 letras)' : 'Escribe tu nombre', { campo: 'nombre' });
  const numero = typeof datos.whatsapp === 'string' ? whatsapp(datos.whatsapp) : null;
  if (!numero) return c.fallo(res, 400, 'Escribe un WhatsApp válido, por ejemplo 300 123 4567', { campo: 'whatsapp' });
  const ref = c.db().ref(RUTAS.perfil(tok.uid));
  const antes = (await ref.once('value')).val() || {};
  const ahora = Date.now();
  const perfil = { nombre: nombre, correo: String(tok.email || '').slice(0, 120), whatsapp: numero, creado: antes.creado || ahora, actualizado: ahora };
  await ref.set(perfil);
  // Si la cuenta se borró mientras se guardaba, no queda nada suelto
  if (!(await acceso(tok.uid))) { await ref.remove(); return c.fallo(res, 401, 'Inicia sesión'); }
  return res.json({ ok: true, perfil: publico(perfil) });
}

async function desligar(uid, citas, extra) {
  const cambios = Object.assign({}, extra);
  Object.keys(citas).forEach(function(k) { cambios['bookings/' + k + '/uid'] = null; });
  if (Object.keys(cambios).length) await c.db().ref().update(cambios);
  return Object.keys(citas).length;
}

/* Primero los datos (en una sola escritura) y al final el acceso: si algo
   falla a medias, el cliente todavía puede entrar y volver a intentarlo. */
async function borrar(uid, res) {
  const quitar = {};
  quitar[RUTAS.cuenta(uid)] = null;
  quitar[RUTAS.subsCuenta(uid)] = null;
  let n = await desligar(uid, await citasDe(uid), quitar);
  try { await c.admin.auth().deleteUser(uid); }
  catch (e) { if (!e || e.code !== 'auth/user-not-found') throw e; }
  // Por si entró una reserva o un perfil mientras se borraba
  n += await desligar(uid, await citasDe(uid), quitar);
  return res.json({ ok: true, citasDesligadas: n });
}

module.exports = async function(req, res) {
  // PUT no está en las cabeceras comunes (api/_comun.js es de la base común),
  // y c.cors cierra el OPTIONS: se responde aquí
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    return res.status(204).end();
  }
  c.cors(req, res);
  res.setHeader('Access-Control-Allow-Methods', 'GET, PUT, DELETE, OPTIONS');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET' && req.method !== 'PUT' && req.method !== 'DELETE') return c.fallo(res, 405, 'Método no permitido');
  try {
    const tok = await c.sesion(req);
    if (!tok) return c.fallo(res, 401, 'Inicia sesión');
    if (!c.esCliente(tok)) return c.fallo(res, 403, 'Esta cuenta no es de cliente. Entra con Google.');
    // DELETE no exige que el acceso exista: así se puede terminar un borrado a medias
    if (req.method === 'DELETE') {
      if (await esDelEquipo(tok)) return c.fallo(res, 403, 'Esta cuenta también entra al panel y no se borra desde aquí. Pídelo en la barbería.');
      return await borrar(tok.uid, res);
    }
    if (!(await acceso(tok.uid))) return c.fallo(res, 401, 'Inicia sesión');
    if (req.method === 'PUT') return await guardar(tok, c.cuerpo(req) || {}, res);
    return res.json(await leer(tok.uid));
  } catch (e) {
    console.error('api/cuenta:', e);
    return c.fallo(res, 500, 'No pudimos completar la operación. Inténtalo de nuevo.');
  }
};
