/* Sellos, sorteo, canje y porcentajes (tarea 3). Contrato:
 * docs/contratos.md › api/fidelidad. Modelo y reglas de negocio puras en
 * api/_modelo.js; datos en docs/datos.md › Cuenta.
 *
 * Todo entra por POST { accion, ... } con «Authorization: Bearer <idToken>».
 *   sellar      personal   un sello por cita atendida con cuenta; sorteo en el 5 y el 10
 *   premios     personal   premios disponibles de la cuenta de una cita
 *   canjear     personal   usa un premio en una cita pendiente, una sola vez
 *   porcentajes sesión     lee la tabla; con { config } la guarda (solo administrador)
 *   personal    admin      acceso al panel de los barberos de la configuración (P08)
 *
 * Idempotencia y concurrencia:
 *   - El sello, la tarjeta y el premio se escriben en una sola transacción
 *     sobre cuentas/{uid}: si la cita ya tiene sello, no se toca nada. Dos
 *     llamadas a la vez para la misma cita dan un solo sello y un solo sorteo.
 *   - El premio sorteado lleva como id la clave de la cita que lo dio: no
 *     puede haber dos premios por el mismo sello.
 *   - Canjear marca primero la cita (transacción sobre bookings/{clave}: solo
 *     si sigue pendiente y no tiene otro premio) y después el premio
 *     (transacción disponible → canjeado). Si lo segundo falla, se deshace lo
 *     primero. Una cita completada no acepta premios, así que el sello y el
 *     corte gratis no se cruzan.
 */
const crypto = require('crypto');
const c = require('./_comun');
const m = require('./_modelo');

const DIA = 24 * 3600e3;
const CLAVE = /^[\w-]{1,128}$/;
const ACCIONES = { sellar, premios, canjear, porcentajes, personal };

/* Error con código HTTP para responder con c.fallo */
function Falla(codigo, texto) { const e = new Error(texto); e.codigo = codigo; return e; }

module.exports = async function(req, res) {
  if (c.cors(req, res)) return;
  if (req.method !== 'POST') return c.fallo(res, 405, 'Método no permitido');
  try {
    const datos = c.cuerpo(req);
    const hacer = Object.prototype.hasOwnProperty.call(ACCIONES, datos.accion) ? ACCIONES[datos.accion] : null;
    if (!hacer) return c.fallo(res, 400, 'Acción desconocida', { campo: 'accion' });
    const tok = await c.sesion(req);
    if (!tok) return c.fallo(res, 401, 'Inicia sesión');
    const quien = await c.personal(tok);
    if (datos.accion !== 'porcentajes' && !quien) return c.fallo(res, 403, 'Solo el personal de la barbería puede hacer esto');
    if (datos.accion === 'personal' && !quien.admin) return c.fallo(res, 403, 'Solo el administrador da acceso al panel');
    return res.status(200).json(await hacer(datos, quien));
  } catch (e) {
    if (e && e.codigo) return c.fallo(res, e.codigo, e.message);
    console.error('fidelidad', e && e.message);
    return c.fallo(res, 500, 'No se pudo completar. Inténtalo de nuevo.');
  }
};

/* ── Lecturas comunes ── */

function claveValida(clave, campo) {
  if (typeof clave !== 'string' || !CLAVE.test(clave)) throw Falla(400, 'Falta la ' + (campo || 'cita'));
  return clave;
}

async function leerCita(clave) {
  const cita = (await c.db().ref('bookings/' + clave).once('value')).val();
  if (!cita) throw Falla(404, 'No existe esa cita');
  return cita;
}

/* Tabla vigente; si la guardada no sirve, la inicial */
async function tablaVigente() {
  const cfg = (await c.db().ref(m.RUTAS.fidelidad).once('value')).val();
  return cfg && !m.errorPorcentajes(cfg) ? cfg : m.FIDELIDAD_INICIAL;
}

function uidDe(cita) { return typeof cita.uid === 'string' && CLAVE.test(cita.uid) ? cita.uid : null; }
function nombrePremio(tipo) { return m.PREMIOS[tipo] || tipo; }
function primerNombre(cita) { return c.corto(cita.nombre) || 'Cliente'; }

/* ── sellar ── */

/* Pedidos de sello en curso en esta instancia, por cita. Dentro de un mismo
   proceso, una transacción que aborta ve las escrituras pendientes de otra
   (que aún puede repetirse con otro sorteo): por eso el segundo pedido espera
   al primero y responde con su resultado. Entre instancias distintas, la
   transacción aborta solo con datos ya guardados en la base. */
const sellando = new Map();

async function sellar(datos) {
  const clave = claveValida(datos.clave);
  const enVuelo = sellando.get(clave);
  if (enVuelo) {
    const r = await enVuelo;
    return r.sello && !r.yaEstaba ? { ok: true, yaEstaba: true, sello: r.sello, premio: r.premio } : r;
  }
  const p = sellarCita(clave);
  sellando.set(clave, p);
  try { return await p; } finally { sellando.delete(clave); }
}

async function sellarCita(clave) {
  const cita = await leerCita(clave);
  if (cita.status !== 'done') throw Falla(409, 'La cita todavía no está completada');
  const uid = uidDe(cita);
  if (!uid) return { ok: true, sinCuenta: true };
  if (cita.premio && cita.premio.tipo === 'corteGratis' && await premioCanjeadoEn(uid, cita.premio.id, clave)) {
    await marcarCita(clave, { sinSello: 'corteGratis' });
    return { ok: true, sinSello: 'corteGratis' };
  }

  const cfg = await tablaVigente();
  const ahora = Date.now();
  let creado = false;   // si el sello lo crea esta llamada (vale el último intento)
  const resultado = await c.db().ref(m.RUTAS.cuenta(uid)).transaction(function(cuenta) {
    creado = false;
    cuenta = cuenta || {};
    if (cuenta.sellos && cuenta.sellos[clave]) return;   // ya sellada: no se toca nada
    const t = cuenta.tarjeta || {};
    const antes = Number.isInteger(t.sellos) && t.sellos >= 0 && t.sellos < m.SELLOS_POR_TARJETA ? t.sellos : 0;
    const ciclo = Number.isInteger(t.ciclo) && t.ciclo > 0 ? t.ciclo : 1;
    const numero = antes + 1;
    const lleno = numero >= m.SELLOS_POR_TARJETA;
    cuenta.tarjeta = { sellos: lleno ? 0 : numero, ciclo: lleno ? ciclo + 1 : ciclo, total: (Number(t.total) || 0) + 1, actualizado: ahora };
    cuenta.sellos = Object.assign({}, cuenta.sellos, { [clave]: { numero: numero, ciclo: ciclo, ts: ahora } });
    if (m.SELLOS_CON_SORTEO.indexOf(numero) >= 0) {
      const tabla = cfg.sorteos['sello' + numero];
      const tipo = m.sortear(tabla, crypto.randomInt(0, 1e9) / 1e9);
      if (tipo) {
        cuenta.premios = Object.assign({}, cuenta.premios, { [clave]: {
          tipo: tipo, sello: numero, ciclo: ciclo, cita: clave, creado: ahora, vence: ahora + cfg.venceDias * DIA,
          estado: 'disponible', tabla: tabla
        } });
      }
    }
    creado = true;
    return cuenta;
  }, undefined, false);

  const cuenta = resultado.snapshot.val() || {};
  const s = (cuenta.sellos || {})[clave];
  if (!s) throw new Error('el sello no quedó guardado');
  const sello = { numero: s.numero, ciclo: s.ciclo };
  const p = (cuenta.premios || {})[clave];
  const premio = p ? { id: clave, tipo: p.tipo, vence: p.vence } : null;
  await marcarCita(clave, sello);

  if (!resultado.committed || !creado) return { ok: true, yaEstaba: true, sello: sello, premio: premio };

  // Avisos al cliente: solo la primera vez. Si fallan, el sello ya quedó.
  try {
    await c.avisarCuenta(uid, { tipo: 'sello', titulo: 'Sumaste un sello', texto: 'Llevas ' + sello.numero + ' de ' + m.SELLOS_POR_TARJETA + ' en tu tarjeta 9SM.', tag: 'sello-' + clave });
    if (premio) {
      await c.avisarCuenta(uid, { tipo: 'premio', titulo: 'Ganaste un premio', texto: nombrePremio(premio.tipo) + ' para tu próxima cita. Vence el ' + fechaCorta(premio.vence) + '.', tag: 'premio-' + clave });
    }
  } catch (e) { console.error('fidelidad aviso', e && e.message); }
  return { ok: true, sello: sello, premio: premio };
}

/* El corte gratis solo quita el sello si de verdad se canjeó en esta cita: un
   barbero puede escribir bookings/{clave}/premio directo en la base, pero no
   cuentas/{uid}/premios (solo el servidor) */
async function premioCanjeadoEn(uid, id, clave) {
  if (typeof id !== 'string' || !CLAVE.test(id)) return false;
  const p = (await c.db().ref(m.RUTAS.premios(uid) + '/' + id).once('value')).val();
  return !!(p && p.estado === 'canjeado' && p.citaCanje === clave && p.tipo === 'corteGratis');
}

/* Deja en la cita lo que pasó con su sello, para que el panel lo muestre y
   sepa qué citas completadas siguen sin sello (docs/datos.md › Cita › sello) */
function marcarCita(clave, valor) {
  return c.db().ref('bookings/' + clave + '/sello').set(Object.assign({}, valor, { ts: Date.now() }));
}

function fechaCorta(ms) {
  const d = new Date(ms - 5 * 3600e3);   // Colombia
  return c.fechaTxt(d.toISOString().slice(0, 10));
}

/* ── premios ── */

async function premios(datos) {
  const clave = claveValida(datos.clave);
  const cita = await leerCita(clave);
  const uid = uidDe(cita);
  if (!uid) return { ok: true, cliente: { nombre: primerNombre(cita) }, premios: [] };
  const todos = (await c.db().ref(m.RUTAS.premios(uid)).once('value')).val() || {};
  const ahora = Date.now();
  const lista = [];
  const vencidos = {};
  for (const id of Object.keys(todos)) {
    let p = todos[id];
    if (p && p.estado === 'canjeado') p = await liberarSiCancelada(uid, id, p);
    if (!p || p.estado !== 'disponible') continue;
    if (!(p.vence > ahora)) { vencidos[id + '/estado'] = 'vencido'; continue; }
    lista.push({ id: id, tipo: p.tipo, vence: p.vence });
  }
  if (Object.keys(vencidos).length) await c.db().ref(m.RUTAS.premios(uid)).update(vencidos);
  lista.sort(function(a, b) { return a.vence - b.vence; });
  const perfil = (await c.db().ref(m.RUTAS.perfil(uid) + '/nombre').once('value')).val();
  return { ok: true, cliente: { nombre: c.corto(perfil) || primerNombre(cita) }, premios: lista, premioCita: cita.premio || null };
}

/* Un premio usado en una cita que después se canceló (por el panel, por la
   web o por la cuenta) vuelve a estar disponible: el cliente no recibió el
   servicio. Si la cita alcanzó a pagarse (paidAt), el servicio se dio y el
   premio no vuelve. Se revisa al listar o canjear, así sirve para todos los
   caminos que cancelan una cita sin tocarlos. Devuelve el premio como queda. */
async function liberarSiCancelada(uid, id, p) {
  if (!p.citaCanje || !CLAVE.test(String(p.citaCanje))) return p;
  const clave = p.citaCanje;
  const cita = (await c.db().ref('bookings/' + clave).once('value')).val();
  if (!cita || cita.status !== 'cancelled' || cita.paidAt) return p;
  const r = await c.db().ref(m.RUTAS.premios(uid) + '/' + id).transaction(function(x) {
    if (!x) return x;
    if (x.estado !== 'canjeado' || x.citaCanje !== clave) return;   // ya cambió: no se toca
    x.estado = 'disponible';
    x.liberado = { cita: clave, ts: Date.now() };
    delete x.canjeadoEn; delete x.canjeadoPor; delete x.citaCanje;
    return x;
  }, undefined, false);
  await c.db().ref('bookings/' + clave + '/premio').transaction(function(x) { return x && x.id === id ? null : x; });
  return r.snapshot.val();
}

/* ── canjear ── */

async function canjear(datos, quien) {
  const clave = claveValida(datos.clave);
  const id = claveValida(datos.premio, 'el premio');
  const cita = await leerCita(clave);
  const uid = uidDe(cita);
  if (!uid) throw Falla(404, 'Esta cita no es de un cliente con cuenta');
  const ref = c.db().ref(m.RUTAS.premios(uid) + '/' + id);
  let p = (await ref.once('value')).val();
  if (!p) throw Falla(404, 'Ese premio no es de este cliente');
  if (p.estado === 'canjeado' && p.citaCanje !== clave) p = await liberarSiCancelada(uid, id, p);
  if (!p) throw Falla(404, 'Ese premio no es de este cliente');
  const premio = { id: id, tipo: p.tipo };

  // 1. La cita: pendiente y sin otro premio
  let motivo = null, puesto = false;
  const r1 = await c.db().ref('bookings/' + clave).transaction(function(b) {
    motivo = null; puesto = false;
    if (!b) return b;   // todavía sin leer o borrada: se resuelve en el siguiente intento
    if (b.premio) {
      if (b.premio.id === id) return b;   // repetido: sigue con el premio
      motivo = 'Esta cita ya tiene un premio: ' + nombrePremio(b.premio.tipo); return;
    }
    if (b.status !== 'pending') { motivo = 'El premio se canjea antes de completar la cita'; return; }
    if (b.uid !== uid) { motivo = 'La cita cambió de cliente'; return; }
    b.premio = premio; puesto = true;
    return b;
  }, undefined, false);
  if (motivo) throw Falla(409, motivo);
  if (!r1.committed || !r1.snapshot.exists()) throw Falla(404, 'No existe esa cita');

  // 2. El premio: disponible y sin vencer → canjeado, una sola vez
  const ahora = Date.now();
  motivo = null;
  const r2 = await ref.transaction(function(x) {
    motivo = null;
    if (!x) return x;
    if (x.estado === 'canjeado' && x.citaCanje === clave) return x;   // repetido
    if (x.estado === 'canjeado') { motivo = 'Ese premio ya se canjeó'; return; }
    if (x.estado === 'vencido' || !(x.vence > ahora)) { x.estado = 'vencido'; motivo = 'Ese premio ya venció'; return x; }
    if (x.estado !== 'disponible') { motivo = 'Ese premio no está disponible'; return; }
    return Object.assign(x, { estado: 'canjeado', canjeadoEn: ahora, canjeadoPor: quien.id, citaCanje: clave });
  }, undefined, false);
  const final = r2.snapshot.val();
  const ok = !motivo && final && final.estado === 'canjeado' && final.citaCanje === clave;
  if (!ok) {
    if (puesto) {
      await c.db().ref('bookings/' + clave + '/premio').transaction(function(x) { return x && x.id === id ? null : x; });
    }
    throw Falla(motivo ? 409 : 404, motivo || 'Ese premio no es de este cliente');
  }
  return { ok: true, premio: premio };
}

/* ── porcentajes ── */

async function porcentajes(datos, quien) {
  if (datos.config === undefined) return { ok: true, config: await tablaVigente() };
  if (!quien || !quien.admin) throw Falla(403, 'Solo el administrador cambia los porcentajes');
  const entra = datos.config || {};
  const limpia = { sorteos: {}, venceDias: entra.venceDias };
  for (const s of ['sello5', 'sello10']) {
    const t = entra.sorteos && entra.sorteos[s];
    if (!t || typeof t !== 'object') { limpia.sorteos[s] = t; continue; }
    limpia.sorteos[s] = Object.assign({}, t);
  }
  const error = m.errorPorcentajes(limpia);
  if (error) throw Falla(400, error);
  limpia.actualizado = Date.now();
  limpia.actualizadoPor = quien.id;
  await c.db().ref(m.RUTAS.fidelidad).set(limpia);
  return { ok: true, config: limpia };
}

/* ── personal (P08) ──
   Un barbero nuevo se agrega en «Personalizar web» con su correo y su cuenta
   de correo y clave se crea en Firebase, pero las reglas solo le abren la base
   cuando está en personal/{uid} (docs/datos.md › Lista del personal). Esta
   acción hace desde el panel lo mismo que herramientas/personal.mjs, para un
   barbero a la vez y con la confirmación del administrador:
     { }           lista los barberos de la configuración con su estado
     { dar: id }   escribe personal/{uid} de ese barbero
   Nunca da permisos de administrador (eso sigue en la consola): cualquier
   barbero puede editar la configuración y marcarse como administrador ahí. */
async function personal(datos) {
  const cfg = (await c.db().ref('siteConfig/config/barbers').once('value')).val() || [];
  const barberos = (Array.isArray(cfg) ? cfg : Object.values(cfg)).filter(function(b) { return b && b.id && b.email; });
  const lista = (await c.db().ref('personal').once('value')).val() || {};
  const auth = c.admin.auth(c.db().app);

  async function estadoDe(b) {
    const correo = String(b.email).trim().toLowerCase();
    const fila = { id: b.id, nombre: b.name || b.id, correo: correo, estado: 'sinCuenta', creada: null };
    let u;
    try { u = await auth.getUserByEmail(correo); } catch (e) { return { fila: fila }; }
    fila.creada = u.metadata && u.metadata.creationTime ? Date.parse(u.metadata.creationTime) : null;
    const proveedores = (u.providerData || []).map(function(p) { return p.providerId; });
    // Una cuenta de Google es de un cliente, aunque le hayan ligado una clave
    if (proveedores.indexOf('password') < 0 || proveedores.indexOf('google.com') >= 0) { fila.estado = 'noValida'; return { fila: fila }; }
    const actual = lista[u.uid];
    fila.estado = actual && actual.id === b.id ? 'activo' : 'sinAcceso';
    return { fila: fila, uid: u.uid, actual: actual };
  }

  if (datos.dar === undefined) {
    const filas = [];
    for (const b of barberos) filas.push((await estadoDe(b)).fila);
    return { ok: true, barberos: filas };
  }
  const b = barberos.find(function(x) { return x.id === datos.dar; });
  if (!b) throw Falla(404, 'Ese barbero no está en la configuración o no tiene correo');
  const r = await estadoDe(b);
  if (r.fila.estado === 'sinCuenta') throw Falla(409, 'Primero crea la cuenta de ' + r.fila.correo + ' en Firebase (correo y clave)');
  if (r.fila.estado === 'noValida') throw Falla(409, 'La cuenta de ' + r.fila.correo + ' no es de correo y clave');
  if (r.fila.estado !== 'activo') {
    // Conserva el administrador si ya lo era; si no, entra como barbero
    await c.db().ref('personal/' + r.uid).set({ id: b.id, correo: r.fila.correo, admin: !!(r.actual && r.actual.admin === true) });
    r.fila.estado = 'activo';
  }
  return { ok: true, barbero: r.fila };
}

/* Solo para pruebas: sellar sin el Map de esta instancia, como lo haría otra
   instancia de Vercel (pruebas/e2e/fidelidad-04). */
module.exports._sellarCita = sellarCita;
