import { test, expect, entrarConGoogle } from './base.mjs';
import { reiniciar, leer, escribir, tokenCliente, CLIENTES } from '../datos.mjs';
import { abrirMiCuenta, alerta, citasMezcladas, conCuentaDeCarla, existeAcceso, hoja } from '../datos-cuenta.mjs';

const { carla, nico } = CLIENTES;

test('cuenta-06 · quien entró por error borra la cuenta sin dar el WhatsApp', async ({ page }) => {
  await reiniciar();
  await entrarConGoogle(page, 'nico');
  await abrirMiCuenta(page);
  await expect(hoja(page).getByText('Falta tu WhatsApp')).toBeVisible();
  await page.locator('#cuentaPerfilBorrar').click();
  await alerta(page).getByRole('button', { name: 'Borrar cuenta' }).click();
  await expect(hoja(page).getByText('Tu cuenta se borró.')).toBeVisible();
  expect(await existeAcceso(nico.uid)).toBe(false);
});

test('cuenta-06 · borrar la cuenta deja las citas en la barbería sin enlace', async ({ page, request }) => {
  const citas = citasMezcladas();
  await reiniciar({ citas, cuentas: conCuentaDeCarla() });
  await escribir(`pushSubs/cuentas/${carla.uid}/s1`, { endpoint: 'https://push.invalid/c', keys: { p256dh: 'x', auth: 'y' } });
  await entrarConGoogle(page, 'carla');
  const tokenViejo = { headers: { Authorization: 'Bearer ' + await tokenCliente('carla') } };
  await abrirMiCuenta(page);

  await page.locator('#cuentaBorrar').click();
  await expect(alerta(page)).toContainText('Tus citas siguen reservadas en la barbería');
  await alerta(page).getByRole('button', { name: 'Conservar cuenta' }).click();
  expect(await leer(`cuentas/${carla.uid}`)).not.toBeNull();

  await page.locator('#cuentaBorrar').click();
  await alerta(page).getByRole('button', { name: 'Borrar cuenta' }).click();
  await expect(hoja(page).getByText('Tu cuenta se borró.')).toBeVisible();
  await expect(page.locator('#cuentaEntrar')).toBeVisible();
  await expect(hoja(page)).not.toContainText(/Carla|CPRX/);
  expect(await page.evaluate(() => window.Nexo.sesion.usuario())).toBeNull();

  expect(await leer(`cuentas/${carla.uid}`)).toBeNull();
  expect(await leer(`pushSubs/cuentas/${carla.uid}`)).toBeNull();
  expect(await existeAcceso(carla.uid)).toBe(false);
  expect(await existeAcceso(nico.uid)).toBe(true);
  const quedan = await leer('bookings');
  expect(Object.keys(quedan).sort()).toEqual(Object.keys(citas).sort());
  for (const k of Object.keys(citas)) {
    const { uid, ...resto } = citas[k];
    expect(quedan[k]).toEqual(uid === carla.uid ? resto : citas[k]);
  }

  // Un token viejo (otro celular con la sesión abierta) no puede volver a crearla
  expect((await request.get('/api/cuenta', tokenViejo)).status()).toBe(401);
  expect((await request.put('/api/cuenta', { ...tokenViejo, data: { nombre: 'Carla', whatsapp: '3004445566' } })).status()).toBe(401);
  expect(await leer(`cuentas/${carla.uid}`)).toBeNull();
});
