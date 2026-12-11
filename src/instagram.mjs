// Publica un Reel con la API de Instagram (login de Facebook, graph.facebook.com).
// Flujo: contenedor REELS con upload_type=resumable → subida del MP4 a rupload.facebook.com
// (no hace falta una URL pública) → esperar status_code FINISHED → media_publish.
import { readFile, stat } from 'node:fs/promises';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function graph(url, { method = 'GET', token, params = {} } = {}) {
  const u = new URL(url);
  const body = new URLSearchParams(params);
  let r;
  if (method === 'GET') {
    for (const [k, v] of body) u.searchParams.set(k, v);
    r = await fetch(u, { headers: { Authorization: `Bearer ${token}` } });
  } else {
    r = await fetch(u, { method, headers: { Authorization: `Bearer ${token}` }, body });
  }
  const json = await r.json().catch(() => ({}));
  if (!r.ok || json.error) {
    const e = json.error || {};
    throw new Error(`Instagram ${method} ${u.pathname}: HTTP ${r.status} ${e.type || ''} ${e.code || ''} ${e.message || ''}`.trim());
  }
  return json;
}

export function instagramConfigurado(env = process.env) {
  return Boolean(env.IG_USER_ID && env.IG_ACCESS_TOKEN);
}

/** Devuelve { id, permalink }. */
export async function publicarReel(mp4, caption, { apiVersion, compartirEnFeed = true, env = process.env, log = console.log } = {}) {
  const token = env.IG_ACCESS_TOKEN, ig = env.IG_USER_ID;
  const base = `https://graph.facebook.com/${apiVersion}`;

  // Límite de publicaciones por API (rolling 24 h).
  try {
    const lim = await graph(`${base}/${ig}/content_publishing_limit`, { token, params: { fields: 'quota_usage,config' } });
    const d = lim.data?.[0];
    if (d) log(`Instagram: ${d.quota_usage}/${d.config?.quota_total ?? '?'} publicaciones usadas en 24 h`);
    if (d && d.config?.quota_total && d.quota_usage >= d.config.quota_total) throw new Error('Instagram: se alcanzó el límite de publicaciones de 24 h');
  } catch (e) {
    if (/límite/.test(e.message)) throw e;
    log(`Instagram: no pude leer el límite de publicación (${e.message}); sigo.`);
  }

  const cont = await graph(`${base}/${ig}/media`, {
    method: 'POST', token,
    params: { media_type: 'REELS', upload_type: 'resumable', caption, share_to_feed: String(compartirEnFeed) },
  });
  const id = cont.id;
  log(`Instagram: contenedor ${id} creado; subiendo el video…`);

  const bytes = await readFile(mp4);
  const { size } = await stat(mp4);
  const up = await fetch(`https://rupload.facebook.com/ig-api-upload/${apiVersion}/${id}`, {
    method: 'POST',
    headers: { Authorization: `OAuth ${token}`, offset: '0', file_size: String(size), 'Content-Type': 'application/octet-stream' },
    body: bytes,
  });
  const upJson = await up.json().catch(() => ({}));
  if (!up.ok || upJson.success === false || upJson.error)
    throw new Error(`Instagram subida: HTTP ${up.status} ${JSON.stringify(upJson).slice(0, 300)}`);

  // Esperar a que Instagram procese el video (hasta ~8 minutos).
  let estado = '';
  for (let i = 0; i < 48; i++) {
    await sleep(10_000);
    const s = await graph(`${base}/${id}`, { token, params: { fields: 'status_code,status' } });
    estado = s.status_code;
    if (estado === 'FINISHED') break;
    if (estado === 'ERROR' || estado === 'EXPIRED') throw new Error(`Instagram procesamiento: ${estado} ${s.status || ''}`);
  }
  if (estado !== 'FINISHED') throw new Error(`Instagram: el video no terminó de procesarse (último estado: ${estado})`);

  const pub = await graph(`${base}/${ig}/media_publish`, { method: 'POST', token, params: { creation_id: id } });
  let permalink = '';
  try {
    permalink = (await graph(`${base}/${pub.id}`, { token, params: { fields: 'permalink' } })).permalink || '';
  } catch {}
  return { id: pub.id, permalink };
}
