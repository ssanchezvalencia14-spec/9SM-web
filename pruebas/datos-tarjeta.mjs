/* Datos y ayudas de las pruebas de la tarjeta y los premios en Mi cuenta
 * (tarea 4): flujos tarjeta-NN de docs/pruebas/flujos.md. */
import { expect } from '@playwright/test';
import { cita, cuentaDe, fecha, CLIENTES, FIDELIDAD_INICIAL } from './datos.mjs';
import { abrirMiCuenta } from './datos-cuenta.mjs';

export const DIA = 24 * 3600e3;
const { carla } = CLIENTES;

export function premio(tipo, datos = {}) {
  const ahora = Date.now();
  return { tipo, sello: 5, ciclo: 1, cita: '-SelloViejo005', creado: ahora - 5 * DIA, vence: ahora + 55 * DIA, estado: 'disponible', tabla: FIDELIDAD_INICIAL.sorteos.sello5, ...datos };
}
export function carlaCon(sellos, { ciclo = 1, premios = {} } = {}) {
  return { [carla.uid]: cuentaDe('carla', { tarjeta: { sellos, ciclo, total: sellos + (ciclo - 1) * 10, actualizado: Date.now() }, premios }) };
}
export function citaDeCarla(datos = {}) {
  return cita({ date: fecha(0), time: '15:15', nombre: carla.nombre, telefono: carla.whatsapp, uid: carla.uid, code: 'CARL', ...datos });
}

/* Un premio de cada clase, con nombres que no se repiten entre disponibles */
export function historiaDePremios() {
  const ahora = Date.now();
  const usado = (clave, datos) => premio(datos.tipo, { estado: 'canjeado', canjeadoEn: ahora - 2 * DIA, canjeadoPor: 'b1', citaCanje: clave, creado: ahora - datos.hace * DIA, vence: datos.vence ?? ahora + 20 * DIA });
  return {
    citas: {
      '-CitaPagada001': citaDeCarla({ date: fecha(-2), status: 'done' }),
      '-CitaDevuelta01': citaDeCarla({ date: fecha(-1), status: 'cancelled' }),
      '-CitaCobrada001': citaDeCarla({ date: fecha(-3), status: 'cancelled', paidAt: ahora - 3 * DIA }),
    },
    premios: {
      '-Disponible001': premio('mascarilla', { vence: ahora + 50 * DIA }),
      '-Devuelto00001': usado('-CitaDevuelta01', { tipo: 'corteGratis', hace: 6, vence: ahora + 10 * DIA }),
      '-Pasado0000001': premio('descuento5', { creado: ahora - 61 * DIA, vence: ahora - DIA }), // sigue marcado «disponible»
      '-Marcado000001': premio('descuento10', { estado: 'vencido', creado: ahora - 90 * DIA, vence: ahora - 30 * DIA }),
      '-Usado00000001': usado('-CitaPagada001', { tipo: 'descuento10', hace: 20 }),
      '-Cobrado000001': usado('-CitaCobrada001', { tipo: 'mascarilla', hace: 30 }),
    },
  };
}

export const tarjeta = (page) => page.locator('#cuentaTarjeta .fid-tarjeta');
export const llenos = (page) => page.locator('#cuentaTarjeta .fid-sello--lleno');

export async function abrirTarjeta(page) {
  await abrirMiCuenta(page);
  await expect(tarjeta(page)).toBeVisible();
}

/* Cambia de cuenta de Google en la misma página, sin recargar */
export async function entrarSinRecargar(page, clave) {
  const c = CLIENTES[clave];
  await page.evaluate(async (c) => {
    const auth = firebase.app('booking-public').auth();
    await auth.signInWithCredential(firebase.auth.GoogleAuthProvider.credential(JSON.stringify({ sub: c.google, email: c.correo, email_verified: true, name: c.nombre })));
  }, c);
}
