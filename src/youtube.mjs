// Sube un Short con YouTube Data API v3 (videos.insert, subida reanudable) usando OAuth 2.0
// con un refresh token guardado como secreto.
import { readFile, stat } from 'node:fs/promises';

export function youtubeConfigurado(env = process.env) {
  return Boolean(env.YT_CLIENT_ID && env.YT_CLIENT_SECRET && env.YT_REFRESH_TOKEN);
}

async function accessToken(env) {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.YT_CLIENT_ID, client_secret: env.YT_CLIENT_SECRET,
      refresh_token: env.YT_REFRESH_TOKEN, grant_type: 'refresh_token',
    }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error(`YouTube OAuth: HTTP ${r.status} ${j.error || ''} ${j.error_description || ''}`.trim());
  return j.access_token;
}

/** Devuelve { id, url, privacidad } — privacidad es la que YouTube dejó realmente. */
export async function subirShort(mp4, { titulo, descripcion, tags = [], categoria = '27', privacidad = 'public', env = process.env, log = console.log }) {
  const token = await accessToken(env);
  const { size } = await stat(mp4);
  const meta = {
    snippet: { title: titulo.slice(0, 100), description: descripcion.slice(0, 4900), tags: tags.slice(0, 15), categoryId: categoria, defaultLanguage: 'es', defaultAudioLanguage: 'es' },
    status: { privacyStatus: privacidad, selfDeclaredMadeForKids: false, embeddable: true },
  };
  const ini = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`, 'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Length': String(size), 'X-Upload-Content-Type': 'video/mp4',
    },
    body: JSON.stringify(meta),
  });
  if (!ini.ok) throw new Error(`YouTube (inicio de subida): HTTP ${ini.status} ${(await ini.text()).slice(0, 400)}`);
  const sesion = ini.headers.get('location');
  if (!sesion) throw new Error('YouTube no devolvió la URL de la sesión de subida');
  log('YouTube: subiendo el video…');
  const put = await fetch(sesion, { method: 'PUT', headers: { 'Content-Type': 'video/mp4', 'Content-Length': String(size) }, body: await readFile(mp4) });
  const j = await put.json().catch(() => ({}));
  if (!put.ok || !j.id) throw new Error(`YouTube (subida): HTTP ${put.status} ${JSON.stringify(j).slice(0, 400)}`);

  // Leer el estado real: los proyectos no auditados quedan bloqueados en privado.
  let priv = j.status?.privacyStatus || privacidad;
  try {
    const r = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=status&id=${j.id}`, { headers: { Authorization: `Bearer ${token}` } });
    const s = await r.json();
    priv = s.items?.[0]?.status?.privacyStatus || priv;
  } catch {}
  return { id: j.id, url: `https://youtube.com/shorts/${j.id}`, privacidad: priv };
}
