// Corrida de un horario: toma el siguiente guion, lo renderiza, lo publica en Instagram y
// YouTube, y deja estado + registro. No llama a ninguna IA: todo es código y APIs gratuitas.
//
// Variables opcionales: GUION=023 (forzar uno), SOLO_RENDER=1 (no publica ni consume),
// REDES=ambas|instagram|youtube.
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { RAIZ, cargarGuiones, validarGuion } from './guiones.mjs';
import { renderizar } from './render.mjs';
import { instagramConfigurado, publicarReel } from './instagram.mjs';
import { youtubeConfigurado, subirShort } from './youtube.mjs';

const CONFIG = JSON.parse(await readFile(join(RAIZ, 'config.json'), 'utf8'));
const DIR_ESTADO = join(RAIZ, 'estado');
const ARCH_ESTADO = join(DIR_ESTADO, 'estado.json');
const ARCH_REGISTRO = join(DIR_ESTADO, 'registro.csv');
const env = process.env;

const ahora = new Date();
const diaAR = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: CONFIG.zonaHoraria }).format(d);
const horaAR = new Intl.DateTimeFormat('es-AR', { timeZone: CONFIG.zonaHoraria, dateStyle: 'short', timeStyle: 'short' }).format(ahora);
const hoy = diaAR(ahora);
const ayer = diaAR(new Date(ahora.getTime() - 86_400_000));
const log = (...a) => console.log(`[${horaAR}]`, ...a);
// Nunca imprimir secretos, aunque aparezcan en un mensaje de error de una API.
const limpiar = (s) => [env.IG_ACCESS_TOKEN, env.YT_CLIENT_SECRET, env.YT_REFRESH_TOKEN].filter(Boolean)
  .reduce((t, sec) => t.split(sec).join('***'), String(s)).replace(/\s+/g, ' ').slice(0, 400);

async function conReintento(nombre, fn) {
  try {
    return await fn();
  } catch (e1) {
    log(`${nombre}: falló (${limpiar(e1.message)}). Reintento una vez en 30 s…`);
    await new Promise((r) => setTimeout(r, 30_000));
    return await fn();
  }
}

async function salidaGithub(clave, valor) {
  if (env.GITHUB_OUTPUT) await appendFile(env.GITHUB_OUTPUT, `${clave}=${String(valor).replace(/\n/g, ' ')}\n`);
}
async function resumenGithub(md) {
  if (env.GITHUB_STEP_SUMMARY) await appendFile(env.GITHUB_STEP_SUMMARY, md + '\n');
}

async function abrirIssue(titulo, cuerpo) {
  if (!env.GITHUB_TOKEN || !env.GITHUB_REPOSITORY) return log('(sin GITHUB_TOKEN: no abro issue)', titulo);
  const r = await fetch(`https://api.github.com/repos/${env.GITHUB_REPOSITORY}/issues`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.GITHUB_TOKEN}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: titulo, body: cuerpo, labels: ['aviso-automatico'] }),
  });
  log(r.ok ? `Issue abierto: ${titulo}` : `No pude abrir el issue (HTTP ${r.status})`);
}

function csv(campos) {
  return campos.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',') + '\n';
}

async function main() {
  await mkdir(DIR_ESTADO, { recursive: true });
  const estado = existsSync(ARCH_ESTADO)
    ? JSON.parse(await readFile(ARCH_ESTADO, 'utf8'))
    : { guiones: {}, fallas: {}, avisoGuiones: false };
  if (!existsSync(ARCH_REGISTRO))
    await writeFile(ARCH_REGISTRO, csv(['fecha_hora_AR', 'guion', 'titulo', 'resultado', 'instagram_id', 'instagram_link', 'youtube_id', 'youtube_link', 'youtube_privacidad', 'duracion_s', 'error']));

  const guiones = await cargarGuiones();
  const pendientes = guiones.filter((g) => !estado.guiones[g.id]);
  const soloRender = env.SOLO_RENDER === '1';
  const redes = env.REDES || 'ambas';
  const usarIG = redes !== 'youtube' && instagramConfigurado(env);
  const usarYT = redes !== 'instagram' && youtubeConfigurado(env);

  const g = env.GUION ? guiones.find((x) => x.id === env.GUION) : pendientes[0];
  if (!g) {
    log('No quedan guiones sin publicar.');
    await abrirIssue('Se acabaron los guiones', 'No quedan guiones en el banco: la publicación está frenada. Abrí un chat con Claude y pedile más guiones (ver README).');
    await salidaGithub('alerta', 'true');
    await salidaGithub('motivo', 'sin guiones');
    return;
  }
  const errVal = validarGuion(g);
  if (errVal.length) log(`Aviso: el guion ${g.id} tiene observaciones: ${errVal.join('; ')}`);

  const simulacro = soloRender || (!usarIG && !usarYT);
  if (!soloRender && simulacro) log('Ninguna red está configurada (faltan secretos): solo renderizo, sin consumir el guion.');
  log(`Guion ${g.id}: "${g.titulo}" (${pendientes.length} sin publicar en el banco)`);

  const dirSalida = join(RAIZ, 'salida');
  await mkdir(dirSalida, { recursive: true });
  const r = { ig: null, yt: null, errores: {} };
  let render;
  try {
    render = await conReintento('Render', () => renderizar(g, { dirSalida }));
    log(`Render listo: ${render.duracion.toFixed(1)} s`);
    await salidaGithub('mp4', render.mp4);
  } catch (e) {
    r.errores.render = limpiar(e.message);
    log('Render falló dos veces; salto este video.');
  }

  if (render && !simulacro) {
    if (usarIG) {
      const caption = `${g.titulo}\n\n${g.descripcion}\n\n${g.hashtags.join(' ')}`;
      try {
        r.ig = await conReintento('Instagram', () => publicarReel(render.mp4, caption, { apiVersion: CONFIG.instagram.apiVersion, compartirEnFeed: CONFIG.instagram.compartirEnFeed, env, log }));
        log(`Instagram OK: ${r.ig.permalink || r.ig.id}`);
      } catch (e) {
        r.errores.instagram = limpiar(e.message);
        log('Instagram falló dos veces; sigo.');
      }
    }
    if (usarYT) {
      const titulo = g.titulo.length <= 91 ? `${g.titulo} #Shorts` : g.titulo;
      const descripcion = `${g.descripcion}\n\n${g.hashtags.join(' ')} #Shorts${CONFIG.creditoVoz ? `\n\n${CONFIG.creditoVoz}` : ''}`;
      const tags = g.hashtags.map((h) => h.replace(/^#/, ''));
      try {
        r.yt = await conReintento('YouTube', () => subirShort(render.mp4, { titulo, descripcion, tags, categoria: CONFIG.youtube.categoria, privacidad: CONFIG.youtube.privacidad, env, log }));
        log(`YouTube OK: ${r.yt.url} (privacidad: ${r.yt.privacidad})`);
        if (r.yt.privacidad !== CONFIG.youtube.privacidad)
          log(`Nota: YouTube dejó el video en "${r.yt.privacidad}". Es la restricción de proyectos no auditados (ver README).`);
      } catch (e) {
        r.errores.youtube = limpiar(e.message);
        log('YouTube falló dos veces; sigo.');
      }
    }
  }

  // Rachas de fallas por paso (días seguidos con al menos una falla, contando en hora argentina).
  let alerta = false;
  const pasos = { render: true, instagram: usarIG && !simulacro && !!render, youtube: usarYT && !simulacro && !!render };
  for (const [paso, corrio] of Object.entries(pasos)) {
    if (!corrio) continue;
    const f = (estado.fallas[paso] ||= { ultimoDia: null, dias: 0 });
    if (r.errores[paso]) {
      if (f.ultimoDia !== hoy) f.dias = f.ultimoDia === ayer ? f.dias + 1 : 1;
      f.ultimoDia = hoy;
      if (f.dias >= CONFIG.diasSeguidosParaAlerta) alerta = true;
    } else {
      f.dias = 0;
      f.ultimoDia = null;
    }
  }

  const publicado = Boolean(r.ig || r.yt);
  const resultado = simulacro ? 'simulacro' : publicado ? (Object.keys(r.errores).length ? 'parcial' : 'publicado') : 'fallido';
  if (!simulacro) {
    // "fallido" también consume el guion: se salta y el próximo horario sigue con el siguiente.
    estado.guiones[g.id] = { estado: resultado, fecha: ahora.toISOString(), ig: r.ig, yt: r.yt, errores: r.errores };
  }
  const restantes = guiones.filter((x) => !estado.guiones[x.id]).length;
  if (restantes < CONFIG.avisoGuionesRestantes && !estado.avisoGuiones && !simulacro) {
    await abrirIssue(`Quedan ${restantes} guiones: pedí más`, `Quedan ${restantes} guiones sin publicar (≈ ${Math.floor(restantes / 3)} días). Abrí un chat con Claude en este repo y pedile un lote nuevo de guiones (ver "Cuando se acaban los guiones" en el README).`);
    estado.avisoGuiones = true;
  }
  if (restantes >= CONFIG.avisoGuionesRestantes) estado.avisoGuiones = false;
  estado.actualizado = ahora.toISOString();

  await writeFile(ARCH_ESTADO, JSON.stringify(estado, null, 2) + '\n');
  await appendFile(ARCH_REGISTRO, csv([horaAR, g.id, g.titulo, resultado, r.ig?.id, r.ig?.permalink, r.yt?.id, r.yt?.url, r.yt?.privacidad, render?.duracion?.toFixed(1),
    Object.entries(r.errores).map(([k, v]) => `${k}: ${v}`).join(' | ')]));

  const motivos = Object.entries(estado.fallas).filter(([, f]) => f.dias >= CONFIG.diasSeguidosParaAlerta).map(([k, f]) => `${k} falla hace ${f.dias} días`);
  await salidaGithub('alerta', String(alerta));
  await salidaGithub('motivo', motivos.join(', '));
  await salidaGithub('guion', g.id);
  await resumenGithub([
    `### Guion ${g.id}: ${g.titulo}`,
    `- Resultado: **${resultado}**`,
    `- Instagram: ${r.ig ? r.ig.permalink || r.ig.id : usarIG ? 'error' : 'no configurado'}`,
    `- YouTube: ${r.yt ? `${r.yt.url} (${r.yt.privacidad})` : usarYT ? 'error' : 'no configurado'}`,
    `- Guiones sin publicar: ${restantes}`,
    ...Object.entries(r.errores).map(([k, v]) => `- Error ${k}: \`${v}\``),
    alerta ? `\n**ALERTA:** ${motivos.join(', ')}` : '',
  ].join('\n'));
  log(`Resultado: ${resultado}. Quedan ${restantes} guiones.${alerta ? ' ALERTA: ' + motivos.join(', ') : ''}`);
}

main().catch(async (e) => {
  console.error('Error inesperado:', limpiar(e.stack || e.message));
  process.exitCode = 1;
});
