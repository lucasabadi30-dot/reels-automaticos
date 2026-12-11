// One-time helper (not part of the daily run): downloads the 3D version of every emoji used in
// the script bank from Microsoft's Fluent Emoji (MIT license) into assets/emoji3d/, plus a
// manifest. The daily job only reads those committed files. Emojis without a 3D version fall
// back to the Noto Color Emoji font.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { cargarGuiones, parsearVisual, RAIZ } from '../src/guiones.mjs';

const DIR = join(RAIZ, 'assets', 'emoji3d');
await mkdir(DIR, { recursive: true });
const BASE = 'https://raw.githubusercontent.com/microsoft/fluentui-emoji/main/assets/';
const nombres = await (await fetch('https://raw.githubusercontent.com/muan/unicode-emoji-json/main/data-by-emoji.json')).json();
const sinVS = (e) => e.replace(/️/g, '');
const porEmoji = new Map(Object.entries(nombres).map(([k, v]) => [sinVS(k), v.name]));

const glifos = new Set(['✅', '❌']); // the check stamp
for (const g of await cargarGuiones())
  for (const [, v] of g.escenas)
    for (const a of parsearVisual(v).args) if (/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(a)) glifos.add(a);

const manifiestoPath = join(DIR, 'manifest.json');
const manifiesto = existsSync(manifiestoPath) ? JSON.parse(await readFile(manifiestoPath, 'utf8')) : {};
const faltan = [];
for (const e of glifos) {
  const clave = sinVS(e);
  if (manifiesto[clave] && existsSync(join(DIR, manifiesto[clave]))) continue;
  const nombre = porEmoji.get(clave);
  if (!nombre) { faltan.push(e); continue; }
  const intentos = [];
  for (const n of new Set([nombre, nombre.toLowerCase()])) {
    const carpeta = n.charAt(0).toUpperCase() + n.slice(1).replace(/[:"“”]/g, '');
    for (const snake of new Set([carpeta.toLowerCase().replace(/[^a-z0-9-]+/g, '_'), carpeta.toLowerCase().replace(/[^a-z0-9]+/g, '_')]))
      intentos.push(`${carpeta}/3D/${snake}_3d.png`, `${carpeta}/Default/3D/${snake}_3d_default.png`);
  }
  let ok = false;
  for (const p of intentos) {
    const r = await fetch(BASE + p.split('/').map(encodeURIComponent).join('/'));
    if (!r.ok) continue;
    const archivo = [...clave].map((c) => c.codePointAt(0).toString(16)).join('-') + '.png';
    await writeFile(join(DIR, archivo), Buffer.from(await r.arrayBuffer()));
    manifiesto[clave] = archivo; ok = true; break;
  }
  if (!ok) faltan.push(e);
}
await writeFile(manifiestoPath, JSON.stringify(manifiesto, null, 1));
console.log(`${glifos.size} emojis, ${Object.keys(manifiesto).length} in 3D. Font fallback: ${faltan.join(' ') || 'none'}`);
