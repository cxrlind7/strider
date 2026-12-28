// El marcador «Strider» (tp.js) en páginas de TrainingPeaks simuladas, en WebKit con pantalla de iPhone.
const { test, expect } = require('@playwright/test');
const fs = require('fs'), path = require('path');
const asset = f => fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'assets', f), 'utf8');

async function fakeWeb(page, { logged = true } = {}) {
  await page.route('https://cxrlind7.github.io/strider/app/*.js*', r => r.fulfill({ contentType: 'application/javascript; charset=utf-8', body: asset(new URL(r.request().url()).pathname.split('/').pop()) }));
  await page.route('https://cxrlind7.github.io/strider/app/', r => r.fulfill({ contentType: 'text/html', body: '<title>Strider</title>' }));
  await page.route(/https:\/\/(home|app)\.trainingpeaks\.com\/.*/, r => r.fulfill({ contentType: 'text/html', body: '<html><body><h1>TP</h1></body></html>' }));
  // Como el real: tpapi solo acepta pedidos de app.trainingpeaks.com, con sesión (cookies).
  const cors = { 'access-control-allow-origin': 'https://app.trainingpeaks.com', 'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'authorization' };
  await page.route('https://tpapi.trainingpeaks.com/**', r => {
    const u = r.request().url();
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    const f = r.fulfill.bind(r);
    r = { fulfill: o => f({ ...o, headers: cors }) };
    if (u.includes('/users/v3/token')) return r.fulfill({ status: logged ? 200 : 401, contentType: 'application/json', body: logged ? '{"token":{"access_token":"t"}}' : '{}' });
    if (u.includes('/users/v3/user')) return r.fulfill({ contentType: 'application/json', body: '{"user":{"personId":7}}' });
    return r.fulfill({ contentType: 'application/json', body: JSON.stringify([{ workoutDay: '2027-01-05T00:00:00', workoutTypeValueId: 3, title: 'Series', description: '', structure: null }]) });
  });
}
const tap = page => page.evaluate(() => { const s = document.createElement('script'); s.src = 'https://cxrlind7.github.io/strider/app/tp.js?' + Date.now(); document.body.appendChild(s); });

test('en la página de inicio de sesión de TrainingPeaks: pide iniciar sesión y no te saca de ahí', async ({ page }) => {
  await fakeWeb(page);
  await page.goto('https://home.trainingpeaks.com/login');
  await tap(page);
  await expect(page.locator('#strider-msg')).toContainText('inicia sesión');
  await page.waitForTimeout(2500);
  expect(page.url()).toBe('https://home.trainingpeaks.com/login');
});

test('con sesión en TrainingPeaks: abre Strider con la semana en la dirección', async ({ page }) => {
  await fakeWeb(page);
  await page.goto('https://app.trainingpeaks.com/');
  await tap(page);
  await page.waitForURL(/cxrlind7\.github\.io\/strider\/app\/#tp=/, { timeout: 8000 });
});

test('sin sesión en app.trainingpeaks.com: avisa y no abre Strider', async ({ page }) => {
  await fakeWeb(page, { logged: false });
  await page.goto('https://app.trainingpeaks.com/');
  await tap(page);
  await expect(page.locator('#strider-msg')).toContainText('Primero inicia sesión');
  expect(page.url()).toBe('https://app.trainingpeaks.com/');
});

test('en otra página: te lleva a TrainingPeaks', async ({ page }) => {
  await fakeWeb(page);
  await page.route('https://example.com/', r => r.fulfill({ contentType: 'text/html', body: '<body>x</body>' }));
  await page.goto('https://example.com/');
  await tap(page);
  await expect(page.locator('#strider-msg')).toContainText('Te llevo a TrainingPeaks');
  await page.waitForURL('https://app.trainingpeaks.com/', { timeout: 5000 });
});
