import { test, expect, entrarAlPanel } from './base.mjs';
import { reiniciar, leer, tokenBarbero } from '../datos.mjs';
import { carla, carlaConSellos, citaDeCarla, premio, fidelidad, BARBEROS } from '../datos-fidelidad.mjs';

const deB2 = { barber: 'b2', barberName: BARBEROS[1].name };

test('fidelidad-05 · el barbero canjea un premio una sola vez', async ({ page, request }) => {
  await reiniciar({
    citas: {
      '-CitaCarla0006': citaDeCarla({ ...deB2 }),
      '-CitaCarla0007': citaDeCarla({ ...deB2, time: '17:00' }),
    },
    cuentas: { [carla.uid]: carlaConSellos(5, { premios: { '-PremioCarla01': premio('descuento10') } }) },
  });
  await entrarAlPanel(page, BARBEROS[1].email);
  await page.locator('.tabbar__item[data-tab="hoy"]').click();
  await page.locator('#appt--CitaCarla0006').getByRole('button', { name: 'Completar' }).click();

  const premios = page.locator('#payPremios');
  await expect(premios).toContainText('Premios de Carla');
  await expect(premios).toContainText('Descuento del 10 %');
  await premios.getByRole('button', { name: 'Usar' }).click();
  await expect(premios).toContainText(/Premio usado en esta cita\s*Descuento del 10 %/);
  await expect(page.locator('#payMonto')).toHaveValue('31500');
  await page.locator('#payEfectivo').click();

  const fila = page.locator('#appt--CitaCarla0006');
  await expect(fila).toContainText('Completada · Efectivo');
  await expect(fila).toContainText('Descuento del 10 %');
  await expect(fila).toContainText('Sello 6/10');
  expect(await leer(`cuentas/${carla.uid}/premios/-PremioCarla01`)).toMatchObject({ estado: 'canjeado', canjeadoPor: 'b2', citaCanje: '-CitaCarla0006' });
  expect(await leer('bookings/-CitaCarla0006')).toMatchObject({ status: 'done', paidAmount: 31500, premio: { id: '-PremioCarla01', tipo: 'descuento10' } });

  // En la siguiente cita ya no aparece
  await page.locator('#appt--CitaCarla0007').getByRole('button', { name: 'Completar' }).click();
  await expect(page.locator('#payOverlay')).toBeVisible();
  await page.waitForTimeout(1000);
  await expect(premios).toBeHidden();
  await page.getByRole('button', { name: 'Volver' }).click();

  // Y el servidor no deja usarlo otra vez, ni repetirlo en la misma cita cambia nada
  const tok = await tokenBarbero(BARBEROS[1].email);
  const otra = await fidelidad(request, 'canjear', { clave: '-CitaCarla0007', premio: '-PremioCarla01' }, tok);
  expect(otra).toEqual({ status: 409, cuerpo: { error: 'Ese premio ya se canjeó' } });
  expect(await leer('bookings/-CitaCarla0007/premio')).toBeNull();
  const lista = await fidelidad(request, 'premios', { clave: '-CitaCarla0007' }, tok);
  expect(lista.cuerpo).toMatchObject({ ok: true, cliente: { nombre: 'Carla' }, premios: [] });
});
