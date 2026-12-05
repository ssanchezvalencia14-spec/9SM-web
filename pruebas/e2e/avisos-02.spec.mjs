import { test, expect, entrarConGoogle } from './base.mjs';
import { reiniciar, leer, escribir } from '../datos.mjs';
import { avisosEnviados, carla, dentroDe, dosCuentas, equipoConAvisos, equiposEn, fecha, recordatorios, reservarConCuenta } from '../datos-avisos.mjs';

const citas = async () => (await leer('bookings')) || {};

test('avisos-02 · se activan una vez y sirven para las citas siguientes', async ({ page, request }) => {
  await equipoConAvisos(page);
  await reiniciar({ cuentas: dosCuentas() });
  await entrarConGoogle(page, 'carla');

  // Primera cita: se ofrece activar, en lugar del botón por cita
  await reservarConCuenta(page);
  const montaje = page.locator('#montajeAvisosReserva');
  const activar = montaje.getByRole('button', { name: /Activar avisos en este equipo/ });
  await expect(activar).toContainText('sirven para esta y tus próximas citas');
  await expect(page.locator('#bAvisarBtn')).toBeHidden();
  await activar.click();
  await expect(montaje).toContainText('Avisos activados: te recordaremos esta cita');
  expect(await equiposEn(`pushSubs/cuentas/${carla.uid}`)).toEqual(['https://push.invalid/celular']);
  expect(await leer(`cuentas/${carla.uid}/estado/avisosActivos`)).toBeGreaterThan(0);
  await expect.poll(() => leer(`cuentas/${carla.uid}/estado/ultimaReserva`)).toBe(fecha(0));
  const activadosEn = await leer(`cuentas/${carla.uid}/estado/avisosActivos`);

  // Segunda cita, tras recargar: ya quedan activados, sin tocar nada ni preguntar
  await page.reload();
  await expect(page.locator('#carga')).toHaveCount(0);
  const antes = Object.keys(await citas());
  await reservarConCuenta(page);
  await expect(montaje).toContainText('Avisos activados: te recordaremos esta cita');
  await expect(montaje.getByRole('button')).toHaveCount(0);
  await expect(page.locator('#bAvisarBtn')).toBeHidden();
  const nueva = Object.keys(await citas()).find((k) => !antes.includes(k));
  expect(await leer(`bookings/${nueva}/uid`)).toBe(carla.uid);
  expect(await leer(`pushSubs/citas/${nueva}`)).toBeNull();
  expect(await leer(`cuentas/${carla.uid}/estado/avisosActivos`)).toBe(activadosEn);

  // Y el recordatorio de esa cita nueva llega al celular y queda en la cuenta
  const cuando = dentroDe(20);
  for (const k of Object.keys(await citas())) await escribir(`bookings/${k}/date`, k === nueva ? cuando.date : fecha(9));
  await escribir(`bookings/${nueva}/time`, cuando.time);
  await request.delete('/__pruebas/avisos');
  expect(await recordatorios(request)).toEqual({ ok: true, enviados: 1 });
  expect((await avisosEnviados(request)).map((a) => a.endpoint)).toEqual(['https://push.invalid/celular']);
  await page.locator('#bListoBtn').click();
  await page.locator('#montajeCuentaBoton button').click();
  await expect(page.locator('#avisosEquipo')).toContainText('Activados en este equipo');
  await expect(page.locator('#avisosLista')).toContainText('Recordatorio de tu cita');
});
