// Capturas de Strider web (iPhone, WebKit) con el botón "Conectar con Intervals" encendido, para el tutorial.
// Uso: node tests/e2e/shots-oauth.js <carpeta>
const { webkit, devices } = require('@playwright/test');
const fs = require('fs'), path = require('path');
const T = require('../../app/assets/tp-fetch.js');
const out = process.argv[2] || 'shots';
const assets = path.join(__dirname, '..', '..', 'app', 'assets');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.ttf': 'font/ttf' };
const NOW = new Date('2027-01-04T07:30:00');
const pad = n => String(n).padStart(2, '0');
const dayIn = n => { const d = new Date(NOW); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const st = (name, value, unit) => ({ name, value, unit, cls: 'active' });
const one = (...s) => ({ type: 'step', reps: 1, steps: s });
const week = [
  { day: dayIn(0), sport: 'run', title: 'AEL 45 MIN', description: '', structure: { blocks: [one(st('AEL', 45, 'minute'))] } },
  { day: dayIn(1), sport: 'run', title: 'Intervalos 10x100 AEI', description: '', structure: { blocks: [one(st('Calentamiento AER', 15, 'minute')),
    { type: 'repetition', reps: 10, steps: [st('AEI', 100, 'meter'), st('Recuperación', 30, 'second')] }, one(st('Afloje AEL', 10, 'minute'))] } },
  { day: dayIn(3), sport: 'run', title: 'Escaleras', description: '', structure: { blocks: [one(st('AER', 15, 'minute')), one(st('AEM', 20, 'minute')), one(st('AER', 10, 'minute'))] } },
  { day: dayIn(5), sport: 'run', title: 'Fondo AEL', description: '', structure: { blocks: [one(st('AEL', 70, 'minute'))] } },
];
(async () => {
  const b = await webkit.launch();
  const p = await (await b.newContext({ ...devices['iPhone 15'] })).newPage();
  await p.clock.setFixedTime(NOW);
  await p.route('https://cxrlind7.github.io/strider/app/**', r => {
    const f = new URL(r.request().url()).pathname.replace('/strider/app/', '') || 'index.html';
    let body = fs.readFileSync(path.join(assets, f));
    if (f === 'intervals.js') body = body.toString().replace('const OAUTH_ON = false;', 'const OAUTH_ON = true;');
    r.fulfill({ contentType: TYPES[path.extname(f)] || 'application/octet-stream', body });
  });
  await p.route('https://intervals.icu/oauth/authorize**', r => {
    const u = new URL(r.request().url());
    r.fulfill({ contentType: 'text/html', body: `<meta http-equiv="refresh" content="0;url=${u.searchParams.get('redirect_uri')}?code=x&state=${u.searchParams.get('state')}">` });
  });
  await p.route('https://intervals.icu/api/**', r => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json',
    body: r.request().url().includes('oauth/token') ? '{"access_token":"t","athlete":{"name":"Ana"}}' : '[]' }));
  const shot = async n => { await p.waitForTimeout(900); await p.screenshot({ path: `${out}/${n}.png` }); };
  await p.addInitScript(() => { localStorage.setItem('welcomeDone', '1'); localStorage.setItem('tourDone', '1'); localStorage.setItem('strider:profile', '"run"'); });
  await p.goto('https://cxrlind7.github.io/strider/app/#tp=' + await T.pack(week)); await p.waitForTimeout(2000);
  await shot('e1-conectar');
  await p.click('#ivConnect'); await p.waitForURL(/strider\/app\/$/); await p.waitForTimeout(1500);
  await shot('e2-listo');
  await p.click('#gow'); await p.waitForTimeout(1800);
  await shot('e3-mandado');
  await b.close();
})();
