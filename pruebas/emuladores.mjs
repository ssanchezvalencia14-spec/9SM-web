/* Arranca la base de datos y los accesos de prueba (Firebase Emulator Suite). */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { RAIZ, PROYECTO } from './entorno.mjs';
import { javaHome } from './herramientas/java.mjs';

const java = javaHome();
if (!java) { console.error('Falta Java 21: corre «npm run java»'); process.exit(1); }
const env = { ...process.env, JAVA_HOME: java };
const clavePath = Object.keys(env).find((k) => k.toUpperCase() === 'PATH') || 'PATH';
env[clavePath] = path.join(java, 'bin') + path.delimiter + env[clavePath];

const cli = path.join(RAIZ, 'node_modules', 'firebase-tools', 'lib', 'bin', 'firebase.js');
const hijo = spawn(process.execPath, [cli, 'emulators:start', '--only', 'auth,database', '--project', PROYECTO], { cwd: RAIZ, env, stdio: 'inherit' });
hijo.on('exit', (c) => process.exit(c ?? 1));
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => hijo.kill(s));
