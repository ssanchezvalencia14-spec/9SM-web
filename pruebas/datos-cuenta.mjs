/* Datos y ayudas de las pruebas de Mi cuenta (tarea 2). */
import { expect } from '@playwright/test';
import { cita, cuentaDe, dentroDe, fecha, CLIENTES } from './datos.mjs';
import { ACCESO, PROYECTO } from './entorno.mjs';

const { carla, nico } = CLIENTES;
const de = (c) => ({ nombre: c.nombre, telefono: c.whatsapp || '300 777 0000', uid: c.uid });

/* Citas de Carla (una próxima, dos en el historial), una de Nico y una sin cuenta */
export function citasMezcladas() {
  return {
    '-PruebaCarla001': cita({ date: fecha(2), time: '11:30', code: 'CPRX', ...de(carla) }),
    '-PruebaCarla000': cita({ date: fecha(-10), time: '10:45', code: 'CHEC', status: 'done', ...de(carla) }),
    '-PruebaCarla00C': cita({ date: fecha(-20), time: '12:00', code: 'CCAN', status: 'cancelled', ...de(carla) }),
    '-PruebaNico0001': cita({ date: fecha(1), time: '16:00', code: 'NICO', ...de(nico) }),
    '-PruebaAnonima1': cita({ date: fecha(1), time: '15:15', code: 'ANON', nombre: 'Ana Prueba', telefono: '300 111 2233' }),
  };
}
export const conCuentaDeCarla = (extra) => ({ [carla.uid]: cuentaDe('carla', extra) });
export const citaEn = (horas, extra = {}) => cita({ ...dentroDe(horas), ...de(carla), ...extra });

export const hoja = (page) => page.locator('#cuentaHoja');
export const alerta = (page) => page.locator('#cuentaAlerta');

/* Abre «Mi cuenta» por donde lo haría el cliente: la barra de arriba */
export async function abrirMiCuenta(page) {
  await page.locator('#montajeCuentaBoton button').click();
  await expect(hoja(page)).toBeVisible();
}

/* Recorre la reserva hasta el paso «Confirmar» (NEXO Cut, mañana) */
export async function irAConfirmar(page) {
  await page.evaluate(() => openBooking());
  await page.locator('#barbersGrid .choice').first().click();
  await page.locator('#bSvcGrid').getByRole('radio', { name: /NEXO Cut/ }).click();
  await page.locator('#toCalBtn').click();
  const manana = Number(fecha(1).slice(8));
  const dia = page.locator('#daysStrip button').filter({ has: page.locator('.day__num', { hasText: new RegExp(`^${manana}$`) }) });
  if (!(await dia.count())) await page.locator('#weekNext').click();
  await dia.click();
  await page.locator('#slotsContent .slot:not([disabled])').first().click();
  await page.locator('#toConfirmBtn').click();
  await expect(page.locator('#bview-3')).toBeVisible();
}

/* La ventana de Google del emulador lista las cuentas demo */
export async function elegirEnGoogle(page, clic, c) {
  const ventana = page.waitForEvent('popup');
  await clic();
  const google = await ventana;
  await google.waitForLoadState('load');
  await google.getByText(c.correo).click();
}

/* ¿El acceso sigue existiendo en Firebase Auth? */
export async function existeAcceso(uid) {
  const r = await fetch(`${ACCESO}/identitytoolkit.googleapis.com/v1/projects/${PROYECTO}/accounts:lookup`, {
    method: 'POST', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ localId: [uid] }),
  });
  return !!((await r.json()).users || []).length;
}
