import { defineConfig, devices } from '@playwright/test';
import { WEB, BASE, NS } from './pruebas/entorno.mjs';

export default defineConfig({
  workers: 1,               // todas comparten la base de pruebas
  fullyParallel: false,
  reporter: [['list']],
  timeout: 60_000,
  use: { baseURL: WEB, locale: 'es-CO', timezoneId: 'America/Bogota', serviceWorkers: 'block', trace: 'retain-on-failure' },
  projects: [
    // Matriz de flujos (docs/pruebas/flujos.md)
    { name: 'celular', testDir: 'pruebas/e2e', use: { ...devices['Pixel 7'] } },
    // Reglas de la base por rol (database.rules.json)
    { name: 'reglas', testDir: 'pruebas/reglas' },
  ],
  webServer: [
    { command: 'node pruebas/emuladores.mjs', url: `${BASE}/.json?ns=${NS}&auth=owner`, ignoreHTTPSErrors: true, timeout: 180_000, reuseExistingServer: false, gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 } },
    { command: 'node pruebas/servidor.mjs', url: WEB + '/version.txt', reuseExistingServer: false },
  ],
});
