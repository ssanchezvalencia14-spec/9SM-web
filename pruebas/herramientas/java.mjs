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
  for (const d of fs.readdirSync(CARPETA).filter((d) => !d.startsWith('.'))) {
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
  const consulta = await fetch(url);
  const [info] = consulta.ok ? await consulta.json() : [];
  if (!info) throw new Error('Adoptium no devolvió Java 21 para este sistema (' + consulta.status + ')');
  const { link, checksum, name } = info.binary.package;
  console.log('Descargando ' + name + '…');
  const descarga = await fetch(link);
  if (!descarga.ok) throw new Error('Falló la descarga de Java (' + descarga.status + ')');
  const datos = Buffer.from(await descarga.arrayBuffer());
  if (createHash('sha256').update(datos).digest('hex') !== checksum) throw new Error('La descarga de Java no coincide con su firma sha256');
  // Se extrae aparte: una extracción a medias no debe darse por instalada
  const temporal = path.join(CARPETA, '.parcial');
  fs.rmSync(temporal, { recursive: true, force: true });
  fs.mkdirSync(temporal, { recursive: true });
  fs.writeFileSync(path.join(temporal, name), datos);
  // El tar de Windows (bsdtar) abre también los .zip
  const tar = process.platform === 'win32' ? path.join(process.env.SystemRoot, 'System32', 'tar.exe') : 'tar';
  execFileSync(tar, ['-xf', name], { cwd: temporal, stdio: 'inherit' });
  fs.rmSync(path.join(temporal, name));
  for (const d of fs.readdirSync(temporal)) fs.renameSync(path.join(temporal, d), path.join(CARPETA, d));
  fs.rmSync(temporal, { recursive: true });
  console.log('Java 21 instalado en ' + javaHome());
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await instalar();
