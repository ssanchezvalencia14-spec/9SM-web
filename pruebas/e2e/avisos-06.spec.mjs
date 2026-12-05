import { test, expect } from './base.mjs';
import { reiniciar, leer, escribir, tokenCliente } from '../datos.mjs';
import { avisosEnviados, carla, citaDe, cita, dentroDe, dosCuentas, fecha, subDe } from '../datos-avisos.mjs';
import { existeAcceso } from '../datos-cuenta.mjs';

test('avisos-06 · cita nueva y cancelada: última reserva y aviso a la cuenta, una sola vez', async ({ request }) => {
  const borrada = { uid: 'cuenta-borrada', nombre: 'Ya No', whatsapp: '3001112222' };
  await reiniciar({
    citas: {
      '-CitaCarla0001': citaDe(carla),
      '-CitaCarla0002': citaDe(carla, dentroDe(200)),
      '-CitaBorrada01': citaDe(borrada),
      '-CitaAnonima01': cita({ ...dentroDe(20), nombre: 'Ana Prueba', telefono: '3001112233' }),
    },
    avisosDe: ['-CitaAnonima01'],
    cuentas: dosCuentas({ estado: { ultimaReserva: fecha(-30) } }),
  });
  await escribir(`pushSubs/cuentas/${carla.uid}`, { a: subDe('celular-carla'), b: subDe('pc-carla') });
  await escribir('pushSubs/citas/-CitaCarla0001/a', subDe('celular-carla'));
  const avisar = async (evento, claves) => (await request.post('/api/avisar', { data: { evento, claves } })).json();

  // Nueva (serie, cuenta borrada y sin cuenta)
  expect(await avisar('nueva', ['-CitaCarla0001', '-CitaCarla0002', '-CitaBorrada01', '-CitaAnonima01'])).toEqual({ ok: true, enviados: 4 });
  expect(await leer(`cuentas/${carla.uid}/estado/ultimaReserva`)).toBe(fecha(0));
  expect(await leer(`cuentas/${carla.uid}/avisos`)).toBeNull();
  expect(await leer(`cuentas/${borrada.uid}`)).toBeNull();
  expect(await existeAcceso(borrada.uid)).toBe(false);

  // La barbería cancela: llega a cada celular una vez y queda en Mi cuenta
  for (const k of ['-CitaCarla0001', '-CitaBorrada01', '-CitaAnonima01']) await escribir(`bookings/${k}/status`, 'cancelled');
  await request.delete('/__pruebas/avisos');
  const juntas = await Promise.all([1, 2, 3].map(() => avisar('cancelada', ['-CitaCarla0001'])));
  expect(juntas.reduce((n, r) => n + r.enviados, 0)).toBe(1);
  expect(await avisar('cancelada', ['-CitaCarla0001'])).toEqual({ ok: true, enviados: 0 });
  expect((await avisosEnviados(request)).filter((a) => a.url === '/').map((a) => a.endpoint).sort()).toEqual(['https://push.invalid/celular-carla', 'https://push.invalid/pc-carla']);
  const lista = Object.values(await leer(`cuentas/${carla.uid}/avisos`));
  expect(lista).toHaveLength(1);
  expect(lista[0]).toMatchObject({ tipo: 'cancelada', titulo: 'Tu cita fue cancelada' });
  expect(await leer('pushSubs/citas/-CitaCarla0001')).toBeNull();
  expect(Object.keys(await leer(`pushSubs/cuentas/${carla.uid}`))).toEqual(['a', 'b']);

  // La cliente cancela desde su cuenta: también queda en la lista
  const r = await request.post('/api/cancelar', { data: { clave: '-CitaCarla0002' }, headers: { Authorization: 'Bearer ' + await tokenCliente('carla') } });
  expect(r.status()).toBe(200);
  expect(Object.values(await leer(`cuentas/${carla.uid}/avisos`)).map((a) => a.titulo).sort()).toEqual(['Cancelaste tu cita', 'Tu cita fue cancelada']);

  // Sin cuenta sigue como antes, y la cuenta borrada no se vuelve a crear
  await request.delete('/__pruebas/avisos');
  expect(await avisar('cancelada', ['-CitaAnonima01', '-CitaBorrada01'])).toEqual({ ok: true, enviados: 2 });
  expect((await avisosEnviados(request)).map((a) => a.endpoint)).toContain('https://push.invalid/-CitaAnonima01');
  expect(await leer(`cuentas/${borrada.uid}`)).toBeNull();

  // Errores
  expect((await request.post('/api/avisar', { data: { evento: 'otro', claves: [] } })).status()).toBe(400);
  expect((await request.get('/api/avisar')).status()).toBe(405);
});
