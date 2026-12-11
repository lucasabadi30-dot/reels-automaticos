// Banco de guiones: carga, parseo del mini-lenguaje visual y validación.
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

export const RAIZ = new URL('..', import.meta.url).pathname;
export const DIR_GUIONES = join(RAIZ, 'guiones');

/**
 * Tipos de visual: nombre → [mínimo de argumentos, máximo]. El visual se escribe
 * "tipo|arg1|arg2", por ejemplo "numero|11|días|😴" o "par|🧊|🔥|vs".
 */
export const TIPOS = {
  emoji: [1, 2], // E | animación (pop, shake, float, spin, zoom, fall, latido, rebote, temblor)
  par: [2, 3], // A | B | modo (vs, flecha, igual, mas)
  numero: [1, 3], // valor | unidad | E
  barra: [1, 3], // porcentaje | etiqueta | E
  grupo: [2, 2], // E | cantidad (1–40)
  orbita: [2, 4], // centro | satélites…
  alerta: [2, 2], // E | TEXTO
  reloj: [2, 2], // cantidad | unidad
  lupa: [2, 2], // E | detalle
  texto: [1, 1], // PALABRAS
  check: [2, 2], // E | si/no
  escala: [2, 5], // E1 | E2 | … (de chico a grande)
  termometro: [2, 2], // valor | unidad
  camino: [2, 5], // E1 → E2 → …
};

export const ANIMACIONES = ['pop', 'shake', 'float', 'spin', 'zoom', 'fall', 'latido', 'rebote', 'temblor'];

export function parsearVisual(s) {
  const partes = String(s).split('|').map((p) => p.trim());
  const tipo = partes.shift();
  if (!(tipo in TIPOS)) throw new Error(`tipo de visual desconocido: "${tipo}"`);
  const [min, max] = TIPOS[tipo];
  if (partes.length < min || partes.length > max)
    throw new Error(`"${tipo}" lleva entre ${min} y ${max} argumentos, tiene ${partes.length}`);
  if (partes.some((p) => p === '')) throw new Error(`argumento vacío en "${s}"`);
  if (tipo === 'emoji' && partes[1] && !ANIMACIONES.includes(partes[1]))
    throw new Error(`animación desconocida: ${partes[1]}`);
  if (tipo === 'par' && partes[2] && !['vs', 'flecha', 'igual', 'mas'].includes(partes[2]))
    throw new Error(`modo de "par" desconocido: ${partes[2]}`);
  if (tipo === 'grupo') {
    const n = Number(partes[1]);
    if (!Number.isInteger(n) || n < 1 || n > 40) throw new Error('grupo: cantidad entre 1 y 40');
  }
  if (tipo === 'barra') {
    const n = Number(partes[0]);
    if (!(n >= 0 && n <= 100)) throw new Error('barra: porcentaje entre 0 y 100');
  }
  if (tipo === 'check' && !['si', 'no'].includes(partes[1])) throw new Error('check: si o no');
  return { tipo, args: partes };
}

/** Narrated words → estimated seconds (Kokoro am_michael at speed 1.15 reads ~2.65 words per second). */
export function duracionEstimada(g) {
  const palabras = g.escenas.reduce((n, [t]) => n + t.split(/\s+/).filter(Boolean).length, 0);
  return palabras / 2.65 + g.escenas.length * 0.22 + 0.8;
}

export function validarGuion(g) {
  const errores = [];
  if (!/^\d{3,}$/.test(g.id ?? '')) errores.push('id inválido');
  if (!g.titulo || g.titulo.length > 90) errores.push('título vacío o de más de 90 caracteres');
  if (!g.descripcion) errores.push('falta descripción');
  if (!Array.isArray(g.hashtags) || g.hashtags.length < 2) errores.push('faltan hashtags');
  if (!Array.isArray(g.escenas) || g.escenas.length < 4 || g.escenas.length > 12)
    errores.push('entre 4 y 12 escenas');
  else
    g.escenas.forEach(([texto, visual], i) => {
      if (!texto || texto.length > 220) errores.push(`escena ${i + 1}: texto vacío o largo`);
      try {
        parsearVisual(visual);
      } catch (e) {
        errores.push(`escena ${i + 1}: ${e.message}`);
      }
    });
  if (!errores.length) {
    const d = duracionEstimada(g);
    if (d < 16 || d > 43) errores.push(`duración estimada ${d.toFixed(1)} s (debe quedar entre 16 y 43)`);
  }
  return errores;
}

/** Todos los guiones, en el orden en que se publican (archivo por nombre, y orden dentro). */
export async function cargarGuiones() {
  const archivos = (await readdir(DIR_GUIONES)).filter((f) => f.endsWith('.json')).sort();
  const todos = [];
  for (const f of archivos) {
    const lote = JSON.parse(await readFile(join(DIR_GUIONES, f), 'utf8'));
    for (const g of lote) todos.push({ ...g, archivo: f });
  }
  return todos;
}
