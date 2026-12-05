import { test, expect } from './base.mjs';
import { createRequire } from 'node:module';
import { reiniciar, leer, cuentaDe, tokenBarbero } from '../datos.mjs';
import { carla, citaDeCarla, fidelidad, FIDELIDAD_INICIAL } from '../datos-fidelidad.mjs';

const modelo = createRequire(import.meta.url)('../../api/_modelo.js');

test('fidelidad-09 · el sorteo reparte los premios según los porcentajes', async ({ request }) => {
  // Modelo: con el azar repartido parejo, cada premio sale en su porcentaje exacto
  const N = 10000;
  for (const sorteo of ['sello5', 'sello10']) {
    const tabla = FIDELIDAD_INICIAL.sorteos[sorteo];
    const cuenta = { descuento5: 0, descuento10: 0, mascarilla: 0, corteGratis: 0 };
    for (let i = 0; i < N; i++) cuenta[modelo.sortear(tabla, (i + 0.5) / N)]++;
    for (const tipo of Object.keys(cuenta)) expect(cuenta[tipo], `${sorteo} · ${tipo}`).toBe(tabla[tipo] * N / 100);
  }
  expect(modelo.sortear({ descuento5: 0, descuento10: 0, mascarilla: 0, corteGratis: 100 }, 0.9999999)).toBe('corteGratis');

  // Servidor: 40 tarjetas en el sello 10 con la tabla mascarilla 50 % y corte gratis 50 %
  const tabla10 = { descuento5: 0, descuento10: 0, mascarilla: 50, corteGratis: 50 };
  const cfg = { ...FIDELIDAD_INICIAL, sorteos: { sello5: FIDELIDAD_INICIAL.sorteos.sello5, sello10: tabla10 } };
  const citas = {}, cuentas = {};
  for (let i = 1; i <= 40; i++) {
    const uid = 'reparto-' + String(i).padStart(2, '0');
    citas['-Reparto' + String(i).padStart(4, '0')] = citaDeCarla({ uid, status: 'done' });
    cuentas[uid] = { ...cuentaDe('carla'), tarjeta: { sellos: 9, ciclo: 1, total: 9, actualizado: 0 } };
  }
  await reiniciar({ citas, cuentas, fidelidad: cfg });
  const tok = await tokenBarbero();
  const claves = Object.keys(citas);
  const tipos = [];
  for (let i = 0; i < claves.length; i += 10) {
    const lote = await Promise.all(claves.slice(i, i + 10).map((clave) => fidelidad(request, 'sellar', { clave }, tok)));
    for (const r of lote) { expect(r.status).toBe(200); tipos.push(r.cuerpo.premio.tipo); }
  }
  const veces = tipos.reduce((a, t) => ({ ...a, [t]: (a[t] || 0) + 1 }), {});
  console.log('fidelidad-09 · reparto en 40 sorteos del sello 10 (50/50):', JSON.stringify(veces));
  expect(Object.keys(veces).sort()).toEqual(['corteGratis', 'mascarilla']);   // nunca un premio al 0 %
  // Con 40 sorteos al 50 %, cada uno sale entre 8 y 32 veces (falla por azar menos de 1 en 10.000)
  expect(veces.mascarilla).toBeGreaterThanOrEqual(8);
  expect(veces.corteGratis).toBeGreaterThanOrEqual(8);
  expect((await leer(`cuentas/reparto-01/premios/-Reparto0001`)).tabla).toEqual(tabla10);
  expect(carla.uid).toBe('cliente-carla');
});
