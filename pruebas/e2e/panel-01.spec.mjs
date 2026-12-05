import { test, expect, entrarAlPanel } from './base.mjs';
import { reiniciar, cita, fecha } from '../datos.mjs';

test('panel-01 · un barbero entra y ve su agenda del día', async ({ page }) => {
  await reiniciar({ citas: {
    '-PruebaCita0001': cita({ date: fecha(0), time: '15:15', nombre: 'Ana Prueba', telefono: '300 111 2233' }),
    '-PruebaCita0002': cita({ date: fecha(0), time: '16:00', nombre: 'Luis Prueba', telefono: '300 999 8877', barber: 'b2', barberName: 'Miguel Angel Zuluaga' }),
  } });
  await entrarAlPanel(page, 'barbero2@9smnexo.com');
  await page.locator('.tabbar__item[data-tab="hoy"]').click();
  const lista = page.locator('#appointmentsList');
  await expect(lista).toContainText('Luis Prueba');
  await expect(lista).not.toContainText('Ana Prueba');
});
