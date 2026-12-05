/* Java 21 solo para la base de pruebas. Se guarda en la carpeta del usuario
 * (~/.cache/9sm-java) y no cambia el Java del computador.
 *   node pruebas/herramientas/java.mjs     lo descarga si falta
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const CARPETA = path.join(os.homedir(), '.cache', '9sm-java');
const ejecutable = process.platform === 'win32' ? 'java.exe' : 'java';

/* Carpeta de Java 21 ya descargado, o null */
export function javaHome() {
  if (!fs.existsSync(CARPETA)) return null;
  for (const d of fs.readdirSync(CARPETA)) {
    for (const h of [path.join(CARPETA, d), path.join(CARPETA, d, 'Contents', 'Home')]) {
      if (fs.existsSync(path.join(h, 'bin', ejecutable))) return h;
    }
  }
  return null;
}

async function instalar() {
  if (javaHome()) return console.log('Java 21 ya está en ' + javaHome());
  const so = { win32: 'windows', linux: 'linux', darwin: 'mac' }[process.platform];
  const arq = process.arch === 'arm64' ? 'aarch64' : 'x64';
  const url = `https://api.adoptium.net/v3/assets/latest/21/hotspot?architecture=${arq}&image_type=jre&os=${so}&vendor=eclipse`;
  const [info] = await (await fetch(url)).json();
  const { link, checksum, name } = info.binary.package;
  console.log('Descargando ' + name + '…');
  const datos = Buffer.from(await (await fetch(link)).arrayBuffer());
  if (createHash('sha256').update(datos).digest('hex') !== checksum) throw new Error('La descarga de Java no coincide con su firma sha256');
  fs.mkdirSync(CARPETA, { recursive: true });
  const archivo = path.join(CARPETA, name);
  fs.writeFileSync(archivo, datos);
  // El tar de Windows (bsdtar) abre también los .zip
  const tar = process.platform === 'win32' ? path.join(process.env.SystemRoot, 'System32', 'tar.exe') : 'tar';
  execFileSync(tar, ['-xf', name], { cwd: CARPETA, stdio: 'inherit' });
  fs.rmSync(archivo);
  console.log('Java 21 instalado en ' + javaHome());
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await instalar();
