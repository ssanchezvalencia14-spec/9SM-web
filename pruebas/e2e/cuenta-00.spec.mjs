import { test, expect, abrirWeb, entrarConGoogle } from './base.mjs';
import { reiniciar, leer, fecha, CLIENTES } from '../datos.mjs';

/* Base común: con sesión de Google la reserva queda ligada a la cuenta; sin
 * sesión todo sigue como hoy (reserva-01). */
test('cuenta-00 · una reserva con sesión de Google queda ligada a la cuenta', async ({ page }) => {
  await reiniciar();
  await entrarConGoogle(page, 'carla');
  const manana = Number(fecha(1).slice(8));

  await page.getByRole('button', { name: 'Reservar cita' }).filter({ visible: true }).first().click();
  await page.locator('#barbersGrid .choice').first().click();
  await page.locator('#bSvcGrid').getByRole('radio', { name: /NEXO Cut/ }).click();
  await page.locator('#toCalBtn').click();
  const dia = page.locator('#daysStrip button').filter({ has: page.locator('.day__num', { hasText: new RegExp(`^${manana}$`) }) });
  if (!(await dia.count())) await page.locator('#weekNext').click();
  await dia.click();
  await page.locator('#slotsContent .slot:not([disabled])').first().click();
  await page.locator('#toConfirmBtn').click();
  await page.locator('#b-nombre').fill(CLIENTES.carla.nombre);
  await page.locator('#b-telefono').fill('300 444 5566');
  const evento = page.evaluate(() => new Promise((ok) => document.addEventListener('nexo:reserva', (e) => ok(e.detail), { once: true })));
  await page.locator('#bSubmitBtn').click();
  await expect(page.locator('#bSuccess')).toBeVisible();

  const citas = Object.entries(await leer('bookings'));
  expect(citas).toHaveLength(1);
  expect(citas[0][1]).toMatchObject({ uid: CLIENTES.carla.uid, status: 'pending', nombre: CLIENTES.carla.nombre });
  expect((await evento).claves).toEqual([citas[0][0]]);
  // El cliente ve su cita con la consulta que permiten las reglas
  const mias = await page.evaluate((uid) => firebase.app('booking-public').database().ref('bookings').orderByChild('uid').equalTo(uid).once('value').then((s) => Object.keys(s.val() || {})), CLIENTES.carla.uid);
  expect(mias).toEqual([citas[0][0]]);

  // Al salir, la siguiente reserva ya no lleva cuenta
  await page.evaluate(() => window.Nexo.sesion.salir());
  expect(await page.evaluate(() => window.Nexo.sesion.usuario())).toBeNull();
  expect(await page.evaluate(() => window.Nexo.sesion.paraReservar())).toBeNull();
  await abrirWeb(page);
  expect(await page.evaluate(() => localStorage.getItem('9sm_sesion'))).toBeNull();
});

test('cuenta-00 · Nexo.sesion.entrar abre Google y deja la sesión', async ({ page }) => {
  await reiniciar();
  await abrirWeb(page);
  expect(await page.evaluate(() => window.Nexo.sesion.usuario())).toBeNull();
  const ventana = page.waitForEvent('popup');
  const entrar = page.evaluate(() => window.Nexo.sesion.entrar().then((u) => u && u.uid));
  const google = await ventana;     // la ventana de Google del emulador lista las cuentas demo
  await google.waitForLoadState('load');   // sin esto el clic a veces llega antes que el código de la ventana
  await google.getByText(CLIENTES.carla.correo).click();
  expect(await entrar).toBe(CLIENTES.carla.uid);
  expect(await page.evaluate(() => window.Nexo.sesion.token().then((t) => typeof t === 'string' && t.length > 20))).toBe(true);
  // Al volver a abrir la web la sesión sigue
  await abrirWeb(page);
  expect(await page.evaluate(() => window.Nexo.sesion.listo.then((u) => u && u.correo))).toBe(CLIENTES.carla.correo);
});

test('cuenta-00 · si la base no acepta la sesión, la reserva queda sin cuenta', async ({ page }) => {
  await reiniciar();
  await entrarConGoogle(page, 'carla');
  let rechazadas = 0;
  await page.route(/\/__db\/bookings\.json\?auth=/, (ruta) => { rechazadas++; return ruta.fulfill({ status: 401, contentType: 'application/json', body: '{"error":"Permission denied"}' }); });
  const res = await page.evaluate(() => {
    const d = new Date(); d.setDate(d.getDate() + 1);
    return bSaveBooking([d], '11:00', 'b1', 'NEXO Cut', 'Carla Cliente', '300 444 5566');
  });
  expect(rechazadas).toBe(1);
  const citas = await leer('bookings');
  expect(Object.keys(citas)).toEqual(res.keys);
  expect(citas[res.keys[0]].uid).toBeUndefined();
});
