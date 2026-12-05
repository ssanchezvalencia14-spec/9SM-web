import { test, expect, abrirWeb, entrarConGoogle } from './base.mjs';
import { reiniciar, leer } from '../datos.mjs';
import { abrirMiCuenta, irAConfirmar } from '../datos-cuenta.mjs';
import { carla, dosCuentas, equipoConAvisos, equiposEn, reservarConCuenta } from '../datos-avisos.mjs';

const equipo = (page) => page.locator('#avisosEquipo');
const montaje = (page) => page.locator('#montajeAvisosReserva');
const boton = (zona) => zona.getByRole('button', { name: /Activar avisos en este equipo/ });

for (const caso of [
  { nombre: 'permiso bloqueado', opciones: { permiso: 'denied' }, texto: 'Las notificaciones están bloqueadas' },
  { nombre: 'navegador sin avisos', opciones: { sinSoporte: true }, texto: 'Este navegador no admite notificaciones' },
]) {
  test(`avisos-09 · mensaje claro: ${caso.nombre}`, async ({ page }) => {
    await equipoConAvisos(page, caso.opciones);
    await reiniciar({ cuentas: dosCuentas() });
    await entrarConGoogle(page, 'carla');
    await reservarConCuenta(page);
    await expect(montaje(page)).toContainText(caso.texto);
    await expect(boton(montaje(page))).toHaveCount(0);
    await page.locator('#bListoBtn').click();
    await abrirMiCuenta(page);
    await expect(equipo(page)).toContainText(caso.texto);
    await expect(boton(equipo(page))).toHaveCount(0);
    expect(await leer('pushSubs/cuentas')).toBeNull();
  });
}

test('avisos-09 · mensaje claro: negar el permiso, iPhone sin instalar y servidor caído', async ({ page, browser }) => {
  await equipoConAvisos(page, { respuesta: 'denied' });
  await reiniciar({ cuentas: dosCuentas() });
  await entrarConGoogle(page, 'carla');
  await abrirMiCuenta(page);
  await boton(equipo(page)).click();
  await expect(equipo(page)).toContainText('Las notificaciones están bloqueadas');
  expect(await leer('pushSubs/cuentas')).toBeNull();

  // El permiso se arregla pero el servidor falla: se explica y se puede reintentar
  await page.evaluate(() => localStorage.setItem('__avisos_permiso', 'granted'));
  await page.reload();
  await expect(page.locator('#carga')).toHaveCount(0);
  await page.route('**/api/suscribir', (r) => r.fulfill({ status: 500, json: { error: 'No se pudo guardar' } }));
  await abrirMiCuenta(page);
  await boton(equipo(page)).click();
  await expect(equipo(page).getByRole('alert')).toContainText('No se pudieron activar. Inténtalo de nuevo.');
  await page.unroute('**/api/suscribir');
  await boton(equipo(page)).click();
  await expect(equipo(page)).toContainText('Activados en este equipo');
  expect(await equiposEn(`pushSubs/cuentas/${carla.uid}`)).toHaveLength(1);
  // Desactivar sin conexión: se avisa y siguen activos
  await page.route('**/api/suscribir', (r) => r.abort());
  await equipo(page).getByRole('button', { name: 'Desactivar en este equipo' }).click();
  await expect(equipo(page).getByRole('alert')).toContainText('No se pudieron desactivar');
  await expect(equipo(page)).toContainText('Activados en este equipo');

  // iPhone sin la web en la pantalla de inicio
  const ctx = await browser.newContext({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1', viewport: { width: 390, height: 800 }, locale: 'es-CO', timezoneId: 'America/Bogota', serviceWorkers: 'block' });
  const iphone = await ctx.newPage();
  await equipoConAvisos(iphone, { sinSoporte: true });
  await entrarConGoogle(iphone, 'carla');
  await abrirMiCuenta(iphone);
  await expect(equipo(iphone)).toContainText('En iPhone primero añade la web a la pantalla de inicio');
  await ctx.close();
});

test('avisos-09 · sin cuenta se reserva y se activan los avisos de la cita como siempre', async ({ page }) => {
  await equipoConAvisos(page);
  await reiniciar();
  await abrirWeb(page);
  await irAConfirmar(page);
  await page.locator('#b-nombre').fill('Ana Prueba');
  await page.locator('#b-telefono').fill('300 111 2233');
  await page.locator('#bSubmitBtn').click();
  await expect(page.locator('#bAvisarBtn')).toBeVisible();
  await expect(montaje(page)).toBeHidden();
  await page.locator('#bAvisarBtn').click();
  await expect(page.locator('#bAvisarTxt')).toHaveText('Listo: te avisaremos en este celular');
  const clave = Object.keys(await leer('bookings'))[0];
  expect(await equiposEn(`pushSubs/citas/${clave}`)).toEqual(['https://push.invalid/celular']);
  expect(await leer('pushSubs/cuentas')).toBeNull();
  expect(await leer('cuentas')).toBeNull();
});
