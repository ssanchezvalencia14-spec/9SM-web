/* Recordatorios: el día antes y 2 horas antes de cada cita pendiente, y
 * «ya toca corte» a las cuentas que llevan 3 semanas sin reservar.
 * Lo llama cada hora el flujo de GitHub Actions con
 *   Authorization: Bearer CRON_SECRET
 * Cada recordatorio se marca en la cita (rec24 / rec2) para no repetirlo;
 * «ya toca corte», en cuentas/{uid}/estado/yaTocaEnviado.
 */
const c = require('./_comun');
const a = require('./_avisos');
const { RUTAS } = require('./_modelo');
const HORA = 3600 * 1000;
const DIAS_SIN_RESERVAR = 21;
/* «Ya toca corte» solo sale de día (hora de Colombia): de 10 a. m. a 7 p. m. */
const DESDE = 10, HASTA = 19;

module.exports = async function(req, res) {
  const secreto = process.env.CRON_SECRET;
  if (!secreto || req.headers.authorization !== 'Bearer ' + secreto) return res.status(401).json({ error: 'No autorizado' });
  try {
    const ahora = Date.now();
    // Solo hace falta mirar hoy y mañana (hora de Colombia)
    const hoy = a.dia(ahora), manana = a.dia(ahora + 24 * HORA), pasado = a.dia(ahora + 48 * HORA);
    const snap = await c.db().ref('bookings').orderByChild('date').startAt(hoy).endAt(pasado).once('value');
    const todas = snap.val() || {};
    let enviados = 0;
    for (const k of Object.keys(todas)) {
      const b = todas[k];
      if (!b || b.status !== 'pending' || !b.time) continue;
      const falta = c.msCita(b) - ahora;
      if (!(falta > 0)) continue;
      let tipo = null;
      if (falta <= 2.5 * HORA && !b.rec2) tipo = 'rec2';
      else if (falta <= 26 * HORA && falta > 3 * HORA && !b.rec24) tipo = 'rec24';
      if (!tipo) continue;
      // Marca primero (una sola vez aunque el cron se solape)
      const r = await c.db().ref('bookings/' + k + '/' + tipo).transaction(function(v) { return v ? undefined : ahora; });
      if (!r.committed) continue;
      if (tipo === 'rec2') await c.db().ref('bookings/' + k + '/rec24').transaction(function(v) { return v || ahora; });
      const cuando = (b.date === hoy ? 'hoy' : b.date === manana ? 'mañana' : c.fechaTxt(b.date)) + ' a las ' + c.hora12(b.time);
      await a.avisarDeCita(k, b, {
        tipo: 'recordatorio',
        titulo: tipo === 'rec2' ? 'Tu cita es en un rato' : 'Recordatorio de tu cita',
        texto: (b.service || 'Tu cita') + ' con ' + (c.corto(b.barberName) || 'tu barbero') + ', ' + c.punto(cuando) + ' Si no puedes ir, cancélala en Mis citas.',
        url: '/', tag: 'rec-' + k
      });
      await c.enviarA('pushSubs/barberos/' + b.barber, {
        titulo: (tipo === 'rec2' ? 'Próxima cita: ' : 'Recordatorio de cita: ') + (b.nombre || 'Cliente'),
        texto: (b.service || 'Servicio') + ', ' + c.punto(cuando),
        url: '/panel-barbero.html', tag: 'rec-' + k
      });
      enviados++;
    }
    enviados += await yaToca(ahora);
    return res.json({ ok: true, enviados: enviados });
  } catch (e) {
    console.error('api/recordatorios:', e);
    return res.status(500).json({ error: 'Falló el recordatorio' });
  }
};

/* Cuentas con avisos activos cuya última reserva tiene 21 días o más y sin
   citas pendientes. Sale una vez por cada temporada sin reservar. */
async function yaToca(ahora) {
  const hora = new Date(ahora - 5 * HORA).getUTCHours();
  if (hora < DESDE || hora >= HASTA) return 0;
  const hoy = a.dia(ahora), limite = a.dia(ahora - DIAS_SIN_RESERVAR * 24 * HORA);
  const cuentas = (await c.db().ref('cuentas').once('value')).val() || {};
  let enviados = 0;
  for (const uid of Object.keys(cuentas)) {
    const e = (cuentas[uid] && cuentas[uid].estado) || {};
    const ultima = e.ultimaReserva;
    if (!e.avisosActivos || !ultima || ultima > limite || e.yaTocaEnviado > ultima) continue;
    try {
      const citas = Object.values((await c.db().ref('bookings').orderByChild('uid').equalTo(uid).once('value')).val() || {});
      // Ni citas por venir ni una de hace poco (reservada con mucha anticipación),
      // aunque el barbero todavía no la haya marcado como completada
      if (citas.some(function(b) { return b && b.status !== 'cancelled' && b.status !== 'blocked' && String(b.date || '') > limite; })) continue;
      if (!(await a.existe(uid))) continue;
      const r = await c.db().ref(RUTAS.estado(uid) + '/yaTocaEnviado').transaction(function(v) { return v > ultima ? undefined : hoy; });
      if (!r.committed) continue;
      const aviso = { tipo: 'yaToca', titulo: 'Ya toca corte', texto: 'Hace más de 3 semanas que no reservas. Aparta tu hora cuando quieras.', url: '/', tag: 'yatoca' };
      let anotado;
      try {
        // La cuenta pudo borrarse justo antes de marcar: no queda nada suelto
        anotado = (await a.sigue(uid)) && (await a.anotar(uid, aviso));
      } catch (err) {
        await desmarcar(uid, e.yaTocaEnviado);
        throw err;
      }
      if (!anotado) continue;
      await a.enviarSinRepetir([RUTAS.subsCuenta(uid)], { titulo: aviso.titulo, texto: aviso.texto, url: aviso.url, tag: aviso.tag });
      enviados++;
    } catch (err) {
      console.error('ya toca corte, ' + uid + ':', err);
    }
  }
  return enviados;
}

/* El aviso no quedó en ninguna parte: se quita la marca y la próxima corrida
   lo intenta. Un fallo aquí no tapa el error que lo trajo. */
async function desmarcar(uid, antes) {
  try {
    await c.db().ref(RUTAS.estado(uid) + '/yaTocaEnviado').set(antes || null);
    await a.sigue(uid);
  } catch (e) { console.error('ya toca corte, marca de ' + uid + ':', e); }
}
