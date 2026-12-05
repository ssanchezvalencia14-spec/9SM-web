import { test, expect, entrarAlPanel } from './base.mjs';
import { reiniciar, leer, escribir, tokenBarbero, tokenClienteConClave, BARBEROS } from '../datos.mjs';
import { fidelidad, crearCuentaBarbero, CLIENTES } from '../datos-fidelidad.mjs';

/* P08: un barbero nuevo agregado en el panel no tenía acceso hasta correr
   herramientas/personal.mjs. Ahora el administrador se lo da desde el panel. */
test('fidelidad-12 · el administrador da acceso al panel a un barbero nuevo', async ({ page, request }) => {
  await reiniciar();
  const nuevo = 'barbero3@9smnexo.com';
  await crearCuentaBarbero(nuevo);            // su cuenta de correo y clave, creada en Firebase
  await tokenClienteConClave('carla');        // cuenta de Google con clave ligada: no sirve
  await escribir('siteConfig/config/barbers', [
    ...BARBEROS,
    { id: 'b3', name: 'James David Mosquera', role: 'Barber', init: 'JD', email: nuevo, admin: true },   // se marcó admin en la configuración
    { id: 'b4', name: 'Sin Cuenta', role: 'Barber', init: 'SC', email: 'barbero4@9smnexo.com' },
    { id: 'b5', name: 'Carla Cliente', role: 'Barber', init: 'CC', email: CLIENTES.carla.correo },
  ]);
  // Antes: su sesión no es del personal
  expect((await fidelidad(request, 'premios', { clave: '-x' }, await tokenBarbero(nuevo))).status).toBe(403);

  await entrarAlPanel(page);
  await page.locator('#mbnMas').click();
  await page.locator('[data-mas="web"]').click();
  const lista = page.locator('#accesoLista');
  await expect(lista.locator('[data-acceso-fila="b1"]')).toContainText('Con acceso');
  await expect(lista.locator('[data-acceso-fila="b2"]')).toContainText('Con acceso');
  await expect(lista.locator('[data-acceso-fila="b4"]')).toContainText('Falta su cuenta en Firebase');
  await expect(lista.locator('[data-acceso-fila="b5"]')).toContainText('La cuenta no es de correo y clave');
  const fila = lista.locator('[data-acceso-fila="b3"]');
  await expect(fila).toContainText('Sin acceso');
  await fila.getByRole('button', { name: 'Dar acceso' }).click();
  await expect(page.locator('#alertBox')).toContainText('¿Dar acceso al panel a James David Mosquera?');
  await expect(page.locator('#alertBox')).toContainText(nuevo);
  await page.locator('#alertBox').getByRole('button', { name: 'Dar acceso' }).click();
  await expect(fila).toContainText('Con acceso');

  // Queda en personal/ como barbero, nunca como administrador
  const personal = Object.values(await leer('personal'));
  expect(personal).toContainEqual({ id: 'b3', correo: nuevo, admin: false });
  expect(personal).toHaveLength(3);
  const tok = await tokenBarbero(nuevo);
  expect((await fidelidad(request, 'premios', { clave: '-NoExiste' }, tok)).status).toBe(404);   // ya es del personal
  expect((await fidelidad(request, 'personal', {}, tok)).status).toBe(403);                     // pero no administrador

  // Por el servidor: solo el administrador, y no a cuentas que no sirven
  const admin = await tokenBarbero();
  expect((await fidelidad(request, 'personal', {}, await tokenBarbero(BARBEROS[1].email))).status).toBe(403);
  expect((await fidelidad(request, 'personal', { dar: 'b4' }, admin)).status).toBe(409);
  expect((await fidelidad(request, 'personal', { dar: 'b5' }, admin)).status).toBe(409);
  expect((await fidelidad(request, 'personal', { dar: 'b9' }, admin)).status).toBe(404);
  expect((await fidelidad(request, 'personal', { dar: 'b1' }, admin)).cuerpo).toMatchObject({ ok: true, barbero: { id: 'b1', estado: 'activo' } });
  expect(Object.values(await leer('personal'))).toContainEqual({ id: 'b1', correo: BARBEROS[0].email, admin: true });
});
