# Lo que tenés que hacer vos (una sola vez)

Son tres bloques: Instagram, YouTube y GitHub. Las claves **nunca** van al chat: van como
secretos del repo en GitHub (paso C). Calculá entre 45 y 90 minutos en total.

> Las pantallas de Meta y Google cambian seguido de nombre. Si algún botón no está
> exactamente así, buscá el equivalente: el objetivo de cada paso está escrito en negrita.

---

## A. Instagram (API de Meta, con login de Facebook)

Usamos la subida "reanudable" de Instagram: el MP4 se manda directo a Meta, sin necesitar una
URL pública (un repo privado no puede dar una). Esa modalidad solo existe con login de
Facebook, así que hace falta una Página de Facebook vinculada.

1. **Cuenta de Instagram profesional.** En la app: Configuración → Tipo de cuenta y
   herramientas → Cambiar a cuenta profesional → elegí *Creador* o *Empresa*.
2. **Página de Facebook vinculada a esa cuenta.** Si no tenés una, creá una en
   <https://www.facebook.com/pages/create>. Después, desde Instagram: Editar perfil →
   Página → Conectar (o desde la Página: Configuración → Cuentas vinculadas → Instagram).
3. **Portfolio comercial (Business Manager).** Entrá a <https://business.facebook.com/> y
   creá uno si no tenés. En Configuración → Cuentas → Páginas, agregá la Página; en
   Cuentas de Instagram, agregá la cuenta.
4. **App de Meta.** En <https://developers.facebook.com/apps> → Crear app → tipo
   *Business* (o el caso de uso "Otro" → *Business*) → asociala a tu portfolio.
   Dentro de la app, agregá el producto **Instagram** → *API setup with Facebook login*.
   La app puede quedar en modo desarrollo: vamos a publicar solo en tu propia cuenta.
5. **Usuario del sistema con token que no vence.** En
   <https://business.facebook.com/settings/system-users>:
   1. *Agregar* → nombre `publicador-reels`, rol **Administrador**.
   2. *Asignar activos*: la **Página** (control total), la **cuenta de Instagram** (control
      total) y la **app** del paso 4.
   3. *Generar token* → elegí la app → vencimiento **Nunca** → marcá estos permisos:
      `instagram_basic`, `instagram_content_publish`, `pages_show_list`,
      `pages_read_engagement`, `business_management`.
   4. Copiá el token (no lo pegues en ningún chat): es el secreto `IG_ACCESS_TOKEN`.
   Si algún permiso no aparece en la lista, en la app andá a *Casos de uso* (o *Permisos y
   funciones*) y agregalo: el acceso estándar alcanza para publicar en una cuenta de tu propio
   portfolio.
6. **ID de tu cuenta de Instagram.** En el Explorador de la Graph API
   (<https://developers.facebook.com/tools/explorer>) pegá el token en "Access Token" y
   consultá `GET me/accounts?fields=name,instagram_business_account{id,username}`.
   El número que aparece en `instagram_business_account.id` es el secreto `IG_USER_ID`.

Límite de Meta: 50 publicaciones por API cada 24 h por cuenta. Usamos 3.

## B. YouTube (Data API v3)

1. **Proyecto de Google Cloud.** En <https://console.cloud.google.com/projectcreate> creá un
   proyecto llamado `reels-automaticos`.
2. **Activar la API.** En <https://console.cloud.google.com/apis/library/youtube.googleapis.com>
   → *Habilitar*.
3. **Pantalla de consentimiento.** En <https://console.cloud.google.com/auth/overview>
   (Google Auth Platform) → *Comenzar*: tipo **Externo**, nombre `reels-automaticos`, tu
   mail de soporte y de contacto. En *Público* (Audience) agregá tu Gmail como usuario de
   prueba y después tocá **Publicar app** para pasarla a *En producción*.
   **Importante:** si queda en *Prueba*, el refresh token vence a los 7 días y la
   publicación se corta sola. En producción sin verificar, Google muestra una advertencia
   al autorizar ("Google no verificó esta app"): tocá *Configuración avanzada → Ir a
   reels-automaticos*. Es tu propia app; no hace falta verificarla para uso propio.
4. **Credenciales OAuth.** En <https://console.cloud.google.com/auth/clients> → *Crear
   cliente* → tipo **Aplicación web** → en *URI de redireccionamiento autorizados* agregá
   exactamente `https://developers.google.com/oauthplayground`. Guardá el **ID de
   cliente** (`YT_CLIENT_ID`) y el **secreto** (`YT_CLIENT_SECRET`).
5. **Refresh token (una sola vez).** En <https://developers.google.com/oauthplayground>:
   1. Engranaje ⚙️ arriba a la derecha → tildá *Use your own OAuth credentials* → pegá el
      ID y el secreto del paso 4.
   2. En "Step 1", en el cuadro de abajo escribí estos dos scopes separados por un espacio:
      `https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly`
      → *Authorize APIs*.
   3. Elegí la cuenta **y el canal** donde se van a publicar los Shorts (si tenés varios
      canales, elegí el correcto en esa pantalla) → aceptá.
   4. "Step 2" → *Exchange authorization code for tokens* → copiá el **Refresh token**:
      es el secreto `YT_REFRESH_TOKEN`.

**Restricción que aplica (aviso de entrada):** según la documentación de `videos.insert`,
los videos subidos por la API desde proyectos creados después del 28/07/2020 que **no
pasaron la auditoría** quedan bloqueados en **privado**. O sea: hasta que te aprueben, los
Shorts van a subir en privado (el registro lo anota). Mientras tanto podés pasarlos a
público a mano en YouTube Studio.

Para la auditoría, completá el formulario *YouTube API Services – Audit and Quota Extension*
(<https://support.google.com/youtube/contact/yt_api_form>). Piden: qué hace la app (sube
videos propios al canal propio), capturas o un video del flujo, y que cumplas los Términos y
las Políticas para Desarrolladores de las APIs de YouTube. Suele tardar semanas.

Cuota: el proyecto tiene 10.000 unidades por día. La página de `videos.insert` dice 100
unidades por subida, y la calculadora vieja dice 1.600. Con 3 subidas por día son 300 o
4.800 unidades (más 3 para leer el estado): entra con margen en los dos casos.

## C. GitHub: cargar los secretos

En <https://github.com/lucasabadi30-dot/reels-automaticos/settings/secrets/actions> →
*New repository secret*, uno por cada fila:

| Nombre | De dónde sale |
| --- | --- |
| `IG_USER_ID` | Paso A.6 |
| `IG_ACCESS_TOKEN` | Paso A.5 |
| `YT_CLIENT_ID` | Paso B.4 |
| `YT_CLIENT_SECRET` | Paso B.4 |
| `YT_REFRESH_TOKEN` | Paso B.5 |

Cuando estén los cinco, avisale a Claude ("ya cargué los secretos"): hace la publicación de
prueba en las dos redes, te pasa los links y activa el horario automático.

Si no podés volver a ese chat, podés hacerlo vos: en la pestaña **Actions** → *Publicar
reel* → *Run workflow* (publica el siguiente guion). Si salió bien, creá en el repo un
archivo vacío `.github/publicacion-activa` (Add file → Create new file) y desde ahí corre
solo.
