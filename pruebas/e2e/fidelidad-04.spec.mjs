import { test, expect, entrarAlPanel } from './base.mjs';
import { reiniciar, leer, escribir, tokenBarbero } from '../datos.mjs';
import { carla, carlaConSellos, citaDeCarla, citaSinCuenta, fidelidad, sellarEnOtraInstancia, CLIENTES } from '../datos-fidelidad.mjs';
import { cuentaDe } from '../datos.mjs';

test('fidelidad-04 · completar, cancelar o repetir el pago no duplica sellos ni premios', async ({ page, request }) => {
  await reiniciar({
    citas: {
      '-CitaCarla0005': citaDeCarla({ status: 'done', paymentMethod: 'efectivo', paidAmount: 35000 }),
      '-CitaCarlaPend': citaDeCarla({ time: '17:00' }),
      '-CitaCarlaCanc': citaDeCarla({ time: '18:00', status: 'cancelled' }),
      '-CitaAnonima01': citaSinCuenta({ status: 'done' }),
      '-CitaNico00005': citaDeCarla({ time: '19:00', nombre: 'Nico Nuevo', uid: CLIENTES.nico.uid, status: 'done' }),
    },
    cuentas: {
      [carla.uid]: carlaConSellos(4),
      [CLIENTES.nico.uid]: { ...cuentaDe('nico'), tarjeta: { sellos: 4, ciclo: 1, total: 4, actualizado: 0 } },
    },
  });
  const tok = await tokenBarbero();

  // Cinco pedidos a la vez para la misma cita: un sello, un sorteo, un aviso de cada uno
  const todas = await Promise.all(Array.from({ length: 5 }, () => fidelidad(request, 'sellar', { clave: '-CitaCarla0005' }, tok)));
  expect(todas.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
  expect(todas.filter((r) => !r.cuerpo.yaEstaba)).toHaveLength(1);
  const tipos = new Set(todas.map((r) => r.cuerpo.premio && r.cuerpo.premio.tipo));
  expect(tipos.size).toBe(1);
  expect(todas.every((r) => r.cuerpo.sello.numero === 5)).toBe(true);
  expect(await leer(`cuentas/${carla.uid}/tarjeta`)).toMatchObject({ sellos: 5, total: 5 });
  expect(Object.keys(await leer(`cuentas/${carla.uid}/premios`))).toHaveLength(1);
  expect(Object.values(await leer(`cuentas/${carla.uid}/avisos`)).map((a) => a.tipo).sort()).toEqual(['premio', 'sello']);

  // Tres instancias distintas (procesos aparte, sin el Map del servidor) más el
  // servidor, a la vez: solo la transacción decide. Un sello, un premio, y todas
  // responden con el premio que quedó guardado
  const nico = CLIENTES.nico.uid;
  const varias = await Promise.all([
    sellarEnOtraInstancia('-CitaNico00005'), sellarEnOtraInstancia('-CitaNico00005'), sellarEnOtraInstancia('-CitaNico00005'),
    fidelidad(request, 'sellar', { clave: '-CitaNico00005' }, tok).then((r) => r.cuerpo),
  ]);
  expect(varias.filter((r) => !r.yaEstaba)).toHaveLength(1);
  const guardado = await leer(`cuentas/${nico}/premios/-CitaNico00005`);
  for (const r of varias) expect(r).toMatchObject({ ok: true, sello: { numero: 5, ciclo: 1 }, premio: { id: '-CitaNico00005', tipo: guardado.tipo, vence: guardado.vence } });
  expect(await leer(`cuentas/${nico}/tarjeta`)).toMatchObject({ sellos: 5, total: 5 });
  expect(Object.keys(await leer(`cuentas/${nico}/sellos`))).toEqual(['-CitaNico00005']);
  expect(Object.values(await leer(`cuentas/${nico}/avisos`)).map((a) => a.tipo).sort()).toEqual(['premio', 'sello']);

  // Estados que no dan sello
  expect((await fidelidad(request, 'sellar', { clave: '-CitaCarlaPend' }, tok)).status).toBe(409);
  expect((await fidelidad(request, 'sellar', { clave: '-CitaCarlaCanc' }, tok)).status).toBe(409);
  expect((await fidelidad(request, 'sellar', { clave: '-NoExiste00001' }, tok)).status).toBe(404);
  expect((await fidelidad(request, 'sellar', { clave: '../cuentas' }, tok)).status).toBe(400);
  expect((await fidelidad(request, 'sellar', { clave: '-CitaAnonima01' }, tok)).cuerpo).toEqual({ ok: true, sinCuenta: true });

  // Una cita sellada que luego se cancela (por la base) y se vuelve a pedir: no suma otra vez
  await escribir('bookings/-CitaCarla0005/status', 'cancelled');
  expect((await fidelidad(request, 'sellar', { clave: '-CitaCarla0005' }, tok)).status).toBe(409);
  await escribir('bookings/-CitaCarla0005/status', 'done');
  expect((await fidelidad(request, 'sellar', { clave: '-CitaCarla0005' }, tok)).cuerpo).toMatchObject({ yaEstaba: true, sello: { numero: 5 } });

  // En el panel: volver a registrar el pago de una cita completada no pide otro sello
  await escribir('bookings/-CitaCarla0005/paymentMethod', null);
  await entrarAlPanel(page);
  await page.locator('.tabbar__item[data-tab="hoy"]').click();
  const fila = page.locator('#appt--CitaCarla0005');
  await expect(fila).toContainText('Sello 5/10');
  await fila.getByRole('button', { name: 'Registrar pago' }).click();
  await page.locator('#payTransferencia').click();
  await expect(fila).toContainText('Completada · Transferencia');
  await page.waitForTimeout(1500);
  await expect(page.locator('#fidAviso')).toHaveCount(0);
  expect(await leer(`cuentas/${carla.uid}/tarjeta`)).toMatchObject({ sellos: 5, total: 5 });
  expect(Object.keys(await leer(`cuentas/${carla.uid}/sellos`))).toHaveLength(5);
  expect(Object.keys(await leer(`cuentas/${carla.uid}/avisos`))).toHaveLength(2);
});
