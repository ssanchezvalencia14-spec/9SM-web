/* Arranca la base de datos y los accesos de prueba (Firebase Emulator Suite).
 * Los puertos salen de pruebas/entorno.mjs: se escribe una copia de
 * firebase.json con ellos (.firebase-pruebas.json, ignorada por git). */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ, PROYECTO, PUERTOS } from './entorno.mjs';
import { javaHome } from './herramientas/java.mjs';

const java = javaHome();
if (!java) { console.error('Falta Java 21: corre «npm run java»'); process.exit(1); }
const env = { ...process.env, JAVA_HOME: java };
const clavePath = Object.keys(env).find((k) => k.toUpperCase() === 'PATH') || 'PATH';
env[clavePath] = path.join(java, 'bin') + path.delimiter + env[clavePath];

const config = JSON.parse(fs.readFileSync(path.join(RAIZ, 'firebase.json'), 'utf8'));
config.emulators.database.port = PUERTOS.base;
config.emulators.auth.port = PUERTOS.acceso;
const archivo = path.join(RAIZ, '.firebase-pruebas.json');
fs.writeFileSync(archivo, JSON.stringify(config, null, 2) + '\n');

const cli = path.join(RAIZ, 'node_modules', 'firebase-tools', 'lib', 'bin', 'firebase.js');
const hijo = spawn(process.execPath, [cli, 'emulators:start', '--only', 'auth,database', '--project', PROYECTO, '--config', archivo], { cwd: RAIZ, env, stdio: 'inherit' });
hijo.on('exit', (c) => process.exit(c ?? 1));
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => hijo.kill(s));
