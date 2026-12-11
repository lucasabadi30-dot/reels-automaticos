// Renderiza un guion sin publicar nada: node scripts/preview.mjs 001 [archivo.json]
import { readFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { cargarGuiones, validarGuion, RAIZ } from '../src/guiones.mjs';
import { renderizar } from '../src/render.mjs';

const [id, archivo] = process.argv.slice(2);
const lista = archivo ? JSON.parse(await readFile(archivo, 'utf8')) : await cargarGuiones();
const g = id ? lista.find((x) => x.id === id) : lista[0];
if (!g) throw new Error(`no encontré el guion ${id}`);
const errores = validarGuion(g);
if (errores.length) console.warn('Avisos de validación:', errores);
const dirSalida = join(RAIZ, 'salida');
await mkdir(dirSalida, { recursive: true });
const t0 = Date.now();
const r = await renderizar(g, { dirSalida, conservar: process.env.CONSERVAR === '1' });
console.log(`Listo: ${r.mp4} (${r.duracion.toFixed(1)} s de video, ${((Date.now() - t0) / 1000).toFixed(0)} s de render)`);
