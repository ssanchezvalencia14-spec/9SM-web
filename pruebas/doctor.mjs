/* Revisa el computador y dice qué falta para construir y probar. */
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { RAIZ, PUERTOS } from './entorno.mjs';
import { javaHome } from './herramientas/java.mjs';

const faltas = [];
if (Number(process.versions.node.split('.')[0]) < 20) faltas.push('Node 20 o superior (tienes ' + process.version + ')');
for (const p of ['firebase-tools', '@playwright/test', 'firebase-admin', 'web-push']) {
  if (!fs.existsSync(path.join(RAIZ, 'node_modules', p))) faltas.push('falta ' + p + ': corre «npm install»');
}
if (!javaHome()) faltas.push('falta Java 21 para las pruebas: corre «npm run java»');
try {
  const { chromium } = await import('@playwright/test');
  if (!fs.existsSync(chromium.executablePath())) faltas.push('falta el navegador: corre «npx playwright install chromium»');
} catch { /* ya reportado arriba */ }
const ocupado = (puerto) => new Promise((ok) => {
  const s = net.connect(puerto, '127.0.0.1', () => { s.destroy(); ok(true); });
  s.on('error', () => ok(false));
});
for (const [nombre, puerto] of Object.entries(PUERTOS)) {
  if (await ocupado(puerto)) console.log(`Aviso: el puerto ${puerto} (${nombre}) ya está en uso. Confirma que es tu proceso.`);
}
console.log(`Puertos de este worktree: web ${PUERTOS.web}, base ${PUERTOS.base}, accesos ${PUERTOS.acceso}`);
if (faltas.length) { console.error('Faltan cosas:\n- ' + faltas.join('\n- ')); process.exit(1); }
console.log('Todo listo.');
