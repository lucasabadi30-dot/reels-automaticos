// Renders many scripts to salida/ without publishing (skips the ones already rendered).
// Usage: node scripts/render-lote.mjs 001 096 [parallel jobs]
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { cargarGuiones, RAIZ } from '../src/guiones.mjs';
import { renderizar } from '../src/render.mjs';

const [desde = '000', hasta = '999', n = '2'] = process.argv.slice(2);
const dirSalida = join(RAIZ, 'salida');
await mkdir(dirSalida, { recursive: true });
const cola = (await cargarGuiones()).filter((g) => g.id >= desde && g.id <= hasta && !existsSync(join(dirSalida, `reel-${g.id}.mp4`)));
async function trabajador() {
  for (let g; (g = cola.shift()); ) {
    const t0 = Date.now();
    try {
      const r = await renderizar(g, { dirSalida });
      console.log(`ok ${g.id} ${r.duracion.toFixed(1)}s (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
    } catch (e) {
      console.log(`FAIL ${g.id}: ${e.message}`);
    }
  }
}
await Promise.all(Array.from({ length: Number(n) }, trabajador));
