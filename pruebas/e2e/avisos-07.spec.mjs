import { test, expect, abrirWeb, entrarConGoogle } from './base.mjs';
import { reiniciar, leer, escribir } from '../datos.mjs';
import { abrirMiCuenta, hoja } from '../datos-cuenta.mjs';
import { aviso, carla, cerrarSesion, citaDe, cita, dentroDe, dosCuentas, equipoConAvisos, equiposEn, nico, cambiarDeCuenta, recordatorios, avisosEnviados, subDe } from '../datos-avisos.mjs';

const CELULAR = 'https://push.invalid/celular';
const deCarla = `pushSubs/cuentas/${carla.uid}`;
const deNico = `pushSubs/cuentas/${nico.uid}`;
const activar = async (page) => {
  await page.locator('#avisosEquipo').getByRole('button', { name: /Activar avisos en este equipo/ }).click();
  await expect(page.locator('#avisosEquipo')).toContainText('Activados en este equipo');
};

test('avisos-07 · en un celular compartido no llegan ni se ven los avisos de la cuenta anterior', async ({ page, request }) => {
  await equipoConAvisos(page);
  await reiniciar({
    citas: {
      '-CitaCarla0001': citaDe(carla),
      '-CitaAnonima01': cita({ ...dentroDe(21), nombre: 'Ana Prueba', telefono: '3001112233' }),
    },
    cuentas: dosCuentas({ avisos: { '-AvisoCarla': aviso('Secreto de Carla') } }),
  });
  await escribir(`${deCarla}/pc`, subDe('pc-carla'));
  // En este celular quedaron avisos de una cita de Carla y de una cita sin cuenta
  await escribir('pushSubs/citas/-CitaCarla0001/x', subDe('celular'));
  await escribir('pushSubs/citas/-CitaAnonima01/x', subDe('celular'));

  await entrarConGoogle(page, 'carla');
  await abrirMiCuenta(page);
  await expect(hoja(page)).toContainText('Secreto de Carla');
  await activar(page);
  expect(await equiposEn(deCarla)).toEqual([CELULAR, 'https://push.invalid/pc-carla']);

  // Cierra sesión: el celular sale de la cuenta y de sus citas; lo demás queda
  await cerrarSesion(page);
  await expect.poll(() => equiposEn(deCarla)).toEqual(['https://push.invalid/pc-carla']);
  await expect.poll(() => leer('pushSubs/citas/-CitaCarla0001')).toBeNull();
  expect(await equiposEn('pushSubs/citas/-CitaAnonima01')).toEqual([CELULAR]);
  expect(await page.locator('body').textContent()).not.toContain('Secreto de Carla');

  // Entra Nico en el mismo celular: no ve nada de Carla ni queda activado solo
  await entrarConGoogle(page, 'nico');
  await abrirMiCuenta(page);
  await expect(page.locator('#avisosEquipo').getByRole('button', { name: /Activar avisos/ })).toBeVisible();
  await expect(page.locator('#avisosLista')).toContainText('Aquí verás');
  expect(await page.locator('body').textContent()).not.toContain('Secreto de Carla');
  await page.waitForTimeout(800);
  expect(await leer(deNico)).toBeNull();
  await activar(page);
  expect(await equiposEn(deNico)).toEqual([CELULAR]);

  await request.delete('/__pruebas/avisos');
  await recordatorios(request);
  expect((await avisosEnviados(request)).filter((a) => a.url === '/').map((a) => a.endpoint).sort()).toEqual([CELULAR, 'https://push.invalid/pc-carla'].sort());

  // Cambio de cuenta sin cerrar sesión: Carla vuelve y sus avisos se reactivan solos
  await page.locator('#cuentaCerrar').click();
  await cambiarDeCuenta(page, 'carla');
  await expect.poll(() => equiposEn(deCarla)).toEqual([CELULAR, 'https://push.invalid/pc-carla']);
  await expect.poll(() => leer(deNico)).toBeNull();
  await abrirMiCuenta(page);
  await expect(page.locator('#avisosEquipo')).toContainText('Activados en este equipo');

  // Sin conexión con el servidor al salir: el navegador anula la suscripción
  await page.route('**/api/suscribir', (r) => r.abort());
  await page.evaluate(() => localStorage.setItem('9sm_push_panel', '1'));
  await cerrarSesion(page);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('__avisos_sub'))).toBeNull();
  expect(await equiposEn(deCarla)).toContain(CELULAR);
  // El panel de este navegador deja de darse por activado
  expect(await page.evaluate(() => localStorage.getItem('9sm_push_panel'))).toBeNull();
  // Al volver la conexión se termina de quitar
  await page.unroute('**/api/suscribir');
  await abrirWeb(page);
  await expect.poll(() => equiposEn(deCarla)).toEqual(['https://push.invalid/pc-carla']);

  // Nico entra mientras tanto: Carla no deja nada aquí
  await entrarConGoogle(page, 'nico');
  await expect.poll(async () => (await equiposEn(deNico)).length).toBe(1);
  expect(await equiposEn(deCarla)).toEqual(['https://push.invalid/pc-carla']);
});
