/* Reglas de la base (database.rules.json) contra el emulador, por rol.
 * Cada prueba lee o escribe por REST como lo haría la web, con el token de
 * sesión que da el emulador de accesos. Solo comprueba si la base deja o no. */
import { test, expect } from '@playwright/test';
import { NS, BASE } from '../entorno.mjs';
import { reiniciar, cita, fecha, cuentaDe, CLIENTES, BARBEROS, tokenBarbero, tokenCliente, tokenIntruso, tokenClienteConClave } from '../datos.mjs';

const carla = CLIENTES.carla, nico = CLIENTES.nico;

/* Hace la llamada y devuelve el código HTTP (200 deja, 401 no deja) y el cuerpo */
async function llamar(token, metodo, ruta, valor, consulta = '') {
  const url = `${BASE}/${ruta}.json?ns=${NS}${token ? '&auth=' + token : ''}${consulta}`;
  const r = await fetch(url, { method: metodo, headers: { 'Content-Type': 'application/json' }, body: valor === undefined ? undefined : JSON.stringify(valor) });
  return { codigo: r.status, cuerpo: await r.json().catch(() => null) };
}
function como(token) {
  return {
    leer: (ruta, consulta) => llamar(token, 'GET', ruta, undefined, consulta).then((r) => r.codigo),
    leerTodo: (ruta, consulta) => llamar(token, 'GET', ruta, undefined, consulta),
    poner: (ruta, valor) => llamar(token, 'PUT', ruta, valor).then((r) => r.codigo),
    crear: (ruta, valor) => llamar(token, 'POST', ruta, valor).then((r) => r.codigo),
    borrar: (ruta) => llamar(token, 'DELETE', ruta).then((r) => r.codigo),
  };
}
const SI = 200, NO = 401;
const porUid = (uid) => `&orderBy=${encodeURIComponent('"uid"')}&equalTo=${encodeURIComponent(JSON.stringify(uid))}`;
const nueva = (extra = {}) => ({ date: fecha(3), time: '11:00', barber: 'b1', service: 'NEXO Cut', mins: 50, nombre: 'Nueva Prueba', telefono: '300 222 3344', status: 'pending', code: 'NUE1', ts: Date.now(), ...extra });
const perfil = (extra = {}) => ({ nombre: carla.nombre, correo: carla.correo, whatsapp: '3004445566', creado: Date.now() - 1000, ...extra });

let anonimo, cliente, clienteNuevo, barbero, admin;

test.beforeEach(async () => {
  await reiniciar({
    citas: {
      '-PruebaAnonima1': cita({ date: fecha(1), time: '15:15', nombre: 'Ana Prueba', telefono: '300 111 2233' }),
      '-PruebaCarla001': cita({ date: fecha(2), time: '11:30', nombre: carla.nombre, telefono: carla.whatsapp, uid: carla.uid }),
      '-PruebaNico0001': cita({ date: fecha(2), time: '12:30', nombre: nico.nombre, telefono: '3007778899', uid: nico.uid }),
    },
    cuentas: {
      [carla.uid]: cuentaDe('carla', {
        premios: { '-PremioCarla01': { tipo: 'descuento10', sello: 5, ciclo: 1, creado: Date.now(), vence: Date.now() + 1e9, estado: 'disponible' } },
        avisos: { '-AvisoCarla001': { tipo: 'premio', titulo: 'Ganaste un premio', texto: 'Prueba', ts: Date.now(), leido: false } },
      }),
    },
  });
  anonimo = como(null);
  cliente = como(await tokenCliente('carla'));
  clienteNuevo = como(await tokenCliente('nico'));
  barbero = como(await tokenBarbero(BARBEROS[1].email));
  admin = como(await tokenBarbero(BARBEROS[0].email));
});

test('reglas · sin sesión: reserva como hoy y no ve nada privado', async () => {
  expect(await anonimo.crear('bookings', nueva())).toBe(SI);
  expect(await anonimo.leer('bookings')).toBe(NO);
  expect(await anonimo.leer('bookings/-PruebaAnonima1')).toBe(NO);
  expect(await anonimo.poner('bookings/-PruebaAnonima1/status', 'cancelled')).toBe(NO);
  expect(await anonimo.crear('bookings', nueva({ status: 'done' }))).toBe(NO);
  expect(await anonimo.crear('bookings', nueva({ uid: carla.uid }))).toBe(NO);
  expect(await anonimo.crear('bookings', nueva({ premio: { id: 'x', tipo: 'corteGratis' } }))).toBe(NO);
  // Campos que solo ponen el servidor o el panel: avisos ya enviados, pagos
  expect(await anonimo.crear('bookings', nueva({ avisoNueva: Date.now() }))).toBe(NO);
  expect(await anonimo.crear('bookings', nueva({ rec24: Date.now() }))).toBe(NO);
  expect(await anonimo.crear('bookings', nueva({ paidAmount: 1, paymentMethod: 'efectivo' }))).toBe(NO);
  // Una serie, como la manda la web
  expect(await anonimo.crear('bookings', nueva({ seriesId: 'NUE1-x', seriesEvery: 'week', seriesIndex: 1, seriesTotal: 4, barberName: 'Sebastian' }))).toBe(SI);
  expect(await anonimo.leer('siteConfig')).toBe(SI);
  expect(await anonimo.poner('siteConfig/config/barbers', [])).toBe(NO);
  expect(await anonimo.poner('reviews/r1', { texto: 'x' })).toBe(NO);
  expect(await anonimo.leer('inventory')).toBe(NO);
  expect(await anonimo.leer(`cuentas/${carla.uid}`)).toBe(NO);
  expect(await anonimo.leer('fidelidad/config')).toBe(NO);
  expect(await anonimo.leer('pushSubs')).toBe(NO);
});

test('reglas · sin sesión: clients solo admite la ficha de un teléfono (P03)', async () => {
  // Lo que hace la web al reservar
  expect(await anonimo.poner('clients/3002223344', { nombre: 'Nueva Prueba', telefono: '300 222 3344', ultimaCita: fecha(3) })).toBe(SI);
  expect(await anonimo.leer('clients')).toBe(NO);
  expect(await anonimo.poner('clients', { x: { nombre: 'a', telefono: '1' } })).toBe(NO);
  expect(await anonimo.borrar('clients/3002223344')).toBe(NO);
  expect(await anonimo.poner('clients/no-es-numero', { nombre: 'a', telefono: '1' })).toBe(NO);
  expect(await anonimo.poner('clients/3002223344', { nombre: 'a', telefono: '1', otro: 'x' })).toBe(NO);
  expect(await anonimo.poner('clients/3002223344', { nombre: 'x'.repeat(81), telefono: '1' })).toBe(NO);
  expect(await anonimo.poner('clients/3002223344', { telefono: '1' })).toBe(NO);
});

test('reglas · cliente con Google: no tiene los permisos de un barbero', async () => {
  expect(await cliente.leer('bookings')).toBe(NO);
  expect(await cliente.leer('bookings/-PruebaAnonima1')).toBe(NO);
  expect(await cliente.poner('bookings/-PruebaAnonima1/status', 'cancelled')).toBe(NO);
  expect(await cliente.poner('bookings/-PruebaCarla001/status', 'done')).toBe(NO);
  expect(await cliente.leer('clients')).toBe(NO);
  expect(await cliente.leer('inventory')).toBe(NO);
  expect(await cliente.crear('inventory', { nombre: 'x' })).toBe(NO);
  expect(await cliente.poner('siteConfig/config/barbers', [])).toBe(NO);
  expect(await cliente.poner('reviews/r1', { texto: 'x' })).toBe(NO);
  expect(await cliente.leer('pushSubs')).toBe(NO);
  expect(await cliente.poner(`pushSubs/cuentas/${carla.uid}/s1`, { endpoint: 'https://x' })).toBe(NO);
});

test('reglas · cliente con Google: ve y reserva solo lo suyo', async () => {
  const mias = await cliente.leerTodo('bookings', porUid(carla.uid));
  expect(mias.codigo).toBe(SI);
  expect(Object.keys(mias.cuerpo)).toEqual(['-PruebaCarla001']);
  expect(await cliente.leer('bookings', porUid(nico.uid))).toBe(NO);
  expect(await cliente.crear('bookings', nueva({ uid: carla.uid }))).toBe(SI);
  expect(await cliente.crear('bookings', nueva({ uid: nico.uid }))).toBe(NO);
  expect(await cliente.crear('bookings', nueva())).toBe(SI);   // también puede reservar sin ligarla
  expect(await cliente.crear('bookings', nueva({ uid: carla.uid, sello: { numero: 1 } }))).toBe(NO);
  expect(await cliente.crear('bookings', nueva({ uid: carla.uid, avisoNueva: Date.now() }))).toBe(NO);
});

test('reglas · cliente con Google: su cuenta, sin tocar sellos ni premios', async () => {
  expect(await cliente.leer(`cuentas/${carla.uid}`)).toBe(SI);
  expect(await cliente.leer(`cuentas/${nico.uid}`)).toBe(NO);
  expect(await cliente.leer('cuentas')).toBe(NO);
  // Perfil: el suyo, con WhatsApp de 10 a 15 dígitos
  expect(await cliente.poner(`cuentas/${carla.uid}/perfil`, perfil({ actualizado: Date.now() - 1000 }))).toBe(SI);
  expect(await cliente.poner(`cuentas/${carla.uid}/perfil`, perfil({ whatsapp: '300 444 5566' }))).toBe(NO);
  expect(await cliente.poner(`cuentas/${carla.uid}/perfil`, perfil({ whatsapp: '12345' }))).toBe(NO);
  expect(await cliente.poner(`cuentas/${carla.uid}/perfil`, perfil({ admin: true }))).toBe(NO);
  expect(await cliente.poner(`cuentas/${carla.uid}/perfil`, perfil({ creado: Date.now() + 864e5 }))).toBe(NO);
  expect(await clienteNuevo.poner(`cuentas/${nico.uid}/perfil`, { nombre: nico.nombre, correo: nico.correo, whatsapp: '3007778899', creado: Date.now() - 1000 })).toBe(SI);
  expect(await clienteNuevo.poner(`cuentas/${carla.uid}/perfil`, perfil())).toBe(NO);
  // Sellos, tarjeta y premios: solo el servidor
  expect(await cliente.poner(`cuentas/${carla.uid}/tarjeta/sellos`, 9)).toBe(NO);
  expect(await cliente.poner(`cuentas/${carla.uid}/sellos/-PruebaCarla001`, { numero: 1, ciclo: 1, ts: Date.now() })).toBe(NO);
  expect(await cliente.poner(`cuentas/${carla.uid}/premios/-PremioCarla01/estado`, 'disponible')).toBe(NO);
  expect(await cliente.crear(`cuentas/${carla.uid}/premios`, { tipo: 'corteGratis', estado: 'disponible' })).toBe(NO);
  expect(await cliente.borrar(`cuentas/${carla.uid}/premios/-PremioCarla01`)).toBe(NO);
  expect(await cliente.poner(`cuentas/${carla.uid}`, null)).toBe(NO);
  expect(await cliente.poner(`cuentas/${carla.uid}/estado/avisosActivos`, Date.now())).toBe(NO);
  // Avisos: solo marcar como leído uno que ya existe
  expect(await cliente.poner(`cuentas/${carla.uid}/avisos/-AvisoCarla001/leido`, true)).toBe(SI);
  expect(await cliente.poner(`cuentas/${carla.uid}/avisos/-AvisoCarla001/leido`, 'si')).toBe(NO);
  expect(await cliente.poner(`cuentas/${carla.uid}/avisos/-AvisoCarla001/texto`, 'x')).toBe(NO);
  expect(await cliente.poner(`cuentas/${carla.uid}/avisos/-AvisoNuevo001/leido`, true)).toBe(NO);
  // Porcentajes: los ve, no los cambia
  expect(await cliente.leer('fidelidad/config')).toBe(SI);
  expect(await cliente.poner('fidelidad/config/venceDias', 600)).toBe(NO);
});

test('reglas · barbero y administrador: lo de hoy sigue igual', async () => {
  for (const b of [barbero, admin]) {
    expect(await b.leer('bookings')).toBe(SI);
    expect(await b.poner('bookings/-PruebaAnonima1/status', 'done')).toBe(SI);
    expect(await b.crear('bookings', nueva({ status: 'blocked' }))).toBe(SI);
    expect(await b.leer('clients')).toBe(SI);
    expect(await b.leer('inventory')).toBe(SI);
    expect(await b.crear('inventory', { nombre: 'Cera', cantidad: 3 })).toBe(SI);
    expect(await b.poner('siteConfig/config/barbers', BARBEROS)).toBe(SI);
    expect(await b.poner('reviews/r1', { texto: 'x' })).toBe(SI);
  }
});

test('reglas · barbero y administrador: ven cuentas, pero sellos y premios solo el servidor', async () => {
  for (const b of [barbero, admin]) {
    expect(await b.leer(`cuentas/${carla.uid}`)).toBe(SI);
    expect(await b.poner(`cuentas/${carla.uid}/perfil`, perfil())).toBe(NO);
    expect(await b.poner(`cuentas/${carla.uid}/tarjeta/sellos`, 9)).toBe(NO);
    expect(await b.poner(`cuentas/${carla.uid}/premios/-PremioCarla01/estado`, 'canjeado')).toBe(NO);
    expect(await b.poner('fidelidad/config/venceDias', 600)).toBe(NO);
    expect(await b.leer('pushSubs')).toBe(NO);
  }
});

test('reglas · una cuenta de correo y clave que no es del personal no es barbero', async () => {
  const atacantes = { intruso: como(await tokenIntruso()), 'cliente con clave ligada': como(await tokenClienteConClave('carla')) };
  for (const [quien, a] of Object.entries(atacantes)) {
    expect(await a.leer('bookings'), quien).toBe(NO);
    expect(await a.poner('bookings/-PruebaAnonima1/status', 'cancelled'), quien).toBe(NO);
    expect(await a.leer('clients'), quien).toBe(NO);
    expect(await a.leer('inventory'), quien).toBe(NO);
    expect(await a.poner('siteConfig/config/barbers', []), quien).toBe(NO);
    expect(await a.poner('reviews/r1', { texto: 'x' }), quien).toBe(NO);
    expect(await a.leer(`cuentas/${nico.uid}`), quien).toBe(NO);
    expect(await a.leer('personal'), quien).toBe(NO);
    expect(await a.poner('personal/yo', { id: 'b1', admin: true }), quien).toBe(NO);
  }
  // Nadie escribe la lista del personal desde una sesión, ni el administrador
  expect(await admin.poner('personal/otro', { id: 'b9', admin: true })).toBe(NO);
});
