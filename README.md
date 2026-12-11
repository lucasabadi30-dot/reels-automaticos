# Reels automáticos

Publica **3 videos verticales por día** (Reels de Instagram y Shorts de YouTube) a las
**10:07, 15:07 y 21:07 (hora de Argentina)**, sin intervención y sin costo diario: no usa
Claude ni ninguna IA de video. Corre en GitHub Actions, aunque tu compu esté apagada.

- Lo que tenés que configurar (una sola vez): [`docs/CONFIGURACION.md`](docs/CONFIGURACION.md)
- Análisis del canal de referencia: [`docs/ANALISIS.md`](docs/ANALISIS.md)

## Cómo funciona cada corrida

1. Toma el **siguiente guion** sin usar del banco (`guiones/*.json`, en orden).
2. **Voz:** Piper (TTS libre) con voz argentina, corriendo dentro del job.
3. **Video:** una plantilla HTML animada (`src/plantilla/`) que Chromium (Playwright) captura
   cuadro a cuadro; ffmpeg arma un MP4 H.264 1080×1920, 30 fps, AAC, con `+faststart` y
   subtítulos quemados.
4. **Instagram:** contenedor `REELS` con subida reanudable (no necesita URL pública), espera
   `FINISHED` y publica.
5. **YouTube:** `videos.insert` con subida reanudable, `#Shorts` en el título, categoría
   Educación.
6. Hace un commit en `estado/` con el registro (`estado/registro.csv`: fecha, guion, ID y
   link del Reel y del Short, privacidad, error si hubo). El MP4 queda 3 días como artefacto
   de la corrida.

## Si algo falla

- Cada paso (render, Instagram, YouTube) se **reintenta una vez**. Si vuelve a fallar, se
  registra, ese video se saltea y el próximo horario sigue con el guion siguiente.
- Si el **mismo paso falla 3 días seguidos**, la corrida termina en rojo y GitHub te manda
  un mail.
- Cuando quedan **menos de 15 guiones**, se abre un issue en el repo (te llega por mail).
  Si se acaban del todo, la corrida termina en rojo.

## Cuando se acaban los guiones

Abrí un chat de Claude Code con este repo y pedile: *"Escribí 90 guiones nuevos para
`guiones/lote-07.json` en adelante, mismo formato y estilo, sin repetir temas de los
anteriores; validá con `npm run validar`."* Los ids siguen la numeración (097, 098…).

## Formato de un guion

```json
{"id":"001","tema":"cuerpo","titulo":"…","descripcion":"…","hashtags":["#curiosidades","#…"],
 "escenas":[["Frase que se narra.","numero|11|días sin dormir|😳"], …]}
```

Cada escena es una frase narrada + un visual `tipo|argumentos`:

| Tipo | Argumentos | Ejemplo |
| --- | --- | --- |
| `emoji` | emoji, animación (pop, shake, float, spin, zoom, fall, latido, rebote, temblor) | `emoji\|🐙\|float` |
| `par` | emoji A, emoji B, modo (vs, flecha, igual, mas) | `par\|🧊\|🔥\|vs` |
| `numero` | valor, unidad, emoji | `numero\|8.000\|litros\|🛢️` |
| `barra` | porcentaje (0–100), etiqueta, emoji | `barra\|20\|de la energía\|⚡` |
| `grupo` | emoji, cantidad (1–40) | `grupo\|🐜\|30` |
| `orbita` | centro, satélites… | `orbita\|🌍\|🛰️\|🌙` |
| `alerta` | emoji, texto | `alerta\|⚠️\|No lo intentes` |
| `reloj` | cantidad, unidad | `reloj\|3\|minutos` |
| `lupa` | emoji, detalle | `lupa\|👁️\|🌫️` |
| `texto` | frase en pantalla | `texto\|NO LO HAGAS` |
| `check` | emoji, si/no | `check\|🍬\|no` |
| `escala` | 2 a 5 emojis de chico a grande | `escala\|🐜\|🐕\|🐘` |
| `termometro` | valor, unidad | `termometro\|-40\|°C` |
| `camino` | 2 a 5 emojis en secuencia | `camino\|🌱\|🌳\|🪵` |

## Comandos

```bash
npm ci && pip install -r requirements.txt   # Node 22, Python 3, ffmpeg
npm run validar                              # revisa el banco de guiones
npm run preview -- 007                       # renderiza el guion 007 en salida/ (no publica)
```

A mano, desde GitHub: **Actions → Publicar reel → Run workflow** (podés forzar un guion,
elegir red o solo renderizar).

## Pausar o reactivar

El horario automático corre solo si existe el archivo `.github/publicacion-activa`.
Borralo para pausar; volvé a crearlo (vacío) para reactivar.

## Ajustes (`config.json`)

Velocidad de la voz (`voz.lengthScale`), límites de duración, aviso de guiones restantes,
versión de la API de Meta, privacidad y categoría de YouTube, y `marca` (texto chico al pie
del video; vacío por defecto).

## Licencias de lo que usa

- Tipografías: Montserrat y Noto Color Emoji (SIL Open Font License, en `assets/fuentes/`).
- Voz: Piper, modelo `es_AR-daniela-high`, entrenado con un dataset CC BY-SA 4.0. Por eso la
  descripción de YouTube incluye el crédito (`config.json → creditoVoz`).
- Efectos de sonido: generados por ffmpeg en cada render. No hay música ni audio de terceros.
