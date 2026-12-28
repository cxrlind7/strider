# Strider web (iPhone y cualquier navegador) — diseño

Fecha: 2026-12-27 · Estado: **aprobado** (2026-12-27), con botón "Conectar con Intervals" y tutorial iOS en la app y en GitHub Pages

## Intención

Que los compañeros de equipo con **iPhone y reloj Huawei** tengan Strider sin instalar nada: abren un enlace, ven su semana de TrainingPeaks con el mismo diseño y sus zonas, y mandan sus carreras al reloj. Compartir = mandar un enlace; actualizar = automático (GitHub Pages).

Por qué así (decidido con el dueño):
- iOS no deja que una app maneje a otra (no hay accesibilidad como en Android). Instalar una app nativa requiere Sideloadly/SideStore (renovar cada 7 días) o TestFlight (99 USD/año). Por ahora: **gratis y sin instalar**.
- El paso al reloj va por **Intervals.icu → Huawei Health**, probado con Watch Fit 4 + Huawei Health en iOS ([temari #2155](https://github.com/nukipratama/temari/issues/2155), oct 2026).
- **Opción A** (elegida): Strider se usa dentro de Safari. El marcador abre Strider en la misma pestaña con la semana ya cargada (2 toques). Se descartó el ícono en inicio (B) porque iOS separa su almacenamiento de Safari y obligaría a copiar/pegar.

## Metas
- Mismo `index.html` y `plan.js` que Android: mismo diseño, zonas configurables, semana, estados, detalle, tutorial.
- Leer la semana de TrainingPeaks con la sesión abierta en Safari, con un marcador que **nunca hay que cambiar**.
- Mandar las carreras a Intervals con los **ritmos exactos por zona**; cambios del coach se actualizan sin duplicar; entrenos borrados se borran.
- Funciona en cualquier navegador (iPhone, Android sin Huawei Health, PC).

## No metas
- Notificaciones o revisión automática en segundo plano (una página no puede).
- Mandar nado/bici (Huawei no acepta rutinas de esos; quedan como guía, igual que hoy).
- App nativa de iOS (quizá después: SideStore o TestFlight reutilizando este mismo código).
- Cambiar cómo funciona Strider Android.

## Anti-metas (sería un fracaso aunque "funcione")
- Que se vea distinto a Strider Android o duplicar la interfaz/lógica en otra copia.
- Guardar contraseñas de TrainingPeaks o mandar datos a un servidor nuestro.
- Que el marcador tenga que reinstalarse con cada versión.
- Romper la app de Android.

## Restricciones comprobadas (2026-12-27)
- `tpapi.trainingpeaks.com` solo acepta CORS desde `app.trainingpeaks.com` → la lectura de TP debe correr **en la página de TP** (marcador).
- `app.trainingpeaks.com` no manda Content-Security-Policy → el marcador puede cargar `tp.js` desde `cxrlind7.github.io`.
- Intervals acepta CORS desde `cxrlind7.github.io` y desde `app.trainingpeaks.com` → no hace falta servidor.
- Intervals → Huawei (temari, Watch Fit 4, iOS): llega sola la **próxima** carrera en minutos; editar el evento la actualiza sin duplicar; `Nx` funciona; rangos de ritmo funcionan; un ritmo único sale como banda de ancho cero; `intensity=rest` y pasos sin objetivo **se pierden**; `m` = minutos (usar `km`); pasarla al reloj es un toque manual en ⌚.
- Safari (ITP) borra el almacenamiento de un sitio sin interacción tras 7 días de uso de Safari. Con uso semanal no pasa; si pasa, se pierden clave de Intervals y zonas propias (vuelven las del coach).
- GitHub Pages hoy sirve `main:/docs` (modo legacy).

## Enfoques considerados
| Enfoque | Resultado |
|---|---|
| **Página web + marcador + Intervals (elegido)** | Gratis, sin instalar, actualización automática. Costo: actualizar la semana = abrir TP en Safari y tocar el marcador. |
| App iOS con Ayudante (XCUITest) que maneja Huawei Health | Igual que Android, pero Modo desarrollador, montar DDI tras cada reinicio, frágil; sin probar con Huawei Health iOS. Descartado. |
| App iOS (WKWebView) + Intervals por Sideloadly/SideStore | TP se revisa sola, pero renovar cada 7 días y PC una vez. Para después, opcional. |
| TestFlight + Intervals | Lo mejor para el usuario, 99 USD/año. Pospuesto por costo. |
| API oficial de Huawei (trainingplan) | Requiere app en AppGallery + ~6 semanas de revisión. Descartado. |
| Ícono en pantalla de inicio (opción B) | Almacenamiento separado de Safari → copiar/pegar. Descartado por el dueño. |

## Cómo funciona

```
Safari: app.trainingpeaks.com (sesión abierta) → marcador "Strider"
  └─ carga https://cxrlind7.github.io/strider/app/tp.js?<hora>
       └─ tp-fetch.js lee 1 semana atrás + 3 adelante (mismo código que Android)
       └─ navega a https://cxrlind7.github.io/strider/app/#tp=<semana comprimida>
Strider web (index.html + plan.js + web.js)
  └─ guarda la semana, la muestra, convierte con TUS zonas
  └─ "Mandar semana a Intervals" → POST events/bulk?upsert=true (external_id = strider-AAAA-MM-DD)
        └─ Intervals → Huawei Health: la próxima carrera, sola → el usuario toca ⌚
```

### Piezas
1. **`app/assets/tp-fetch.js` (nuevo, compartido).** El `FETCH_JS` de `MainActivity.java` pasa a este archivo como función `striderTp()` que devuelve la semana. Android lo lee de assets y lo evalúa (mismo resultado en `window.__tpres`); la web lo usa desde `tp.js`. Sin cambios en el formato de los datos.
2. **`app/assets/tp.js` (nuevo).** Lo que carga el marcador. Si no estás en `app.trainingpeaks.com`, te manda ahí. Si no hay sesión, muestra un aviso ("Inicia sesión y vuelve a tocar el marcador"). Si todo bien, comprime la semana (`CompressionStream`, base64url) y navega a Strider con `#tp=`.
3. **Marcador** (fijo para siempre): `javascript:` de una línea que inserta `<script src=".../tp.js?"+Date.now()>`.
4. **`app/assets/web.js` (nuevo).** Si no existe `window.Android` (navegador), define uno con los mismos métodos que usa `index.html` (`status`, `data`, `zones`, `setZones`, `settings`, `setSetting`, `send`, `sendMany`, `job`, `refresh`, `cleanup`, `haptic`, `openUrl`…), sobre `localStorage`. `send/sendMany` hablan con Intervals y actualizan el mismo objeto `job` que la interfaz ya sondea (progreso, error, reporte). Lee `#tp=` al cargar, lo guarda y limpia la URL. En Android no hace nada (ahí `Android` ya existe).
5. **`app/assets/plan.js` + `tests/plan.test.js`.** Nueva función `toIntervals(plan)` que toma la salida de `convert()` y escribe el texto de Intervals:
   - Cada paso con rango de ritmo absoluto `M:SS-M:SS/km Pace` de su zona (nunca ritmo único).
   - Calentamiento → `intensity=warmup`, Carrera → `active`, Relajación → `cooldown`, Caminata → `recovery`.
   - **PAUSA** → `recovery` con ritmo muy lento (p. ej. `10:00-15:00/km`) y su nombre; nunca `intensity=rest`.
   - Paso sin zona/ritmo → ritmo de la zona más lenta (que nunca quede sin objetivo).
   - Tiempo como `1h2m30s`; distancia siempre en `km` (`0.4km`), nunca `m`.
   - Series: `Nx` con sus pasos; serie de un solo paso → se escribe repetida (Huawei ignora la repetición).
   - Nombre = título de TP; descripción = una línea de resumen + los pasos.
6. **`app/assets/index.html`.** Ramas por plataforma (`st.web`), sin tocar lo común:
   - Bienvenida: en vez de "Iniciar sesión con TrainingPeaks" → "Agrega el marcador" (botón copiar + pasos para iPhone/Android/PC).
   - Tarjetas de arriba: en vez de accesibilidad/Huawei Health/idioma → "Conecta Intervals.icu" (pegar clave; pasos para conectar Huawei Health en Intervals).
   - Botones: "Mandar semana a Intervals" / "Mandar a Intervals"; aviso "Abre Huawei Health y toca ⌚" en la carrera de hoy/mañana.
   - "Actualizar": explica "abre TrainingPeaks en Safari y toca el marcador" (con enlace a TP).
   - Estados: Por pasar / En Intervals / Cambió; la próxima carrera marcada "Siguiente en Huawei".
   - Ajustes: sin hora de revisión, sin auto-pasar, sin actualizar app; con "Desconectar Intervals" y "Olvidar semana".
   - Tutorial: textos de la versión web.
7. **Estado "ya mandado" y "cambió".** Mismo modelo que Android (`sent`, `sentsig` por día; firma = título|descripción|estructura). La comparación se escribe en `web.js` (unas 20 líneas, espejo de `Sent.java`): **duplicación chica e inevitable** (Java corre sin la página en Android). Además, al mandar se relee de Intervals cada evento y se comparan pasos (si no coinciden → "Revisar").
8. **Borrados.** Si una carrera que se mandó ya no está en TP (de hoy en adelante), se borra en Intervals por su `external_id`. Nunca se tocan días pasados ni eventos que no creó Strider.
9. **Publicación: `.github/workflows/pages.yml` (nuevo).** Pages pasa de "legacy /docs" a "GitHub Actions": publica `docs/` (sin `docs/superpowers/`) + `app/assets/` en `/app`. Cada push a `main` actualiza la página. `docs/index.html` suma el botón "Para iPhone" → `/strider/app/`.
10. **`README.md`.** Sección "iPhone / navegador".
11. **"Conectar con Intervals" (OAuth, sin claves).** Strider se registra como app de Intervals (`intervals.icu/oauth/apply`, desde la cuenta del dueño; gratis, sin límite de usuarios; aprobación ~1–2 días) como **cliente público con PKCE (S256)**, scope `CALENDAR:WRITE` (+ `SETTINGS:READ` si hace falta leer el id). Redirect URI exacto: `https://cxrlind7.github.io/strider/app/`. El token se guarda en `localStorage`; "Desconectar" llama `DELETE /api/v1/disconnect-app`. Los tokens no caducan con refresh (no hay refresh tokens): si Intervals responde 401, Strider vuelve a mostrar el botón.
    - **Si el intercambio del código no permite CORS desde el navegador** (no confirmado), un mini servicio en Railway (~20 líneas, sin guardar nada) solo hace ese intercambio y devuelve el token a la página.
    - **Respaldo mientras se aprueba la app** (y para quien lo prefiera): pegar la clave de API en "Opciones avanzadas".
    - Una cuenta de Intervals por persona es obligatoria: cada cuenta se liga a una sola cuenta de Huawei (un reloj) y la API no puede crear cuentas.
12. **Tutorial para iPhone, en la app y en Pages (una sola fuente).** Pasos con capturas: abrir Strider en Safari, agregar el marcador (Compartir → Agregar marcador → editar el marcador y pegar el código), crear la cuenta de Intervals, conectar HUAWEI Health en Intervals (+ "Upload planned workouts"), "Conectar con Intervals" en Strider, y el uso semanal (TP → marcador → Mandar) y diario (Huawei Health → ⌚). El texto vive en un solo archivo (`app/assets/tutorial-web.js` o similar) que usan la bienvenida de la app y la sección "Para iPhone" de `docs/index.html`; las capturas se hacen con el modo demo. El tutorial interactivo actual (`startTour`) se reutiliza con los textos web.

## Lo que hace el usuario (una vez)
1. Abre `cxrlind7.github.io/strider/app` en Safari y sigue la bienvenida.
2. Agrega el marcador.
3. Crea su cuenta en Intervals.icu → Settings → Connections → HUAWEI Health → conecta su Huawei ID → activa "Upload planned workouts" (Strider da el enlace directo).
4. En Strider toca "Conectar con Intervals" → "Autorizar".

Cada semana (o cuando el coach cambie algo): TP en Safari → marcador → "Mandar semana a Intervals". Cada día de carrera: Huawei Health → ⌚.

## Criterio de "listo"
- En iPhone (Safari), `strider/app` se ve igual que Strider Android (bienvenida, semana, zonas, detalle).
- El marcador en TP trae la semana y abre Strider con ella.
- "Mandar semana a Intervals" crea los eventos; al releerlos de Intervals coinciden pasos y ritmos.
- Cambiar un entreno en TP y volver a traerlo lo actualiza sin duplicar; borrarlo lo borra.
- La próxima carrera llega a Huawei Health y al Watch Fit 4 del dueño con los rangos correctos (prueba en el Pixel).
- Android: `npm test` pasa y una pasada real en el Pixel después de mover `tp-fetch.js`.
- Un push a `main` publica la página sola.
- "Conectar con Intervals" funciona de punta a punta (o, mientras se aprueba la app, la clave en Opciones avanzadas).
- El tutorial para iPhone se ve en la bienvenida de Strider y en la página de GitHub Pages, con el mismo texto y capturas.

## Lo que queda al constructor
- Detalles exactos de la API de Intervals: si `athlete/0` sirve como "yo" con clave de API o hay que leer el id (`GET /api/v1/athlete/0` o pedirlo); endpoint exacto de borrado masivo por `external_id`.
- Ritmo exacto para PAUSA y caminatas (validarlo en la prueba con el reloj).
- Formato de compresión de `#tp=` (deflate-raw + base64url) y límite de tamaño (recortar campos si hace falta).
- Texto de la bienvenida y pasos del marcador por navegador.

## Riesgos
- Que Huawei cambie lo que acepta de Intervals (temari ya documentó lo actual).
- Safari borre el almacenamiento tras 7+ días sin abrir Strider → volver a pegar la clave.
- Que TrainingPeaks agregue una CSP que bloquee el script del marcador → plan B: marcador con el código completo dentro.
