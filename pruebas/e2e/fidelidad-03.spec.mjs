import { test, expect } from './base.mjs';
import { reiniciar, leer, tokenBarbero } from '../datos.mjs';
import { carla, carlaConSellos, citaDeCarla, fidelidad, FIDELIDAD_INICIAL } from '../datos-fidelidad.mjs';

test('fidelidad-03 · el sello 10 sortea con su tabla y la tarjeta vuelve a empezar', async ({ request }) => {
  await reiniciar({
    citas: {
      '-CitaCarla0010': citaDeCarla({ status: 'done', paymentMethod: 'efectivo' }),
      '-CitaCarla0011': citaDeCarla({ time: '17:00', status: 'done', paymentMethod: 'efectivo' }),
    },
    cuentas: { [carla.uid]: carlaConSellos(9) },
  });
  const tok = await tokenBarbero();
  const r = await fidelidad(request, 'sellar', { clave: '-CitaCarla0010' }, tok);
  expect(r.status).toBe(200);
  expect(r.cuerpo).toMatchObject({ ok: true, sello: { numero: 10, ciclo: 1 }, premio: { id: '-CitaCarla0010' } });
  // En el sello 10 el descuento del 5 % tiene 0 %
  expect(['descuento10', 'mascarilla', 'corteGratis']).toContain(r.cuerpo.premio.tipo);
  expect(await leer(`cuentas/${carla.uid}/premios/-CitaCarla0010`)).toMatchObject({ sello: 10, ciclo: 1, tabla: FIDELIDAD_INICIAL.sorteos.sello10, estado: 'disponible' });
  expect(await leer(`cuentas/${carla.uid}/tarjeta`)).toMatchObject({ sellos: 0, ciclo: 2, total: 10 });

  // La siguiente cita empieza la tarjeta nueva, sin sorteo
  const s = await fidelidad(request, 'sellar', { clave: '-CitaCarla0011' }, tok);
  expect(s.cuerpo).toEqual({ ok: true, sello: { numero: 1, ciclo: 2 }, premio: null });
  expect(await leer(`cuentas/${carla.uid}/tarjeta`)).toMatchObject({ sellos: 1, ciclo: 2, total: 11 });
  expect(Object.keys(await leer(`cuentas/${carla.uid}/premios`))).toEqual(['-CitaCarla0010']);
});
