import { test, expect, abrirWeb } from './base.mjs';
import { reiniciar, leer, CLIENTES } from '../datos.mjs';
import { abrirMiCuenta, elegirEnGoogle, hoja } from '../datos-cuenta.mjs';

const { nico } = CLIENTES;

test('cuenta-01 · la primera vez entra con Google y se le pide el WhatsApp', async ({ page }) => {
  await reiniciar();
  await abrirWeb(page);
  await abrirMiCuenta(page);
  await elegirEnGoogle(page, () => page.locator('#cuentaEntrar').click(), nico);

  await expect(hoja(page).getByText('Falta tu WhatsApp')).toBeVisible();
  await expect(page.locator('#cuenta-nombre')).toHaveValue(nico.nombre);
  // Errores: vacío, sin nombre y número corto no se guardan ni salen del celular
  const envios = [];
  page.on('request', (r) => { if (r.url().endsWith('/api/cuenta') && r.method() === 'PUT') envios.push(r.url()); });
  await page.locator('#cuentaGuardar').click();
  await expect(page.locator('#cuenta-whatsapp-error')).toBeVisible();
  await page.locator('#cuenta-nombre').fill('   ');
  await page.locator('#cuenta-whatsapp').fill('300 777 8899');
  await page.locator('#cuentaGuardar').click();
  await expect(page.locator('#cuenta-nombre-error')).toBeVisible();
  await expect(page.locator('#cuenta-whatsapp-error')).toBeHidden();
  await page.locator('#cuenta-nombre').fill('Nico Nuevo');
  await page.locator('#cuenta-whatsapp').fill('12345');
  await page.locator('#cuentaGuardar').click();
  await expect(page.locator('#cuenta-nombre-error')).toBeHidden();
  await expect(page.locator('#cuenta-whatsapp-error')).toContainText('10 dígitos');
  expect(envios).toEqual([]);
  expect(await leer(`cuentas/${nico.uid}`)).toBeNull();

  await page.locator('#cuenta-nombre').fill('Nico Nuevo');
  await page.locator('#cuenta-whatsapp').fill('300 777 8899');
  await page.locator('#cuentaGuardar').click();
  await expect(page.locator('#cuentaSaludo')).toHaveText('Hola, Nico');
  await expect(hoja(page).getByText('No tienes citas próximas.')).toBeVisible();
  expect(await leer(`cuentas/${nico.uid}/perfil`)).toMatchObject({ nombre: 'Nico Nuevo', correo: nico.correo, whatsapp: '3007778899' });

  // No se vuelve a pedir; y los datos se pueden cambiar
  await abrirWeb(page);
  await abrirMiCuenta(page);
  await expect(page.locator('#cuentaSaludo')).toHaveText('Hola, Nico');
  await expect(page.locator('#cuentaPerfil')).toBeHidden();
  const creado = await leer(`cuentas/${nico.uid}/perfil/creado`);
  await hoja(page).getByRole('button', { name: 'Cambiar mis datos' }).click();
  await expect(page.locator('#cuenta-whatsapp')).toHaveValue('300 777 8899');
  await page.locator('#cuenta-whatsapp').fill('301 000 1122');
  await page.locator('#cuentaGuardar').click();
  await expect(hoja(page).getByText('+57 301 000 1122')).toBeVisible();
  expect(await leer(`cuentas/${nico.uid}/perfil`)).toMatchObject({ whatsapp: '3010001122', creado });
});
