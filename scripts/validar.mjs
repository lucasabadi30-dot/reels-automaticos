// Revisa el banco de guiones: formato, duración estimada, ids y títulos únicos, variedad.
import { cargarGuiones, validarGuion, duracionEstimada, parsearVisual } from '../src/guiones.mjs';

const guiones = await cargarGuiones();
let mal = 0;
const ids = new Set(), titulos = new Set(), temas = {}, tipos = {};
for (const g of guiones) {
  const errores = validarGuion(g);
  if (ids.has(g.id)) errores.push('id repetido');
  if (titulos.has(g.titulo.toLowerCase())) errores.push('título repetido');
  ids.add(g.id); titulos.add(g.titulo.toLowerCase());
  temas[g.tema] = (temas[g.tema] || 0) + 1;
  for (const [, v] of g.escenas) { try { const t = parsearVisual(v).tipo; tipos[t] = (tipos[t] || 0) + 1; } catch {} }
  if (errores.length) { mal++; console.log(`✗ ${g.id} (${g.archivo}): ${errores.join('; ')}`); }
}
const dur = guiones.map(duracionEstimada);
console.log(`\n${guiones.length} guiones, ${mal} con errores. Duración estimada: ${Math.min(...dur).toFixed(0)}–${Math.max(...dur).toFixed(0)} s (promedio ${(dur.reduce((a, b) => a + b, 0) / dur.length).toFixed(0)} s).`);
console.log('Temas:', temas);
console.log('Visuales:', tipos);
process.exitCode = mal ? 1 : 0;
