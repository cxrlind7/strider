# Strider

**Pasa a tu reloj Huawei los entrenos que tu coach te carga en TrainingPeaks, con tus ritmos por zona.**

Strider lee tu semana de TrainingPeaks, convierte cada paso (calentamiento, series, pausas, relajación) al ritmo de **tus** zonas y arma la rutina en Huawei Health por ti. Huawei Health la manda al reloj. Sin copiar nada a mano.

App para Android, gratis y de código abierto. **¿Tienes iPhone?** Usa [Strider web](#iphone-o-navegador) en Safari, sin instalar nada.

<p>
<img src="docs/semana.png" width="200" alt="Semana">
<img src="docs/detalle.png" width="200" alt="Detalle de un entreno">
<img src="docs/zonas.png" width="200" alt="Mis zonas">
<img src="docs/editor.png" width="200" alt="Editor de zonas">
</p>

## ¿Qué hace?

- **Semana de TrainingPeaks:** inicias sesión una sola vez dentro de la app. Después Strider revisa sola cada día, a la hora que elijas.
- **Tus ritmos:** cada paso llega al reloj con el rango de ritmo de su zona (por ejemplo «Z2 → 5:10–5:40/km»). Las zonas son 100 % configurables.
- **Un botón para toda la semana:** abre Huawei Health y arma cada rutina solo (unos 3 min por entreno). Al final borra las rutinas de días pasados.
- **Avisos de cambios:** si tu coach edita un entreno o cambias tus zonas, sale como **Cambió** y te avisa con una notificación.
- **Modo automático (opcional):** al desbloquear el teléfono, Strider pasa los cambios solo.
- **Solo correr o triatlón:** si solo corres, se ocultan natación y bici. Si haces triatlón, se ven como guía.
- **Tutorial** la primera vez (y cuando quieras, desde Ajustes).
- **Avisa de versiones nuevas:** revisa este repo y te lleva a la descarga.

> **Natación y bici no se pueden pasar al reloj.** Huawei Health solo acepta rutinas personalizadas de carrera. Strider te muestra esos entrenos para que te guíes, pero al reloj solo pasan carreras y caminatas.

## Requisitos

| Necesitas | Detalle |
|---|---|
| Teléfono Android 8 o más nuevo | Con el teléfono **en español** (Strider lee los botones de Huawei Health en español). |
| **Huawei Health en su última versión** | Actualízala antes de empezar: Huawei Health → **Yo → Buscar actualizaciones**. |
| **Strider en su última versión** | La app te avisa; también puedes ir a Ajustes → **Buscar actualización**. |
| Reloj o banda Huawei vinculado en Huawei Health | Watch Fit, Watch GT, Watch 4/5, Watch D, Band… cualquiera que acepte **rutinas de carrera personalizadas**. |
| Cuenta de TrainingPeaks | Gratis o Premium, con los entrenos de tu coach **estructurados** (con pasos). |

> Mantén **las dos apps actualizadas** (Strider y Huawei Health). Cuando Huawei cambia sus pantallas, sale una versión nueva de Strider que se adapta. Con versiones viejas puede fallar.

## Instalar

**Video paso a paso (2 min):** [ver / descargar el video](https://github.com/cxrlind7/strider/raw/main/docs/Strider-instalacion.mp4)

<a href="https://github.com/cxrlind7/strider/raw/main/docs/Strider-instalacion.mp4"><img src="docs/video.png" width="200" alt="Video: cómo instalar Strider"></a>

> **Importante:** Google Play Protect **bloquea** instalar desde el navegador apps que usan el permiso de accesibilidad («Se bloqueó la app para proteger tu dispositivo», sin opción de seguir). Strider lo necesita para tocar Huawei Health por ti. Por eso hay que apagar el análisis de Play Protect **solo mientras instalas** y prenderlo al terminar. El código completo está en este repo.

1. **Apaga Play Protect un momento:** abre **Play Store** → toca tu foto (arriba a la derecha) → **Play Protect** → ⚙ (arriba a la derecha) → apaga **«Analizar apps con Play Protect»** → **Desactivar**.
2. En el teléfono abre **[Releases](https://github.com/cxrlind7/strider/releases/latest)** y descarga **`Strider.apk`**. Chrome dirá «Es posible que el archivo sea dañino» (lo dice con cualquier APK): toca **Descargar de todos modos**.
3. Abre el archivo (notificación de descarga o app **Archivos → Descargas**) y toca **Instalar**. Si Android pide permiso para **instalar apps desconocidas** desde Chrome o Archivos, actívalo y vuelve.
4. **Vuelve a prender Play Protect:** Play Store → tu foto → Play Protect → ⚙ → prende **«Analizar apps con Play Protect»**. Strider sigue instalado.
5. Abre Strider. Después del logo sale la **bienvenida**:
   1. Toca **Iniciar sesión con TrainingPeaks** y entra con tu cuenta. Solo es la primera vez: la sesión queda guardada en el teléfono. Strider nunca guarda tu contraseña.
   2. Elige **Solo correr** o **Triatlón**.
   3. Mira el tutorial (1 minuto). Permite el **Bluetooth** (para ver si tu reloj está conectado) y las **notificaciones** (avisos de cambios).
   4. **Activa el permiso de accesibilidad.** Toca «Abrir accesibilidad» → **Strider** → actívalo. Con él, Strider toca Huawei Health por ti, y solo cuando le pides pasar un entreno.
      - Si sale **«A la app se le negó el acceso»** / **«Configuración restringida»** (normal en Android 13 o más nuevo): toca **Cerrar**, ve a Ajustes del teléfono → Apps → **Strider** → menú **⋮** (arriba a la derecha) → **Permitir configuración restringida** → pon tu huella o PIN. Luego vuelve a Accesibilidad → Strider → actívalo → **Permitir**.
      - El menú ⋮ **solo aparece después de intentar activar el permiso una vez**. Si no lo ves, primero intenta activarlo en Accesibilidad.
   5. **Revisa tus zonas:** ya vienen las del coach (AER · AEL · AEM · UAN · AEI · PAE). Ajusta los ritmos a tu nivel (ver abajo).

<p>
<img src="docs/perfil.png" width="200" alt="¿Qué entrenas?">
<img src="docs/tutorial.png" width="200" alt="Tutorial">
<img src="docs/ajustes.png" width="200" alt="Ajustes">
<img src="docs/corredor.png" width="200" alt="Modo solo correr">
</p>

## Uso diario

1. Toca **Actualizar desde TrainingPeaks** (o espera la revisión diaria).
2. Revisa la semana. Cada entreno dice **Por pasar**, **En el reloj** o **Cambió**.
3. Toca **Pasar N carreras al reloj**. **No toques el teléfono** mientras Strider trabaja en Huawei Health (~3 min por entreno).
4. Listo: la rutina queda en Huawei Health y llega al reloj, entre tus rutinas de carrera. Su nombre empieza con la fecha, por ejemplo «05/01 Series».

En **Ajustes** eliges:
- La hora de la revisión diaria.
- Qué hacer cuando hay cambios:
  - **Avisarme:** te llega una notificación con el botón «Pasar al reloj».
  - **Pasarlos solo:** al desbloquear el teléfono, Strider espera 10 s (puedes cancelar) y los pasa.

## Zonas de ritmo

En **Mis zonas** cada zona tiene:

- **Nombre:** como lo escribe tu coach en los pasos de TrainingPeaks (`Z2`, `AEL`, `FONDO`…).
- **Ritmo rápido–lento** (min/km): lo que llega al reloj.
- **Otros nombres** (opcional): sinónimos que usa tu coach (`VO2`, `SPRINT`, `RODAJE`…).
- **% del umbral** (opcional): para los pasos que no dicen zona, se usa el % que puso el coach en TrainingPeaks.
- **Color.**

Cómo elige Strider la zona de cada paso:
1. Si el paso nombra una zona (o uno de sus otros nombres), usa esa.
2. Si no, usa el % del umbral que puso el coach.
3. En calentamiento y relajación gana la zona más suave entre el nombre y el %.
4. **PAUSA** va sin ritmo (descanso total). **Trote** y **recuperación** van en la zona que digan o en la más lenta.
5. Antes y después de los **progresivos** se agrega 1 min de pausa total. Las pausas entre progresivos son las que puso el coach.

Para empezar rápido hay plantillas que se calculan con tu **ritmo umbral** (el que aguantas ~1 hora):
- **Z1 a Z5.**
- **AER · AEL · AEM · UAN · AEI · PAE.**

Después cambias nombres y ritmos como quieras. Con **Ritmo exacto del %**, los pasos sin zona usan el % exacto de tu umbral en lugar del rango de la zona.

## Actualizar

- **Strider:** cuando hay versión nueva, aparece una tarjeta **«Nueva versión»** → **Descargar versión nueva**. Se abre la descarga; toca el archivo y luego **Actualizar**. Las actualizaciones normalmente **no** necesitan apagar Play Protect; si sale «Se recomienda analizar la app», toca **Más detalles → Instalar de todos modos**. Se conservan tus zonas, tu sesión y tu historial. También: Ajustes → **Buscar actualización**, o descarga el APK de [Releases](https://github.com/cxrlind7/strider/releases/latest) e instálalo encima.
- **Huawei Health:** Huawei Health → **Yo → Buscar actualizaciones**.

## Problemas frecuentes

| Pasa esto | Haz esto |
|---|---|
| Dice **«Falta permiso»**, o **«Vuelve a prender el permiso»** después de actualizar | Accesibilidad → Strider → **apágalo y préndelo**. Android a veces lo deja dormido al actualizar una app. |
| **«Configuración restringida»** al activar el permiso | Ajustes del teléfono → Apps → Strider → ⋮ → **Permitir configuración restringida**. |
| **«Tu sesión de TrainingPeaks venció»** | Abre Strider → Actualizar → vuelve a iniciar sesión. |
| **«No apareció…»** al pasar un entreno | 1) Actualiza Huawei Health y Strider a la última versión. 2) No toques el teléfono mientras pasa. 3) Toca **Reintentar**. Si sigue fallando, abre un [issue](https://github.com/cxrlind7/strider/issues) con el texto de «Detalles». |
| La rutina no llega al reloj | Revisa que el reloj esté conectado por Bluetooth a Huawei Health. La rutina queda guardada y se manda al conectarse. |
| Play Protect dice **«Se bloqueó la app para proteger tu dispositivo»** o **«Se bloqueó la app dañina»** | Sigue el paso 1 de [Instalar](#instalar): apaga «Analizar apps con Play Protect», instala y vuelve a prenderlo. |
| No aparece natación ni bici | Estás en **Solo correr**. Cámbialo en Ajustes → Qué entrenas. |

## iPhone o navegador

En iPhone (o cualquier navegador) Strider se usa en Safari: **[cxrlind7.github.io/strider/app](https://cxrlind7.github.io/strider/app/)**. No se instala nada y se actualiza solo. Como una página web no puede manejar Huawei Health, las carreras pasan por **Intervals.icu** (gratis), que las manda a Huawei Health:

```
TrainingPeaks (Safari) ──marcador «Strider»──► Strider web ──► Intervals.icu ──► Huawei Health ──► reloj
```

1. **Una vez:** agrega el marcador «Strider» (la app te da el botón para copiarlo), crea tu cuenta de Intervals.icu, conecta ahí **HUAWEI Health** y activa **Cargar entrenamientos planificados**, y toca **Conectar con Intervals** en Strider.
2. **Cada semana:** abre TrainingPeaks en Safari, toca el marcador y luego **Mandar a Intervals**. Si el coach cambia algo, repite: se actualiza solo lo que cambió.
3. **Cada día de carrera:** Intervals manda tu **próxima** carrera a Huawei Health; ábrela y toca el reloj.
4. **Recordatorios (opcional):** en Strider toca **Recordarme cada domingo** y **Avisarme en días de carrera**; tu iPhone los agrega a Calendario y te avisa solo. La hora de los avisos de carrera se cambia en Ajustes → Recordatorios (6:00 si no eliges).

Diferencias con la app de Android: Intervals pasa a Huawei una carrera a la vez (la siguiente), no hay revisión automática (una página no puede correr sola; en su lugar hay recordatorios de Calendario), y la semana se trae con el marcador. La guía completa está en la app y en la [página](https://cxrlind7.github.io/strider/#iphone).

## Privacidad

- **Tu contraseña:** Strider no la ve ni la guarda. Inicias sesión en la página oficial de TrainingPeaks, abierta dentro de la app, y la sesión queda en el teléfono.
- **Tus datos:** entrenos, zonas e historial se quedan en tu teléfono. No hay servidores de Strider.
- **Conexiones:** Strider solo se conecta a TrainingPeaks (tu semana) y a GitHub (para saber si hay versión nueva).
- **Accesibilidad:** solo actúa dentro de Huawei Health y solo cuando le pides pasar o limpiar entrenos.
- **Strider web:** tu semana, zonas y la conexión con Intervals se guardan en tu navegador. Solo habla con TrainingPeaks (desde su propia página, con tu sesión) e Intervals.icu (para mandar tus carreras).

Strider no está afiliado a Huawei ni a TrainingPeaks. Las marcas son de sus dueños.

---

## Para desarrolladores

```
app/
  AndroidManifest.xml
  build.ps1            compila sin Gradle (aapt2 + javac + d8 + apksigner)
  assets/index.html    interfaz (WebView)
  assets/plan.js       conversión TrainingPeaks → rutina y → texto de Intervals (se prueba con node)
  assets/tp-fetch.js   lee la semana de TrainingPeaks (la usan Android y el marcador web)
  assets/web.js        versión web: el mismo "Android" de la interfaz, con Intervals y localStorage
  assets/intervals.js  cliente de Intervals.icu (eventos, conexión con PKCE)
  assets/tp.js         lo que carga el marcador «Strider»
  assets/tutorial-web.js  guía para iPhone (la usan la app y la página)
  src/com/tpreloj/     Java: servicio de accesibilidad, revisión diaria, actualizaciones
tests/*.test.js        pruebas con node
tests/e2e/             pruebas de la versión web en WebKit (Safari) con pantalla de iPhone (Playwright)
docs/                  página de GitHub; .github/workflows/pages.yml la publica con app/assets en /app
release.ps1            nueva versión: sube el número, compila y publica en GitHub Releases
```

- **Pruebas:** `npm test` (Node 22) y `npm run e2e` (la primera vez: `npm ci && npx playwright install webkit`). Corren solas en cada push (GitHub Actions).
- **Registro en Intervals:** Strider es la app OAuth **2967** (cuenta jueves0111), con regreso a `https://cxrlind7.github.io/strider/app/`. Es una sola y no se cambia: los permisos de los atletas van ligados a ese número. Al aprobarla, `OAUTH_ON = true` en `app/assets/intervals.js` y `IPHONE_LISTO = true` en `docs/index.html`.
- **Intervals.icu:** eventos en `POST /api/v1/athlete/0/events/bulk?upsert=true` con `external_id = strider-AAAA-MM-DD`; Huawei pierde los pasos sin objetivo y `intensity=rest`, y `m` son minutos (la distancia va en km).
- **Compilar:** `pwsh -File app/build.ps1`. Requiere Android SDK (build-tools 33.0.2, platform android-33), JDK 17 y Python. La primera vez crea una llave de firma local.
- **Publicar:** `pwsh -File release.ps1 -Version 2.1 -Notes "Qué cambió"`.

**La llave de firma no está en el repo.** Las actualizaciones solo se instalan encima de una versión firmada con la misma llave. Si compilas tu propia versión, tendrás que desinstalar la oficial primero.

Licencia: [MIT](LICENSE).
