/* Guarda la suscripción push de un cliente (atada a sus citas), de un barbero
 * o de una cuenta de cliente (sirve para todas sus citas).
 *   Cliente: { rol: 'cliente', sub, claves: ['-Pxx', ...] }
 *   Barbero: { rol: 'barbero', sub, idToken }  (sesión del panel)
 *   Cuenta:  { rol: 'cuenta', sub }  con  Authorization de Google
 *            { rol: 'cuenta', sub, uid, quitar: true, apagar? }  este celular
 *            deja de recibir los avisos de esa cuenta
 */
const c = require('./_comun');
const a = require('./_avisos');
const { RUTAS } = require('./_modelo');

module.exports = async function(req, res) {
  if (c.cors(req, res)) return;
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST' });
  const b = c.cuerpo(req);
  if (!c.subValida(b.sub)) return res.status(400).json({ error: 'Suscripción no válida' });
  const sub = { endpoint: b.sub.endpoint, keys: { p256dh: b.sub.keys.p256dh, auth: b.sub.keys.auth } };
  const id = c.idSub(sub);
  try {
    if (b.rol === 'cuenta') return await (b.quitar ? quitar(req, res, b, sub) : vincular(req, res, sub));
    if (b.rol === 'barbero') {
      // Solo cuentas de correo y clave del personal: una cuenta de Google
      // (cliente) no recibe avisos de barbero aunque su correo se parezca
      const yo = await c.personal(await c.verificar(b.idToken));
      if (!yo) return res.status(403).json({ error: 'Esta cuenta no es de un barbero' });
      await c.db().ref('pushSubs/barberos/' + yo.id + '/' + id).set(sub);
      return res.json({ ok: true, barbero: yo.id });
    }
    // Cliente: solo citas que existen y siguen activas; como mucho 30 (series)
    const claves = (Array.isArray(b.claves) ? b.claves : []).filter(function(k) { return /^[-\w]{10,40}$/.test(k); }).slice(0, 30);
    let n = 0;
    for (const k of claves) {
      const cita = (await c.db().ref('bookings/' + k).once('value')).val();
      if (!cita || cita.status === 'cancelled') continue;
      await c.db().ref('pushSubs/citas/' + k + '/' + id).set(sub);
      n++;
    }
    if (!n) return res.status(404).json({ error: 'No hay citas activas' });
    return res.json({ ok: true, citas: n });
  } catch (e) {
    console.error('api/suscribir:', e);
    return res.status(500).json({ error: 'No se pudo guardar' });
  }
};

/* Activar avisos: una vez por cuenta, para esta y las próximas citas */
async function vincular(req, res, sub) {
  const tok = await c.sesion(req);
  if (!tok) return c.fallo(res, 401, 'Inicia sesión');
  if (!c.esCliente(tok)) return c.fallo(res, 403, 'Esta cuenta no es de cliente. Entra con Google.');
  // El token sigue válido un rato después de borrar la cuenta (api/cuenta)
  if (!(await a.existe(tok.uid))) return c.fallo(res, 401, 'Inicia sesión');
  // Un celular recibe los avisos de una sola cuenta: la última que los activó
  const todas = (await c.db().ref('pushSubs/cuentas').once('value')).val() || {};
  for (const otra of Object.keys(todas)) {
    if (otra !== tok.uid && Object.values(todas[otra] || {}).some(function(g) { return mismoEquipo(g, sub); })) await soltar(otra, sub);
  }
  await c.db().ref(RUTAS.subsCuenta(tok.uid) + '/' + c.idSub(sub)).set(sub);
  await c.db().ref(RUTAS.estado(tok.uid) + '/avisosActivos').transaction(function(v) { return v || Date.now(); });
  if (!(await a.sigue(tok.uid))) return c.fallo(res, 401, 'Inicia sesión');
  return res.json({ ok: true });
}

/* Quitar este celular. No pide sesión: al cerrarla ya no hay, y quien conoce
   la dirección y la clave de la suscripción es ese mismo celular. Solo borra;
   nunca crea nada. Con `apagar` y la sesión de la cuenta, si no le queda ningún
   celular, la cuenta queda con los avisos apagados. */
async function quitar(req, res, b, sub) {
  if (!a.uidValido(b.uid)) return c.fallo(res, 400, 'Datos no válidos');
  await soltar(b.uid, sub);
  if (b.apagar) {
    const tok = await c.sesion(req);
    if (tok && c.esCliente(tok) && tok.uid === b.uid && await a.existe(tok.uid)) {
      const quedan = (await c.db().ref(RUTAS.subsCuenta(tok.uid)).once('value')).val();
      if (!quedan) {
        await c.db().ref(RUTAS.estado(tok.uid) + '/avisosActivos').remove();
        await a.sigue(tok.uid);
      }
    }
  }
  return res.json({ ok: true });
}

function mismoEquipo(guardada, sub) {
  return !!(guardada && guardada.endpoint === sub.endpoint && guardada.keys && guardada.keys.auth === sub.keys.auth);
}

/* Quita el celular de la cuenta y de las citas de esa cuenta (si las activó
   con el botón de la cita). Los avisos de citas sin cuenta y los del panel
   no se tocan. */
async function soltar(uid, sub) {
  const citas = (await c.db().ref('bookings').orderByChild('uid').equalTo(uid).once('value')).val() || {};
  const rutas = [RUTAS.subsCuenta(uid)].concat(Object.keys(citas).map(function(k) { return 'pushSubs/citas/' + k; }));
  // A la vez: con mucho historial, una por una el navegador se cansa de esperar
  await Promise.all(rutas.map(async function(ruta) {
    const guardadas = (await c.db().ref(ruta).once('value')).val() || {};
    for (const id of Object.keys(guardadas)) {
      if (mismoEquipo(guardadas[id], sub)) await c.db().ref(ruta + '/' + id).remove();
    }
  }));
}
