# Strider web (iPhone) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Strider usable from Safari/any browser at `cxrlind7.github.io/strider/app/`: the TrainingPeaks week arrives through a fixed bookmarklet, and runs go to Intervals.icu, which forwards them to Huawei Health.

**Architecture:** The same `app/assets/index.html` and `plan.js` run in the browser. A new `web.js` defines a browser `window.Android` with the same methods the UI already calls, backed by `localStorage` and a new `intervals.js` client (OAuth PKCE or API key). TP reading moves from a Java string into `tp-fetch.js`, shared by Android and the bookmarklet loader `tp.js`. GitHub Pages is built by an Actions workflow that publishes `docs/` plus `app/assets/` under `/app`.

**Tech Stack:** Vanilla JS (no build step), `node --test`, Java (Android, untouched behaviour), GitHub Actions Pages, Intervals.icu REST + OAuth (PKCE S256).

**Spec:** `docs/superpowers/specs/2026-12-27-strider-web-iphone-design.md`

## Global Constraints
- Same look as Strider Android: reuse `index.html`/`plan.js`; no second copy of UI or conversion logic. Plus Jakarta Sans, peach theme, line icons, **no emojis** in UI.
- All user copy in Spanish (México), tone of the existing app.
- No server stores user data. No TP passwords. The only allowed server piece is the optional Railway token-exchange (Task 7b), stateless.
- Bookmarklet text is fixed forever: `javascript:(function(){var s=document.createElement('script');s.src='https://cxrlind7.github.io/strider/app/tp.js?'+Date.now();document.body.appendChild(s)})()`
- Intervals text rules: every step has an absolute pace RANGE `M:SS-M:SS/km Pace`; never a single pace; never `intensity=rest`; distances in `km` (never `m`); PAUSA → `intensity=recovery` with `10:00-15:00/km Pace`; `external_id = "strider-YYYY-MM-DD"`.
- Android behaviour must not change: `npm test` green and a real pass on the Pixel after Task 1. Never `am force-stop`/`am start -S com.tpreloj`.
- Commits use the repo's existing noreply author; end messages with the Co-Authored-By/Claude-Session lines.

## Review Focus
1. Bookmarklet tapped without a TP session, or on another site → clear message / redirect to TP; never navigate to Strider with empty data. (Task 4)
2. Safari without `CompressionStream` (iOS < 16.4) → `pack()` falls back to plain base64url and `unpack()` reads both. (Task 1)
3. Intervals answers 401 (token revoked or key wrong) → job ends with an error saying "Vuelve a conectar Intervals" and the connect card returns; nothing is marked as sent. (Tasks 3, 4)
4. Coach deletes or moves a run already sent → on the next send/cleanup the old day's event is deleted by `external_id` (today onward only); pressing "Mandar" twice never duplicates (upsert). (Tasks 2, 4)
5. A step with no zone/pace, or a 1-step repeat → still gets the slowest zone's range / is written out N times, so Huawei doesn't drop it. (Task 2)

---

### Task 1: Shared TP reader `tp-fetch.js` (+ hash codec), Android uses it

**Files:**
- Create: `app/assets/tp-fetch.js`
- Modify: `app/src/com/tpreloj/MainActivity.java:43-57` (remove `FETCH_JS` string), `:238`; `app/src/com/tpreloj/CheckJob.java:36`
- Test: `tests/tp-fetch.test.js`; `package.json` test script → `node --test tests/`

**Interfaces:**
- Produces (browser globals and CommonJS export):
  - `striderTp(): Promise<Workout[]>` — body = today's `FETCH_JS` logic unchanged (same fields: day, sport, title, description, hours, meters, structure.blocks…); throws `'login'` without session.
  - `StriderTp.pack(data: any): Promise<string>` → `'z.'+base64url(deflate-raw(JSON))`, or `'j.'+base64url(JSON)` if `CompressionStream` is missing.
  - `StriderTp.unpack(s: string): Promise<any>` — accepts both prefixes.
  - Java: `static String fetchJs(Context c)` in MainActivity = asset text + wrapper `(async()=>{window.__tpres=null;try{window.__tpres=JSON.stringify({ok:true,data:await striderTp()})}catch(e){window.__tpres=JSON.stringify({ok:false,error:String(e)})}})();` (same `__tpres` contract as today).

- [ ] **Step 1: Failing tests** — `pack/unpack round-trips a 4-week sample (deepEqual)`; `pack without CompressionStream yields 'j.' and unpack reads it`; `packed sample of 25 workouts is < 30000 chars`.
- [ ] **Step 2:** `npm test` → FAIL (module missing).
- [ ] **Step 3:** Write `tp-fetch.js` (UMD like `plan.js`); move the fetch code verbatim from `FETCH_JS`. Add `fetchJs(Context)` (read `assets/tp-fetch.js` once, cache) and use it in `MainActivity.tryFetch` and `CheckJob`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** `pwsh -File app/build.ps1 -Install`; on the Pixel: Actualizar desde TrainingPeaks loads the week; `adb shell am broadcast` the existing DEBUG_RUN check (or wait for CheckJob) logs a successful fetch. Expected: same workouts as before the change.
- [ ] **Step 6:** Commit `Lectura de TrainingPeaks en tp-fetch.js (compartida con la versión web)`.

### Task 2: `toIntervals()` and sent/changed diff in `plan.js`

**Files:**
- Modify: `app/assets/plan.js` (add to the exported `api`)
- Test: `tests/plan.test.js`

**Interfaces:**
- Consumes: `Planner(cfg).plan(w)` output `{name, desc, blocks}` (steps: `{type, kind:'Tiempo'|'Distancia', value, pace:[fast,slow]|null, zone, name}`; repeats `{reps, steps}`).
- Produces:
  - `toIntervals(plan, slowest: [number, number]) -> string` (workout text for the event `description`). `slowest` = pace range in seconds of the slowest zone, used when a step has no pace.
  - `intervalsEvent(plan, day, slowest) -> {category:'WORKOUT', type:'Run'|'Walk', start_date_local: day+'T00:00:00', name: plan.name, description, external_id:'strider-'+day}`
  - `workoutSig(w) -> string` (hash of `title|description|JSON(structure)`)
  - `sentDiff(workouts, sent:{[day]:string}, sentsig:{[day]:string}, from:string) -> {changed:string[], removed:string[]}` — mirror of `Sent.diff` (run-with-structure per day; removed only `day >= from`).

- [ ] **Step 1: Failing tests** (zones = `MINE`):
  - `toIntervals: warm-up/run/cool-down map to intensity=warmup/active/cooldown with M:SS-M:SS/km Pace`
  - `toIntervals: 400 m step is written as 0.4km, never 400m`
  - `toIntervals: 6×(400 m + 1 min trote) becomes "6x" header with 2 lines`
  - `toIntervals: 1-step repeat ×3 is written 3 times without "3x"`
  - `toIntervals: PAUSA → intensity=recovery 10:00-15:00/km Pace; text never contains intensity=rest`
  - `toIntervals: step with no zone uses the slowest range`
  - `toIntervals: 1h02m30s time format` (`3750` s → `1h2m30s`)
  - `intervalsEvent: external_id strider-2027-01-05, type Walk for planWalk`
  - `sentDiff: changed when title edited; removed when run gone and day >= from; ignores past removed`
- [ ] **Step 2:** `npm test` → those FAIL.
- [ ] **Step 3:** Implement. Line format per step: `- <dur> <fast>-<slow>/km Pace intensity=<x> <name>`; first line of the description is the plan `desc` (if any), then a blank line, then the steps.
- [ ] **Step 4:** `npm test` → PASS (old 20 tests too).
- [ ] **Step 5:** Commit `Conversión a Intervals.icu (toIntervals) y comparación de cambios en JS`.

### Task 3: `intervals.js` — Intervals client + OAuth PKCE

**Files:**
- Create: `app/assets/intervals.js`
- Test: `tests/intervals.test.js` (mock `fetch`)

**Interfaces:**
- Consumes: `intervalsEvent()` (Task 2).
- Produces `window.StriderIntervals` / CommonJS:
  - `auth(creds) -> {Authorization}` — `creds = {kind:'oauth', token}` → `Bearer <token>`; `{kind:'key', key}` → `Basic base64('API_KEY:'+key)`.
  - `upsert(creds, events[]) -> Promise<Event[]>` → `POST https://intervals.icu/api/v1/athlete/0/events/bulk?upsert=true`
  - `remove(creds, days[]) -> Promise<void>` → bulk delete by `external_id` (`strider-<day>`) — exact endpoint confirmed in Step 5.
  - `readBack(creds, oldest, newest) -> Promise<Event[]>` → `GET …/athlete/0/events?oldest&newest`, used to check step counts (`workout_doc.steps`).
  - `startLogin()` (PKCE: verifier in `sessionStorage`, redirect to `https://intervals.icu/oauth/authorize?client_id=CLIENT_ID&redirect_uri=REDIRECT&scope=CALENDAR:WRITE&state&code_challenge&code_challenge_method=S256`)
  - `finishLogin(url) -> Promise<{kind:'oauth', token, athlete}>|null` (exchanges `code`; token URL/fields confirmed in Task 7)
  - `disconnect(creds)` → `DELETE /api/v1/disconnect-app` (oauth only).
  - Errors: thrown `Error` with `.status`; 401/403 → message `'Vuelve a conectar Intervals'`.
  - Constants: `CLIENT_ID = ''` (filled in Task 7), `REDIRECT = 'https://cxrlind7.github.io/strider/app/'`.

- [ ] **Step 1: Failing tests** — `auth builds Bearer and Basic headers`; `upsert POSTs to …/events/bulk?upsert=true with JSON array`; `401 → error 'Vuelve a conectar Intervals'`; `PKCE challenge of RFC 7636 test vector verifier = 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM'`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement (Web Crypto `crypto.subtle` for SHA-256; works in Node 22 and Safari).
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5: Verify the real API** with the owner's API key (ask them for it; never commit it): `curl -u API_KEY:<key> "https://intervals.icu/api/v1/athlete/0"` → 200 (confirms `athlete/0`). Upsert one test event dated tomorrow, read it back, then delete it by `external_id`. Record the confirmed delete endpoint in `intervals.js` and in a README note. Expected: event appears, parsed `workout_doc` has the same number of steps, then it's gone.
- [ ] **Step 6:** Commit `Cliente de Intervals.icu (eventos y conexión con PKCE)`.

### Task 4: `web.js` (browser `Android`) + `tp.js` (bookmarklet loader)

**Files:**
- Create: `app/assets/web.js`, `app/assets/tp.js`
- Test: `tests/web.test.js` (fake `localStorage`, `location`, mocked `StriderIntervals`)

**Interfaces:**
- Consumes: `StriderTp.unpack` (T1), `toIntervals/intervalsEvent/sentDiff` (T2), `StriderIntervals` (T3).
- Produces: when `window.Android` is undefined, defines `window.Android` and `window.StriderWeb = true`, with the methods `index.html` calls:
  - `status()` → `{web:true, intervals:bool, lang}`
  - `data()` → same shape as Android (`workouts, updated, sent, changed, removed, today, demo:false`)
  - `zones()/setZones(json)`, `settings()` → `{version, profile, tp:bool, web:true, intervals:{kind, athlete}|null}`, `setSetting('profile', v)`
  - `send(planJson, day)` / `sendMany(itemsJson)` → `''` or an error string, synchronously; the work runs async and updates the object returned by `job()` (`{running, ok, day, step, progress, log, report}` like `Job.json()`). On success, mark `sent[day]` = `dd/MM HH:mm` and `sentsig[day]`; delete events for `plan.forget` days that are `>= today`.
  - `cleanup(reqJson)` → deletes `forget` days in Intervals.
  - `refresh()` → `location.href = 'https://app.trainingpeaks.com/'`
  - `shareReport()` → `navigator.share({text})`, fallback to copying to the clipboard.
  - `tpLogout()` → forget the stored week. `intervalsConnect()`, `intervalsKey(key)`, `intervalsDisconnect()`.
  - No-ops: `haptic, askPerms, askBt, devices('{}'), openA11y, openAppInfo, statusBar, updateCheck, updateInfo('{}'), updateInstall, nextCheck('')`.
  - At load: if `location.hash` starts with `#tp=`, unpack → store workouts and `updated`, `history.replaceState` to clear it, then call `onTpData()` once the UI is ready. If `?code=` is present → `finishLogin`.
- `tp.js`: if host ≠ `app.trainingpeaks.com` → go there. Otherwise show a small fixed overlay ("Leyendo tu semana…", Strider colours), load `tp-fetch.js` from the same base, `await striderTp()`, then `location.href = BASE + '#tp=' + await pack(data)`. On `'login'` → overlay: "Inicia sesión en TrainingPeaks y vuelve a tocar el marcador Strider."

- [ ] **Step 1: Failing tests** — `data() returns stored week with changed/removed from sentDiff`; `#tp= import stores workouts and clears hash`; `send → job running → ok, marks sent`; `send with 401 → job ok:false, step 'Vuelve a conectar Intervals', nothing marked`; `sending twice calls upsert with the same external_id`; `forget day in the past is not deleted`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement `web.js` and `tp.js`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `Versión web: puente del navegador y marcador de TrainingPeaks`.

### Task 5: `index.html` web branches + single-source iPhone tutorial

**Files:**
- Modify: `app/assets/index.html` (add `<script src="tp-fetch.js">`, `intervals.js`, `web.js` before `plan.js`; branches at `render()` chip, `setupHtml()`, empty state, `card()` actions, `settingsHtml()/bindSettings()`, welcome `#wlLogin`, `TOUR_STEPS` items 1, 4, 6, 7 and the last one, `afterWelcome`)
- Create: `app/assets/tutorial-web.js`
- Create: `app/assets/manifest.webmanifest`, `app/assets/icon-180.png` (from `res/drawable-nodpi/ic_fg.png` + gradient)

**Interfaces:**
- Consumes: `window.StriderWeb`, `Android.*` from T4.
- Produces: `window.STRIDER_WEB_GUIDE = [{id, t, x, img?}]` (steps: abrir en Safari · agregar marcador (Compartir → Agregar marcador → Editar → pegar el código) · cuenta Intervals · conectar HUAWEI Health + "Upload planned workouts" (enlace directo) · Conectar con Intervals · uso semanal · uso diario ⌚). Rendered by the app's welcome and by `docs/index.html` (Task 6).

Web copy (when `WEB`):
- Chip: `Listo` when `st.intervals`, otherwise `Falta Intervals`.
- Setup card: "Conecta Intervals.icu" with a **Conectar con Intervals** button, plus "Opciones avanzadas → pegar clave de API".
- Card buttons: **Mandar a Intervals** / **Mandar semana a Intervals**. State `sent` → "En Intervals · dd/MM HH:mm". The next run from today gets the pill **Siguiente en Huawei** and the note "Abre Huawei Health y toca ⌚ para pasarla al reloj."
- Refresh dock: "Traer semana de TrainingPeaks", which opens TP; the note under it says "Abre TrainingPeaks y toca el marcador Strider".
- Settings: hide the check-hour/auto/update/accessibility sections; TP section = "Olvidar semana"; Intervals section = connected as… / Desconectar; Requisitos (web).
- Welcome: the list and button become "Ver cómo empezar" → the guide; the note becomes "Strider no guarda contraseñas".

- [ ] **Step 1:** Serve locally: `npx --yes http-server app/assets -p 8080`. Using claude-in-chrome (owner's Chrome, profile Lau) at 390×844, open `http://localhost:8080/#tp=<packed demo week>` (build it with `node -e` from `demoWorkouts`) and capture: welcome, week, detail, zones, settings.
- [ ] **Step 2:** Implement the branches and `tutorial-web.js`.
- [ ] **Step 3: Verify in Chrome** — same design as Android; no Android-only cards; the tour runs to the end; "Mandar semana" with a mocked 401 shows the reconnect error and the card. Take screenshots for the guide (`docs/ios/*.png`).
- [ ] **Step 4: Android regression** — `pwsh -File app/build.ps1 -Install`; on the Pixel the UI is identical to 2.0.11 (welcome, week, settings, tour) and one real pass to the Watch Fit 4 works.
- [ ] **Step 5:** `npm test` → PASS. Commit `Interfaz web (iPhone): Intervals, marcador y tutorial`.

### Task 6: GitHub Pages via Actions + "Para iPhone" on the landing + README

**Files:**
- Create: `.github/workflows/pages.yml`
- Modify: `docs/index.html` (third button **Para iPhone** → `app/`; new section `#iphone` that renders `STRIDER_WEB_GUIDE` from `app/tutorial-web.js` with the screenshots; the existing UA detection also covers iPhone/iPad → highlight that button); `README.md` (section "iPhone / navegador", including the confirmed Intervals endpoints)

**Interfaces:**
- Consumes: `tutorial-web.js` (T5).
- Produces: published site = `docs/**` except `docs/superpowers/**`, plus `app/assets/**` at `/app/`.

- [ ] **Step 1:** Write `pages.yml` (on push to `main` + `workflow_dispatch`; steps: checkout → `mkdir site && rsync -a --exclude superpowers docs/ site/ && rsync -a app/assets/ site/app/` → `actions/upload-pages-artifact@v3` → `actions/deploy-pages@v4`; permissions `pages: write, id-token: write`).
- [ ] **Step 2:** Edit `docs/index.html` and `README.md`.
- [ ] **Step 3:** Switch Pages to Actions: `gh api -X PUT repos/cxrlind7/strider/pages -f build_type=workflow`, push, and wait for the run with `gh run watch`.
- [ ] **Step 4: Verify** — `curl -sI https://cxrlind7.github.io/strider/app/tp.js` → 200; `…/strider/` still has Huawei/Android buttons and the APK links; `…/strider/superpowers/` → 404.
- [ ] **Step 5:** Commit `Página: Strider web en /app y guía para iPhone` (pushed in Step 3).

### Task 7: Register the Intervals OAuth app and wire it up

**Files:**
- Modify: `app/assets/intervals.js` (`CLIENT_ID`, token endpoint/fields)
- (Only if 7b) Create: `server/token/` (Railway, ~20 lines)

- [ ] **Step 1:** In the owner's Chrome (claude-in-chrome, signed in to Intervals), fill `https://intervals.icu/oauth/apply`. Name "Strider", public client (PKCE), redirect `https://cxrlind7.github.io/strider/app/`, scope `CALENDAR:WRITE`, description in English. Submission is outward-facing: show the owner the filled form and wait for an explicit OK before clicking Submit.
- [ ] **Step 2:** Once approved (~1–2 days), get the client_id from `/settings/apps` → Manage App and set `CLIENT_ID`.
- [ ] **Step 3: CORS check of the token exchange:** `curl -s -D - -o /dev/null -X OPTIONS <token URL> -H "Origin: https://cxrlind7.github.io" -H "Access-Control-Request-Method: POST"`. If `access-control-allow-origin` echoes the origin → do Step 4. Otherwise → do 7b.
- [ ] **Step 4:** On the live page, Conectar con Intervals → Autorizar → back in Strider, the chip says Listo. Commit `Conectar con Intervals (OAuth)`.
- [ ] **7b (only if Step 3 fails):** Stateless Railway endpoint `POST /token {code, code_verifier}` that forwards to Intervals and returns the token. It logs nothing and stores nothing. Deploy with `railway up`. Point `finishLogin` at it, then do Step 4.

### Task 8: End-to-end on the real watch and on an iPhone

- [ ] **Step 1:** The owner connects HUAWEI Health in their Intervals account and turns on "Upload planned workouts".
- [ ] **Step 2:** In Chrome on TP (owner's session), run the bookmarklet → Strider opens with the week → Mandar semana a Intervals. Expected: job ok; `readBack` step counts match.
- [ ] **Step 3:** On the Pixel, the next run appears in Huawei Health within minutes; tap ⌚ → Watch Fit 4 shows the steps with the right ranges, PAUSA and repeats. Adjust the PAUSA pace if needed and update the Task 2 test.
- [ ] **Step 4:** Edit that workout in TP → re-import → Mandar. Huawei Health shows the edited version with no duplicate. Delete it in TP → re-import → the event is gone from Intervals.
- [ ] **Step 5:** On an iPhone in Safari (owner's or a teammate's), follow the guide from zero. Bookmark, import and send all work, and the guide's steps match what Safari shows. Fix the copy or screenshots if not.
- [ ] **Step 6:** Update memory (`tp2huawei-entrenos.md`) and close.
