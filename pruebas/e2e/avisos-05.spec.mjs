import { test, expect } from './base.mjs';
import { reiniciar, leer, escribir } from '../datos.mjs';
import { avisosEnviados, cita, cuentaDe, fecha, recordatorios, recordatoriosALas, subDe, crearAccesos } from '../datos-avisos.mjs';

const estado = (ultima, extra = {}) => ({ estado: { avisosActivos: 1, ultimaReserva: fecha(ultima), ...extra } });
const suya = (uid, dias, extra = {}) => cita({ date: fecha(dias), time: '11:00', nombre: uid, telefono: '3001112233', uid, ...extra });

test('avisos-05 · «ya toca corte» a los 21 días sin reservar, una sola vez', async ({ request }) => {
  const uids = ['toca', 'veinte', 'pendiente', 'atendida', 'sinavisos', 'avisada', 'otravez', 'borrada', 'sinmarcar'];
  await reiniciar({
    citas: {
      '-CitaVieja0001': suya('toca', -25, { status: 'done' }),
      '-CitaCancel0001': suya('toca', -2, { status: 'cancelled' }),
      '-CitaFutura0001': suya('pendiente', 5),
      '-CitaReciente01': suya('atendida', -3, { status: 'done' }),
      // La atendieron pero el barbero no la ha completado
      '-CitaSinMarcar1': suya('sinmarcar', -3),
    },
    cuentas: {
      toca: estado(-21), veinte: estado(-20), pendiente: estado(-40), atendida: estado(-40),
      sinavisos: { estado: { ultimaReserva: fecha(-40) } },
      avisada: estado(-40, { yaTocaEnviado: fecha(-10) }),
      otravez: estado(-25, { yaTocaEnviado: fecha(-60) }),
      borrada: estado(-40),
      sinmarcar: estado(-40),
    },
  });
  // Cuentas con acceso en Firebase Auth (todas menos la borrada)
  await crearAccesos(uids.filter((u) => u !== 'borrada'));
  for (const u of uids) await escribir(`pushSubs/cuentas/${u}/a`, subDe(u));

  // De madrugada no sale
  expect((await recordatoriosALas(3)).cuerpo).toEqual({ ok: true, enviados: 0 });
  expect(await leer('cuentas/toca/estado/yaTocaEnviado')).toBeNull();

  // De día, tres instancias a la vez: cada cuenta que toca lo recibe una vez
  const juntas = await Promise.all([recordatoriosALas(15), recordatoriosALas(15), recordatoriosALas(15)]);
  expect(juntas.reduce((n, r) => n + r.cuerpo.enviados, 0)).toBe(2);
  expect(juntas.flatMap((r) => r.avisos).map((a) => a.endpoint).sort()).toEqual(['https://push.invalid/otravez', 'https://push.invalid/toca']);
  for (const u of ['toca', 'otravez']) {
    expect(await leer(`cuentas/${u}/estado/yaTocaEnviado`)).toBe(fecha(0));
    const lista = Object.values(await leer(`cuentas/${u}/avisos`));
    expect(lista).toHaveLength(1);
    expect(lista[0]).toMatchObject({ tipo: 'yaToca', titulo: 'Ya toca corte' });
  }
  for (const u of ['veinte', 'pendiente', 'atendida', 'sinavisos', 'avisada', 'borrada', 'sinmarcar']) {
    expect(await leer(`cuentas/${u}/avisos`), u).toBeNull();
  }
  expect(await leer('cuentas/borrada/estado/yaTocaEnviado')).toBeNull();
  expect((await recordatoriosALas(16)).cuerpo).toEqual({ ok: true, enviados: 0 });
  // La llamada de siempre (con la hora real) tampoco repite
  expect(await recordatorios(request)).toEqual({ ok: true, enviados: 0 });
  expect(await avisosEnviados(request)).toEqual([]);

  // Sin la clave no hace nada
  expect((await request.get('/api/recordatorios', { headers: { Authorization: 'Bearer otra' } })).status()).toBe(401);
});
