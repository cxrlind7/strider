// Strider web en WebKit (motor de Safari) con pantalla de iPhone 15. Intervals está simulado: no sale nada a internet.
const { test, expect } = require('@playwright/test');
const T = require('../../app/assets/tp-fetch.js');

const pad = n => String(n).padStart(2, '0');
// Reloj fijo en un martes, para que "hoy" y "mañana" caigan en la misma semana.
const NOW = new Date('2027-01-05T10:00:00');
const dayIn = n => { const d = new Date(NOW); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const step = (name, value, unit) => ({ name, value, unit, cls: 'active' });
const week = () => [
  { day: dayIn(0), sport: 'run', title: 'Rodaje AER', description: '', structure: { blocks: [{ type: 'step', reps: 1, steps: [step('AER', 40, 'minute')] }] } },
  { day: dayIn(1), sport: 'run', title: 'Series UAN', description: '6x400', structure: { blocks: [
    { type: 'step', reps: 1, steps: [step('Calentamiento AER', 15, 'minute')] },
    { type: 'repetition', reps: 6, steps: [step('UAN', 400, 'meter'), step('PAUSA', 1, 'minute')] },
    { type: 'step', reps: 1, steps: [step('Enfriamiento AER', 10, 'minute')] }] } },
];

// Intervals falso: guarda lo que llega y contesta como el real (o con un error).
async function fakeIntervals(page, status = 200) {
  const got = [];
  await page.route('https://intervals.icu/**', async route => {
    const r = route.request();
    if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    got.push({ url: r.url(), method: r.method(), body: r.postDataJSON ? safe(() => r.postDataJSON()) : null, auth: r.headers().authorization });
    await route.fulfill({ status, headers: cors, contentType: 'application/json', body: status < 300 ? JSON.stringify([]) : '{"error":"x"}' });
  });
  return got;
}
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization,content-type', 'access-control-allow-methods': 'GET,POST,PUT,DELETE' };
const safe = f => { try { return f(); } catch (e) { return null; } };

// Primera vez sin bienvenida ni tutorial (para probar la semana directo).
async function skipIntro(page) {
  await page.clock.setFixedTime(NOW);
  await page.addInitScript(() => { localStorage.setItem('welcomeDone', '1'); localStorage.setItem('tourDone', '1'); localStorage.setItem('strider:profile', '"run"'); });
}
async function openWithWeek(page) {
  await page.goto('index.html#tp=' + await T.pack(week()));
  await expect(page.locator('.ent.m').first()).toBeVisible({ timeout: 8000 });
}
// Ya conectado con el botón (la conexión real con Intervals se prueba en oauth.spec.js).
const CREDS = JSON.stringify({ kind: 'oauth', token: 't123', athlete: 'Ana' });
const connected = page => page.addInitScript(c => localStorage.setItem('strider:creds', c), CREDS);

test('la primera vez: bienvenida web con la guía del iPhone, sin nada de Android', async ({ page }) => {
  await page.goto('index.html');
  await expect(page.locator('#welcome')).toBeVisible({ timeout: 4000 });
  await expect(page.locator('#welcome')).toContainText('marcador');
  await expect(page.locator('#wlLogin')).toHaveText(/Ver cómo empezar/);
  await page.locator('#wlLogin').click();
  await expect(page.locator('.guide')).toContainText('Agrega el marcador');
  await expect(page.locator('.guide .gimgs img').first()).toHaveAttribute('src', 'guia/01-copiar.jpg');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(() => innerWidth));   // las capturas no ensanchan la página
  await expect(page.locator('.guide')).toContainText('Conectar con Intervals');
  await expect(page.locator('body')).not.toContainText(/accesibilidad/i, { useInnerText: true });
});

test('el marcador trae la semana: se ve, la dirección queda limpia y pide conectar Intervals', async ({ page }) => {
  await skipIntro(page);
  await fakeIntervals(page);
  await openWithWeek(page);
  expect(new URL(page.url()).hash).toBe('');
  await expect(page.locator('.ent.m')).toHaveCount(3);              // el héroe (hoy) + 2 días
  await expect(page.locator('#st')).toHaveText('Falta Intervals');
  await expect(page.locator('#setup')).toContainText('Conecta Intervals.icu');
  await expect(page.locator('#setup')).not.toContainText(/clave/i);   // la app está aprobada: solo el botón
  await expect(page.locator('#refl')).toHaveText('Traer semana de TrainingPeaks');
  await expect(page.locator('.sum')).toContainText('En Intervals');
  await expect(page.locator('.sum')).not.toContainText('En el reloj');
  await expect(page.locator('body')).not.toContainText(/accesibilidad|Bluetooth|Falta permiso/i, { useInnerText: true });
});

test('conectado: Listo, y "Mandar semana" sube las carreras a Intervals', async ({ page }) => {
  await skipIntro(page);
  await connected(page);
  const got = await fakeIntervals(page);
  await openWithWeek(page);
  await expect(page.locator('#st')).toHaveText('Listo');
  await page.locator('#gow').click();
  await expect(page.locator('.jobc .state.ok')).toBeVisible({ timeout: 8000 });
  const up = got.find(g => g.url.includes('/events/bulk?upsert=true'));
  expect(up.method).toBe('POST');
  expect(up.auth).toBe('Bearer t123');
  expect(up.body.map(e => e.external_id)).toEqual(['strider-' + dayIn(0), 'strider-' + dayIn(1)]);
  expect(up.body[1].description).toMatch(/^6x$/m);
  expect(up.body[1].description).not.toMatch(/intensity=rest/);
  await expect(page.locator('.pill.ok').first()).toContainText('En Intervals');
});

test('Intervals rechaza el permiso: avisa "Vuelve a conectar Intervals" y regresa la tarjeta', async ({ page }) => {
  await skipIntro(page);
  await connected(page);
  await fakeIntervals(page, 401);
  await openWithWeek(page);
  await page.locator('#gow').click();
  await expect(page.locator('.jobc .state.bad')).toContainText('Vuelve a conectar Intervals', { timeout: 8000 });
  await expect(page.locator('#setup')).toContainText('Conecta Intervals.icu', { timeout: 5000 });
});

test('ajustes de la web: Intervals y la semana, sin revisión automática ni actualizaciones de app', async ({ page }) => {
  await skipIntro(page);
  await fakeIntervals(page);
  await openWithWeek(page);
  await page.locator('#setBtn').click();
  await expect(page.locator('#main')).toContainText('Intervals.icu');
  await expect(page.locator('#main')).toContainText('Olvidar semana');
  await expect(page.locator('#main')).not.toContainText('Revisión automática');
  await expect(page.locator('#main')).not.toContainText('Buscar actualización');
});

test('el detalle de la próxima carrera dice que se pasa al reloj desde Huawei Health', async ({ page }) => {
  await skipIntro(page);
  await fakeIntervals(page);
  await openWithWeek(page);
  await page.locator('.ent.m.hero').click();
  await expect(page.locator('#go')).toContainText('Conecta Intervals para mandarla');
  await page.evaluate(c => localStorage.setItem('strider:creds', c), CREDS);
  await page.reload();
  await page.locator('.ent.m.hero').click();
  await expect(page.locator('#go')).toContainText('Mandar a Intervals');
  await expect(page.locator('#main')).toContainText('Huawei Health');
});

test('con Strider ya abierto, otra semana del marcador también se carga', async ({ page }) => {
  await skipIntro(page);
  await fakeIntervals(page);
  await page.goto('index.html');
  await page.evaluate(async h => { location.hash = h; }, '#tp=' + await T.pack(week()));
  await expect(page.locator('.ent.m').first()).toBeVisible({ timeout: 8000 });
  await expect(page.locator('#devs')).toBeEmpty();
});

// La app de Android carga el mismo index.html con su propio "Android": ahí nada de lo web debe aparecer.
test('dentro de la app de Android todo sigue igual (Pasar al reloj, permiso de accesibilidad)', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await page.addInitScript(w => {
    localStorage.setItem('welcomeDone', '1'); localStorage.setItem('tourDone', '1');
    const D = { workouts: w, updated: '05/01 07:00', sent: {}, changed: [], removed: [], today: '2027-01-05', demo: false };
    window.Android = { status: () => JSON.stringify({ a11y: false, health: true, a11yOn: false, lang: 'es-MX' }), data: () => JSON.stringify(D),
      zones: () => '', setZones: () => {}, settings: () => JSON.stringify({ version: '2.0.11', checkAt: '21:00', auto: 'notify', profile: 'run', tp: true }),
      setSetting: () => {}, job: () => '{}', devices: () => JSON.stringify({ perm: true, bt: true, list: [{ name: 'WATCH FIT 4', kind: 'watch', on: true }] }),
      nextCheck: () => 'hoy 21:00', updateCheck: () => {}, updateInfo: () => '{}', haptic: () => {}, askPerms: () => {}, statusBar: () => {} };
  }, week());
  await page.goto('index.html');
  await expect(page.locator('#st')).toHaveText('Falta permiso', { timeout: 6000 });
  await expect(page.locator('#setup')).toContainText('Activa el permiso de Strider');
  await expect(page.locator('#devs')).toContainText('WATCH FIT 4');
  await expect(page.locator('#refl')).toHaveText('Actualizar desde TrainingPeaks');
  await page.locator('.ent.m.hero').click();
  await expect(page.locator('#go')).toContainText('Pasar al reloj');
  await expect(page.locator('body')).not.toContainText(/Intervals/, { useInnerText: true });
});

test('sin Intervals conectado, el botón de mandar explica qué falta y lleva a conectarlo', async ({ page }) => {
  await skipIntro(page);
  await fakeIntervals(page);
  await openWithWeek(page);
  const go = page.locator('#gow');
  await expect(go).toBeEnabled();
  await expect(go).toContainText('Conecta Intervals para mandar');
  await go.click();
  await expect(page.locator('#ivConnect')).toBeInViewport();   // la app ya está aprobada: botón de conectar, sin clave
});

test('después de mandar: los dos recordatorios abren un archivo de Calendario (y también están en Ajustes)', async ({ page }) => {
  await skipIntro(page);
  await connected(page);
  await fakeIntervals(page);
  await page.addInitScript(() => { window.__ics = []; URL.createObjectURL = b => { b.text().then(t => window.__ics.push(t)); return '#'; }; });
  await openWithWeek(page);
  await page.locator('#gow').click();
  const card = page.locator('.jobc');
  await expect(card).toContainText('Avisarme en días de carrera', { timeout: 8000 });
  await card.getByText('Avisarme en días de carrera').click();
  await card.getByText('Recordarme cada domingo').click();
  await expect.poll(() => page.evaluate(() => window.__ics.length)).toBe(2);
  const [runs, week] = await page.evaluate(() => window.__ics);
  expect(runs.match(/DTSTART:\d{8}T060000/g)).toHaveLength(1);   // hoy ya pasó: solo mañana
  expect(week).toContain('RRULE:FREQ=WEEKLY;BYDAY=SU');
  await page.locator('#setBtn').click();
  await expect(page.locator('#main')).toContainText('Recordatorios');
  await expect(page.locator('#main')).toContainText('Recordarme cada domingo');
  await page.locator('#remAt').fill('07:30');
  await page.locator('#remAt').dispatchEvent('change');
  await expect(page.locator('#main')).toContainText('Avisarme en días de carrera (07:30)');
  await page.locator('#main').getByRole('button', { name: /Avisarme en días de carrera/ }).click();
  await expect.poll(() => page.evaluate(() => window.__ics.length)).toBe(3);
  expect(await page.evaluate(() => window.__ics[2])).toMatch(/DTSTART:\d{8}T073000/);
});

test('la hora de los avisos cabe dentro de su tarjeta', async ({ page }) => {
  await skipIntro(page);
  await fakeIntervals(page);
  await openWithWeek(page);
  await page.locator('#setBtn').click();
  const box = await page.locator('#remAt').boundingBox(), card = await page.locator('#remAt').locator('xpath=ancestor::div[contains(@class,"setup")]').boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(card.x);
  expect(box.x + box.width).toBeLessThanOrEqual(card.x + card.width);
});
