import { test, expect, abrirWeb, entrarConGoogle } from './base.mjs';
import { reiniciar, leer, CLIENTES } from '../datos.mjs';
import { abrirMiCuenta, alerta, citaEn, conCuentaDeCarla, hoja } from '../datos-cuenta.mjs';

const { carla } = CLIENTES;
const caida = (ruta) => ruta.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"No pudimos completar la operación. Inténtalo de nuevo."}' });
const partida = () => reiniciar({ cuentas: conCuentaDeCarla(), citas: { '-PruebaCarla001': citaEn(30, { code: 'UNO1' }) } });

test('cuenta-08 · si falla el servidor se dice y se puede reintentar', async ({ page }) => {
  await partida();
  await entrarConGoogle(page, 'carla');

  await page.route('**/api/cuenta', caida);
  await abrirMiCuenta(page);
  await expect(hoja(page).getByText('No pudimos cargar tu cuenta')).toBeVisible();
  await page.unroute('**/api/cuenta');
  await page.locator('#cuentaReintentar').click();
  await expect(page.locator('#cuentaSaludo')).toHaveText('Hola, Carla');

  // Guardar sin conexión: no se pierde lo escrito
  await hoja(page).getByRole('button', { name: 'Cambiar mis datos' }).click();
  await page.locator('#cuenta-whatsapp').fill('301 000 1122');
  await page.route('**/api/cuenta', (ruta) => ruta.abort());
  await page.locator('#cuentaGuardar').click();
  await expect(hoja(page).getByRole('alert')).toContainText('No se guardaron tus datos');
  await expect(page.locator('#cuenta-whatsapp')).toHaveValue('301 000 1122');
  await expect(page.locator('#cuentaGuardar')).toHaveText('Guardar');
  await page.unroute('**/api/cuenta');
  await page.locator('#cuentaPerfilCancelar').click();

  // Cancelar con el servidor caído
  await page.route('**/api/cancelar', caida);
  await page.locator('#cuentaProximas').getByRole('button', { name: /Cancelar/ }).click();
  await alerta(page).getByRole('button', { name: 'Cancelar cita' }).click();
  await expect(alerta(page)).toContainText('No se pudo cancelar la cita');
  expect(await leer('bookings/-PruebaCarla001/status')).toBe('pending');
  await page.unroute('**/api/cancelar');
  await alerta(page).getByRole('button', { name: 'Cancelar cita' }).click();
  await expect(hoja(page).getByText('Cita cancelada.')).toBeVisible();

  // Borrar con el servidor caído: la cuenta sigue
  await page.route('**/api/cuenta', (ruta) => (ruta.request().method() === 'DELETE' ? caida(ruta) : ruta.continue()));
  await page.locator('#cuentaBorrar').click();
  await alerta(page).getByRole('button', { name: 'Borrar cuenta' }).click();
  await expect(alerta(page)).toContainText('No se pudo borrar la cuenta');
  await page.keyboard.press('Escape');
  await expect(alerta(page)).toBeHidden();
  await expect(hoja(page)).toBeVisible();
  expect(await leer(`cuentas/${carla.uid}/perfil/whatsapp`)).toBe(carla.whatsapp);
});

test('cuenta-08 · una sesión que el servidor ya no acepta se cierra', async ({ page }) => {
  await partida();
  await entrarConGoogle(page, 'carla');
  await page.route('**/api/cuenta', (ruta) => ruta.fulfill({ status: 401, contentType: 'application/json', body: '{"error":"Inicia sesión"}' }));
  await abrirMiCuenta(page);
  await expect(hoja(page).getByText('Tu sesión venció.')).toBeVisible();
  await expect(page.locator('#cuentaEntrar')).toBeVisible();
  expect(await page.evaluate(() => window.Nexo.sesion.usuario())).toBeNull();
});

test('cuenta-08 · si Google falla se explica; si el cliente cierra la ventana, no', async ({ page }) => {
  await reiniciar();
  await abrirWeb(page);
  await abrirMiCuenta(page);
  const fallar = async (code) => {
    await page.evaluate((code) => { window.Nexo.sesion.entrar = () => Promise.reject({ code }); }, code);
    await page.locator('#cuentaEntrar').click();
    await expect(page.locator('#cuentaEntrar')).toHaveText('Entrar con Google');
  };
  await fallar('auth/popup-closed-by-user');
  await expect(hoja(page).getByRole('alert')).toHaveCount(0);
  await fallar('auth/network-request-failed');
  await expect(hoja(page).getByRole('alert')).toContainText('No pudimos entrar con Google');
  await fallar('auth/operation-not-allowed');
  await expect(hoja(page).getByRole('alert')).toContainText('todavía no está activada');
});

test('cuenta-08 · al volver de la entrada con redirección se abre Mi cuenta', async ({ page }) => {
  await partida();
  await entrarConGoogle(page, 'carla');
  await page.evaluate(() => sessionStorage.setItem('9sm_cuenta_abrir', '1'));
  await abrirWeb(page);
  await expect(page.locator('#cuentaSaludo')).toHaveText('Hola, Carla');
});
