import { test, expect, abrirWeb, entrarConGoogle } from './base.mjs';
import { reiniciar, leer, CLIENTES } from '../datos.mjs';
import { conCuentaDeCarla, elegirEnGoogle, irAConfirmar } from '../datos-cuenta.mjs';

const { carla, nico } = CLIENTES;
const citas = async () => Object.values(await leer('bookings'));

test('cuenta-05 · con la cuenta, la reserva sale con los datos escritos', async ({ page }) => {
  await reiniciar({ cuentas: conCuentaDeCarla() });
  await entrarConGoogle(page, 'carla');
  // Quedaron los datos de otra persona de una reserva anterior en este navegador
  await page.evaluate(() => localStorage.setItem('9sm_client', JSON.stringify({ nombre: 'Otra Persona', telefono: '300 000 0000' })));
  await irAConfirmar(page);
  await expect(page.locator('#b-nombre')).toHaveValue(carla.nombre);
  await expect(page.locator('#b-telefono')).toHaveValue('300 444 5566');
  await expect(page.locator('#b-telefono')).toBeVisible();
  await expect(page.locator('#bClientReturn')).toBeHidden();
  await expect(page.locator('#montajeCuentaReserva')).toContainText(carla.correo);

  // Lo que el cliente cambia a mano se respeta al volver al paso
  await page.locator('#b-nombre').fill('Hijo de Carla');
  await page.evaluate(() => { bGoToView(2); bGoToView(3); });
  await expect(page.locator('#b-nombre')).toBeVisible();
  await expect(page.locator('#b-nombre')).toHaveValue('Hijo de Carla');
  await page.locator('#bSubmitBtn').click();
  await expect(page.locator('#bSuccess')).toBeVisible();
  expect(await citas()).toEqual([expect.objectContaining({ uid: carla.uid, nombre: 'Hijo de Carla', telefono: '300 444 5566' })]);
  // El perfil no cambia por reservar a nombre de otro
  expect(await leer(`cuentas/${carla.uid}/perfil/nombre`)).toBe(carla.nombre);

  // Al salir, la reserva no conserva sus datos
  await page.evaluate(() => { closeBooking(); return window.Nexo.sesion.salir(); });
  await irAConfirmar(page);
  await expect(page.locator('#montajeCuentaReserva')).toContainText('Entrar con Google');
  await expect(page.locator('#b-nombre')).toHaveValue('');
  await expect(page.locator('#b-telefono')).toHaveValue('');
  await expect(page.locator('#bClientReturn')).toBeHidden();
  expect(await page.content()).not.toMatch(/Hijo de Carla|300 444 5566/);
});

test('cuenta-05 · entrar en el paso Confirmar rellena y no pierde la reserva', async ({ page }) => {
  await reiniciar({ cuentas: conCuentaDeCarla() });
  await abrirWeb(page);
  await irAConfirmar(page);
  await expect(page.locator('#b-nombre')).toHaveValue('');
  await elegirEnGoogle(page, () => page.locator('#montajeCuentaReserva button').click(), carla);
  await expect(page.locator('#b-nombre')).toHaveValue(carla.nombre);
  await expect(page.locator('#b-telefono')).toHaveValue('300 444 5566');
  await page.locator('#bSubmitBtn').click();
  await expect(page.locator('#bSuccess')).toBeVisible();
  expect(await citas()).toEqual([expect.objectContaining({ uid: carla.uid })]);
});

test('cuenta-05 · la primera reserva de una cuenta nueva guarda su WhatsApp', async ({ page }) => {
  await reiniciar();
  await entrarConGoogle(page, 'nico');
  // Otra persona reservó antes en este navegador: sus datos no pasan a la cuenta nueva
  await page.evaluate(() => localStorage.setItem('9sm_client', JSON.stringify({ nombre: 'Otra Persona', telefono: '300 000 0000' })));
  await irAConfirmar(page);
  await expect(page.locator('#bClientReturn')).toBeHidden();
  await expect(page.locator('#b-telefono')).toHaveValue('');
  await expect(page.locator('#montajeCuentaReserva')).toContainText('lo guardamos en tu cuenta');
  await expect(page.locator('#b-nombre')).toHaveValue(nico.nombre);
  await page.locator('#b-telefono').fill('300 777 8899');
  await page.locator('#bSubmitBtn').click();
  await expect(page.locator('#bSuccess')).toBeVisible();
  await expect.poll(() => leer(`cuentas/${nico.uid}/perfil/whatsapp`)).toBe('3007778899');
  // Al salir, lo que escribió tampoco queda para la siguiente persona. Con otra
  // reserva empezada, la hoja no se cierra
  await page.evaluate(() => { openBooking(); return window.Nexo.sesion.salir(); });
  await expect(page.locator('#montajeCuentaReserva')).toContainText('Entrar con Google');
  await expect(page.locator('#bookingOverlay')).toBeVisible();
  await page.evaluate(() => closeBooking());
  await irAConfirmar(page);
  await expect(page.locator('#b-nombre')).toHaveValue('');
  await expect(page.locator('#b-telefono')).toHaveValue('');
  expect(await page.content()).not.toMatch(/Nico Nuevo|300 777 8899/);
});

test('cuenta-05 · reservar sin cuenta sigue posible', async ({ page }) => {
  await reiniciar();
  await abrirWeb(page);
  await irAConfirmar(page);
  await expect(page.locator('#montajeCuentaReserva')).toContainText('Opcional');
  await page.locator('#b-nombre').fill('Ana Prueba');
  await page.locator('#b-telefono').fill('300 111 2233');
  await page.locator('#bSubmitBtn').click();
  await expect(page.locator('#bSuccess')).toBeVisible();
  expect((await citas())[0].uid).toBeUndefined();
  expect(await leer('cuentas')).toBeNull();
});
