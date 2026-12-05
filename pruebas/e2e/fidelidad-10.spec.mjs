import { test, expect, entrarAlPanel } from './base.mjs';
import { reiniciar, leer } from '../datos.mjs';
import { carla, carlaConSellos, citaDeCarla, fecha } from '../datos-fidelidad.mjs';

test('fidelidad-10 · una cita completada sin sello (sin red o en otro equipo) se sella al abrir el panel', async ({ page }) => {
  await reiniciar({
    citas: {
      '-CitaCarlaAyer': citaDeCarla({ date: fecha(-1), status: 'done', paymentMethod: 'efectivo' }),
      '-CitaCarlaVieja': citaDeCarla({ date: fecha(-45), status: 'done', paymentMethod: 'efectivo' }),
    },
    cuentas: { [carla.uid]: carlaConSellos(1) },
  });
  await entrarAlPanel(page);
  await expect.poll(() => leer('bookings/-CitaCarlaAyer/sello'), { timeout: 15_000 }).toMatchObject({ numero: 2, ciclo: 1 });
  expect(await leer(`cuentas/${carla.uid}/tarjeta`)).toMatchObject({ sellos: 2, total: 2 });
  // El barrido no avisa en pantalla ni toca citas de hace más de 30 días
  await expect(page.locator('#fidAviso')).toHaveCount(0);
  expect(await leer('bookings/-CitaCarlaVieja/sello')).toBeNull();
  // Y al recargar no vuelve a sumar
  await page.reload();
  await expect(page.locator('#panelScreen')).toBeVisible();
  await page.waitForTimeout(2000);
  expect(await leer(`cuentas/${carla.uid}/tarjeta`)).toMatchObject({ sellos: 2, total: 2 });
});
