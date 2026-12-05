/* Comparación visual: «la web se ve igual que antes».
 *   npm run pantallas -- --update-snapshots   (en la versión de referencia)
 *   npm run pantallas                         (en la versión nueva)
 * Las capturas quedan en evidencia/pantallas/, que git ignora. Necesita los
 * emuladores y el servidor local ya encendidos (npm run emuladores, npm run local). */
import { defineConfig, devices } from '@playwright/test';
import { WEB } from './pruebas/entorno.mjs';

export default defineConfig({
  testDir: 'pruebas/pantallas',
  workers: 1,
  reporter: [['list']],
  timeout: 90_000,
  snapshotPathTemplate: 'evidencia/pantallas/{arg}-{projectName}{ext}',
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.002, animations: 'disabled', caret: 'hide' } },
  use: { baseURL: WEB, locale: 'es-CO', timezoneId: 'America/Bogota', serviceWorkers: 'block', colorScheme: 'light' },
  projects: [
    { name: 'celular', use: { ...devices['Pixel 7'] } },
    { name: 'pc', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
  ],
});
