// Renderiza un guion a MP4 vertical: voz (Piper) → línea de tiempo → plantilla HTML animada
// capturada cuadro a cuadro con Playwright → ffmpeg (H.264 + AAC, 1080×1920, 30 fps, +faststart).
import { spawn } from 'node:child_process';
import { createWriteStream, existsSync } from 'node:fs';
import { mkdir, readFile, writeFile, rm, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { chromium } from 'playwright';
import { RAIZ, parsearVisual } from './guiones.mjs';

const CONFIG = JSON.parse(await readFile(join(RAIZ, 'config.json'), 'utf8'));
const DIR_EMOJI = join(RAIZ, 'assets', 'emoji3d');
const EMOJIS3D = existsSync(join(DIR_EMOJI, 'manifest.json'))
  ? Object.fromEntries(Object.entries(JSON.parse(await readFile(join(DIR_EMOJI, 'manifest.json'), 'utf8'))).map(([k, f]) => [k, 'file://' + join(DIR_EMOJI, f)]))
  : {};

/** Studio backdrops. Turquoise most of the time (the look of the channel), with some variety. */
export const PALETAS = [
  { bg1: '#5fe0d8', bg2: '#169aa0', acento: '#ffd84a', acento2: '#ff8a3d', tinta: '#0b3b44' },
  { bg1: '#6fd9f0', bg2: '#1c8fb8', acento: '#ffd84a', acento2: '#ff6b6b', tinta: '#0b3048' },
  { bg1: '#5fe0d8', bg2: '#169aa0', acento: '#ffd84a', acento2: '#ff8a3d', tinta: '#0b3b44' },
  { bg1: '#8be3b8', bg2: '#2a9c74', acento: '#fff35c', acento2: '#ff7a59', tinta: '#0c3a2a' },
  { bg1: '#5fe0d8', bg2: '#169aa0', acento: '#ffd84a', acento2: '#ff8a3d', tinta: '#0b3b44' },
  { bg1: '#f6c27a', bg2: '#d07c2c', acento: '#fff3a0', acento2: '#ff4f4f', tinta: '#4a2408' },
  { bg1: '#5fe0d8', bg2: '#169aa0', acento: '#ffd84a', acento2: '#ff8a3d', tinta: '#0b3b44' },
  { bg1: '#c0a8f5', bg2: '#7353c8', acento: '#ffe45c', acento2: '#5ce1ff', tinta: '#2a1650' },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function correr(cmd, args, { entrada } = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: [entrada ? 'pipe' : 'ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    p.stdout.on('data', (c) => (out += c));
    p.stderr.on('data', (c) => (err += c));
    p.on('error', reject);
    p.on('close', (code) => (code === 0 ? resolve(out) : reject(new Error(`${cmd} salió con ${code}: ${err.slice(-800)}`))));
    if (entrada) entrada(p);
  });
}

/** Downloads the Kokoro model files into voces/ if missing (cached in Actions). */
export async function asegurarVoz() {
  const dir = join(RAIZ, 'voces');
  await mkdir(dir, { recursive: true });
  for (const f of [CONFIG.voz.modelo, CONFIG.voz.voces]) {
    const destino = join(dir, f);
    if (existsSync(destino)) continue;
    const r = await fetch(CONFIG.voz.url + f);
    if (!r.ok) throw new Error(`could not download the voice model ${f}: HTTP ${r.status}`);
    await pipeline(Readable.fromWeb(r.body), createWriteStream(destino + '.part'));
    await rename(destino + '.part', destino);
  }
  return { modelo: join(dir, CONFIG.voz.modelo), voces: join(dir, CONFIG.voz.voces) };
}

/** What the voice reads aloud (captions show the original text). */
export function textoParaVoz(t) {
  return t
    .replace(/(\d),(?=\d{3}\b)/g, '$1')
    .replace(/(\d)\s*%/g, '$1 percent')
    .replace(/(\d)\s*°C/g, '$1 degrees Celsius')
    .replace(/(\d)\s*°F/g, '$1 degrees Fahrenheit')
    .replace(/(\d)\s*°/g, '$1 degrees')
    .replace(/(\d)\s*km\/h\b/g, '$1 kilometers per hour')
    .replace(/(\d)\s*mph\b/g, '$1 miles per hour')
    .replace(/(\d)\s*km\b/g, '$1 kilometers')
    .replace(/(\d)\s*kg\b/g, '$1 kilograms')
    .replace(/(\d)\s*cm\b/g, '$1 centimeters')
    .replace(/(\d)\s*mm\b/g, '$1 millimeters')
    .replace(/\bT\. rex\b/g, 'T rex')
    .replace(/[“”«»"]/g, '');
}

async function sintetizar(textos, dir, rutas, velocidad) {
  const pedido = join(dir, 'pedido-tts.json');
  const { voz, idioma } = CONFIG.voz;
  await writeFile(pedido, JSON.stringify({ ...rutas, voz, idioma, velocidad, textos: textos.map(textoParaVoz), dir }));
  const out = await correr(process.env.PYTHON || 'python3', [join(RAIZ, 'src', 'tts.py'), pedido]);
  return JSON.parse(out.trim().split('\n').pop()).duraciones;
}

const PAUSA = 0.22, INICIO = 0.12, COLA = 0.7;

/** Reparte las palabras de cada escena en el tiempo de su audio (proporcional a su largo). */
export function lineaDeTiempo(guion, duraciones) {
  let t = INICIO;
  const escenas = [], chunks = [];
  guion.escenas.forEach(([texto, visual], i) => {
    const d = duraciones[i];
    const ini = t, finAudio = t + d;
    const pals = texto.split(/\s+/).filter(Boolean);
    const pesos = pals.map((p) => p.replace(/[^\p{L}\p{N}]/gu, '').length + 2 + (/[.!?…]$/.test(p) ? 5 : /[,;:]$/.test(p) ? 3 : 0));
    const total = pesos.reduce((a, b) => a + b, 0);
    const util = Math.max(0.3, d - 0.18);
    let acc = ini + 0.06;
    const tiempos = pals.map((p, k) => { const w = { txt: p, ini: acc }; acc += (pesos[k] / total) * util; w.fin = acc; return w; });
    // Bloques de hasta 3 palabras, cortando en puntuación.
    let actual = [];
    const cerrar = () => { if (actual.length) chunks.push({ ini: actual[0].ini, palabras: actual }); actual = []; };
    for (const w of tiempos) { actual.push(w); if (actual.length >= 3 || /[.,!?;:…]$/.test(w.txt)) cerrar(); }
    cerrar();
    escenas.push({ ini, finAudio, ...parsearVisual(visual) });
    t = finAudio + PAUSA;
  });
  const duracion = escenas.at(-1).finAudio + COLA;
  escenas.forEach((e, i) => (e.fin = i + 1 < escenas.length ? escenas[i + 1].ini : duracion));
  chunks.forEach((c, i) => {
    const sig = chunks[i + 1]?.ini ?? duracion;
    c.fin = Math.min(sig, c.palabras.at(-1).fin + 0.9);
  });
  return { escenas, chunks, duracion };
}

function semillaDe(id) {
  let h = 2166136261;
  for (const ch of String(id)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

function htmlDe(datos) {
  const fuentes = join(RAIZ, 'assets', 'fuentes');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>
@font-face{font-family:'Montserrat';src:url('file://${fuentes}/Montserrat.ttf');font-weight:100 900;}
@font-face{font-family:'Emoji';src:url('file://${fuentes}/NotoColorEmoji.ttf');}
</style><link rel="stylesheet" href="file://${join(RAIZ, 'src', 'plantilla', 'estilos.css')}"></head><body>
<div id="fondo"></div><div id="camara"></div><div id="subs"></div><div id="marca"></div>
<script>window.__DATA=${JSON.stringify(datos).replace(/</g, '\\u003c')};</script>
<script src="file://${join(RAIZ, 'src', 'plantilla', 'runtime.js')}"></script></body></html>`;
}

/** Efecto "whoosh" y "pop" generados con ffmpeg (sin archivos de terceros, sin derechos). */
async function mezclarAudio(dir, guion, tl, nVoces) {
  const entradas = [], filtros = [];
  for (let i = 0; i < nVoces; i++) {
    entradas.push('-i', join(dir, `voz_${String(i).padStart(2, '0')}.wav`));
    filtros.push(`[${i}:a]aresample=44100,aformat=channel_layouts=stereo,adelay=${Math.round(tl.escenas[i].ini * 1000)}:all=1[v${i}]`);
  }
  // Un whoosh suave en cada cambio de escena (ruido rosa filtrado).
  const whooshes = tl.escenas.map((e, i) => {
    const idx = nVoces + i;
    entradas.push('-f', 'lavfi', '-t', '0.5', '-i', 'anoisesrc=c=pink:a=0.6:r=44100');
    const desde = Math.max(0, Math.round((e.ini - 0.18) * 1000));
    filtros.push(`[${idx}:a]highpass=f=500,lowpass=f=${i % 2 ? 2600 : 3400},afade=t=in:d=0.18,afade=t=out:st=0.2:d=0.3,volume=0.16,aformat=channel_layouts=stereo,adelay=${desde}:all=1[w${i}]`);
    return `[w${i}]`;
  });
  const voces = Array.from({ length: nVoces }, (_, i) => `[v${i}]`).join('');
  filtros.push(`${voces}${whooshes.join('')}amix=inputs=${nVoces + whooshes.length}:normalize=0:duration=longest,apad,atrim=0:${tl.duracion.toFixed(3)},loudnorm=I=-14:TP=-1.5:LRA=11,aresample=44100[a]`);
  const salida = join(dir, 'audio.wav');
  await correr('ffmpeg', ['-hide_banner', '-loglevel', 'error', ...entradas, '-filter_complex', filtros.join(';'), '-map', '[a]', '-ac', '2', '-y', salida]);
  return salida;
}

/**
 * Renderiza el guion. Devuelve { mp4, duracion }. dirTrabajo se borra al final salvo que
 * conservar sea true.
 */
export async function renderizar(guion, { dirSalida, conservar = false } = {}) {
  const v = CONFIG.video;
  const dir = join(dirSalida, `trabajo-${guion.id}`);
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  const rutas = await asegurarVoz();

  // 1) Voice. If it runs over the maximum, speed it up a little (up to velocidadMax).
  const textos = guion.escenas.map(([t]) => t);
  let vel = CONFIG.voz.velocidad, duraciones, tl;
  for (;;) {
    duraciones = await sintetizar(textos, dir, rutas, vel);
    tl = lineaDeTiempo(guion, duraciones);
    if (tl.duracion <= v.segundosMax - 0.3 || vel >= CONFIG.voz.velocidadMax) break;
    vel = Math.min(CONFIG.voz.velocidadMax, vel * (tl.duracion / (v.segundosMax - 1)));
  }
  if (tl.duracion > v.segundosMax) throw new Error(`el guion ${guion.id} dura ${tl.duracion.toFixed(1)} s, más que ${v.segundosMax}`);
  if (tl.duracion < v.segundosMin) tl.duracion = v.segundosMin; // se estira la cola
  tl.escenas.at(-1).fin = tl.duracion;

  const audio = await mezclarAudio(dir, guion, tl, textos.length);

  // 2) Cuadros.
  const n = Number(guion.id);
  const datos = {
    marca: CONFIG.marca, semilla: semillaDe(guion.id),
    paleta: PALETAS[n % PALETAS.length], emojis: EMOJIS3D,
    escenas: tl.escenas.map(({ ini, fin, tipo, args }) => ({ ini, fin, tipo, args })), chunks: tl.chunks,
  };
  const htmlPath = join(dir, 'video.html');
  await writeFile(htmlPath, htmlDe(datos));
  const videoMudo = join(dir, 'video.mp4');
  const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  try {
    const page = await browser.newPage({ viewport: { width: v.ancho, height: v.alto }, deviceScaleFactor: 1 });
    const errores = [];
    page.on('pageerror', (e) => errores.push(e.message));
    await page.goto('file://' + htmlPath, { waitUntil: 'load', timeout: 60_000 });
    await page.evaluate('document.fonts.ready');
    // Fuerza la carga de ambas fuentes antes del primer cuadro.
    await page.evaluate(`Promise.all([document.fonts.load("900 80px Montserrat"), document.fonts.load("80px Emoji", "😀")])`);
    if (errores.length) throw new Error('error en la plantilla: ' + errores.join('; '));
    const frames = Math.ceil(tl.duracion * v.fps);
    let stderr = '', pipeErr;
    const ff = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(v.fps), '-i', '-',
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', String(v.fps), '-y', videoMudo], { stdio: ['pipe', 'ignore', 'pipe'] });
    ff.stderr.on('data', (c) => (stderr += c));
    ff.stdin.on('error', (e) => (pipeErr = e));
    const fin = new Promise((res, rej) => { ff.on('error', rej); ff.on('close', (c) => (c === 0 ? res() : rej(new Error(`ffmpeg (video) salió con ${c}: ${stderr.slice(-500)}`)))); });
    for (let i = 0; i < frames; i++) {
      await page.evaluate(`window.__frame(${i / v.fps})`);
      const jpg = await page.screenshot({ type: 'jpeg', quality: 90 });
      if (pipeErr) throw pipeErr;
      if (!ff.stdin.write(jpg)) await new Promise((r) => ff.stdin.once('drain', r));
    }
    ff.stdin.end();
    await fin;
    if (errores.length) throw new Error('error en la plantilla: ' + errores.join('; '));
  } finally {
    await browser.close();
  }

  // 3) Video + audio.
  const mp4 = join(dirSalida, `reel-${guion.id}.mp4`);
  await correr('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', videoMudo, '-i', audio, '-map', '0:v', '-map', '1:a',
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-ar', '44100', '-shortest', '-movflags', '+faststart', '-y', mp4]);
  const dur = Number((await correr('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', mp4])).trim());
  if (!conservar) await rm(dir, { recursive: true, force: true });
  await sleep(0);
  return { mp4, duracion: dur, velocidad: vel };
}
