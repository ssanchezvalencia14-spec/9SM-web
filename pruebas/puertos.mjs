/* Elige los puertos de este worktree (docs/plan.md, tabla Recursos).
 *   npm run puertos                  muestra los que se usan
 *   npm run puertos -- 5320          web 5320, base 9320, accesos 9321
 *   npm run puertos -- 5320 9320 9321
 *   npm run puertos -- inicial       vuelve a 5310, 9310, 9311
 * Se guardan en .puertos.local.json, que git ignora. */
import fs from 'node:fs';
import { ARCHIVO_PUERTOS, PUERTOS, PUERTOS_INICIALES } from './entorno.mjs';

const args = process.argv.slice(2);
if (!args.length) {
  console.log(`Puertos: web ${PUERTOS.web}, base ${PUERTOS.base}, accesos ${PUERTOS.acceso}`);
  process.exit(0);
}
if (args[0] === 'inicial') {
  fs.rmSync(ARCHIVO_PUERTOS, { force: true });
  const p = PUERTOS_INICIALES;
  console.log(`Puertos: web ${p.web}, base ${p.base}, accesos ${p.acceso}`);
  process.exit(0);
}
const n = args.map(Number);
// Con un solo número se sigue el patrón del plan: 53x0 → 93x0 y 93x1
const [web, base, acceso] = n.length === 1 ? [n[0], n[0] + 4000, n[0] + 4001] : n;
const elegidos = { web, base, acceso };
for (const [k, v] of Object.entries(elegidos)) {
  if (!Number.isInteger(v) || v < 1024 || v > 65535) { console.error(`Puerto no válido para «${k}»: ${v}`); process.exit(1); }
}
if (new Set([web, base, acceso]).size !== 3) { console.error('Los tres puertos deben ser distintos'); process.exit(1); }
fs.writeFileSync(ARCHIVO_PUERTOS, JSON.stringify(elegidos, null, 2) + '\n');
console.log(`Puertos guardados: web ${web}, base ${base}, accesos ${acceso}`);
