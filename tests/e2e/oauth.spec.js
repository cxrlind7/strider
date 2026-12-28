// "Conectar con Intervals" (OAuth con PKCE) de punta a punta en WebKit con pantalla de iPhone.
// Intervals y GitHub Pages están simulados; intervals.js se sirve con OAUTH_ON = true (como quedará al aprobarse la app 2967).
const { test, expect } = require('@playwright/test');
const fs = require('fs'), path = require('path');
const T = require('../../app/assets/tp-fetch.js');
const assets = path.join(__dirname, '..', '..', 'app', 'assets');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.ttf': 'font/ttf' };

async function pages(page, got) {
  await page.route('https://cxrlind7.github.io/strider/app/**', r => {
    const u = new URL(r.request().url());
    let f = u.pathname.replace('/strider/app/', '') || 'index.html';
    let body = fs.readFileSync(path.join(assets, f));
    if (f === 'intervals.js') body = body.toString().replace('const OAUTH_ON = false;', 'const OAUTH_ON = true;');
    r.fulfill({ contentType: TYPES[path.extname(f)] || 'application/octet-stream', body });
  });
  await page.route('https://intervals.icu/oauth/authorize**', r => {
    const u = new URL(r.request().url());
    got.authorize = Object.fromEntries(u.searchParams);
    const back = u.searchParams.get('redirect_uri') + '?code=abc123&state=' + u.searchParams.get('state');
    r.fulfill({ contentType: 'text/html', body: `<p>Autorizar Strider</p><a id="ok" href="${back}">Autorizar</a>` });
  });
  await page.route('https://intervals.icu/api/oauth/token', r => {
    got.token = Object.fromEntries(new URLSearchParams(r.request().postData()));
    r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ access_token: 'tok-xyz', athlete: { id: 'i1', name: 'Ana' } }) });
  });
}

test('Conectar con Intervals → Autorizar → regresa a Strider conectado, sin claves', async ({ page }) => {
  const got = {};
  await pages(page, got);
  await page.addInitScript(() => { localStorage.setItem('welcomeDone', '1'); localStorage.setItem('tourDone', '1'); localStorage.setItem('strider:profile', '"run"'); });
  await page.goto('https://cxrlind7.github.io/strider/app/#tp=' + await T.pack([{ day: new Date().toISOString().slice(0, 10), sport: 'run', title: 'Rodaje', description: '', structure: { blocks: [{ type: 'step', reps: 1, steps: [{ name: 'AER', value: 40, unit: 'minute' }] }] } }]));
  await expect(page.locator('#ivConnect')).toBeVisible({ timeout: 8000 });
  await expect(page.locator('#ivConnect')).toHaveText('Conectar con Intervals');
  await page.locator('#ivConnect').click();
  await page.waitForURL(/intervals\.icu\/oauth\/authorize/);
  expect(got.authorize.client_id).toBe('2967');
  expect(got.authorize.scope).toBe('CALENDAR:WRITE,SETTINGS:WRITE');
  expect(got.authorize.code_challenge_method).toBe('S256');
  await page.locator('#ok').click();
  await expect(page.locator('#st')).toHaveText('Listo', { timeout: 8000 });
  expect(got.token.code).toBe('abc123');
  expect(got.token.code_verifier.length).toBeGreaterThan(40);
  expect(new URL(page.url()).search).toBe('');
  await page.locator('#setBtn').click();
  await expect(page.locator('#main')).toContainText('Conectado como Ana');
});
