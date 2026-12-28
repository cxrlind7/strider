// Capturas de Strider web en iPhone (WebKit) para la guía y para revisar el diseño.  Correr:  node tests/e2e/shots.js <carpeta>
const { webkit, devices } = require('@playwright/test');
const T = require('../../app/assets/tp-fetch.js');
const out = process.argv[2] || 'docs/ios';
const NOW = new Date('2027-01-05T07:30:00');
const pad = n => String(n).padStart(2, '0');
const dayIn = n => { const d = new Date(NOW); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const st = (name, value, unit) => ({ name, value, unit, cls: 'active' });
const one = (...s) => ({ type: 'step', reps: 1, steps: s });
const week = [
  { day: dayIn(-1), sport: 'run', title: 'Rodaje regenerativo', description: '', structure: { blocks: [one(st('AER', 40, 'minute'))] } },
  { day: dayIn(0), sport: 'run', title: 'Series 6×400 UAN', description: 'Hidrátate bien', structure: { blocks: [one(st('Calentamiento AER', 15, 'minute')),
    { type: 'repetition', reps: 6, steps: [st('UAN', 400, 'meter'), st('PAUSA', 1, 'minute')] }, one(st('Enfriamiento AEL', 10, 'minute'))] } },
  { day: dayIn(2), sport: 'run', title: 'Fondo AEL', description: '', structure: { blocks: [one(st('AEL', 60, 'minute'))] } },
  { day: dayIn(4), sport: 'run', title: 'Progresivo AEM', description: '', structure: { blocks: [one(st('AER', 15, 'minute')), one(st('AEM', 20, 'minute')), one(st('AER', 10, 'minute'))] } },
];
(async () => {
  const b = await webkit.launch();
  const ctx = await b.newContext({ ...devices['iPhone 15'] });
  const p = await ctx.newPage();
  await p.clock.setFixedTime(NOW);
  await p.route('https://intervals.icu/**', r => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: '[]' }));
  const base = 'http://127.0.0.1:4173/strider/app/';
  const shot = async n => { await p.waitForTimeout(900); await p.screenshot({ path: `${out}/${n}.png` }); };
  await p.goto(base + 'index.html'); await p.waitForTimeout(1800); await shot('1-bienvenida');
  await p.click('#wlLogin'); await shot('2-guia');
  await p.evaluate(() => { localStorage.setItem('tourDone', '1'); localStorage.setItem('strider:profile', '"run"'); });
  await p.goto('about:blank'); await p.goto(base + 'index.html#tp=' + await T.pack(week)); await p.waitForTimeout(2200); await shot('3-semana-conectar');
  await p.evaluate(() => localStorage.setItem('strider:creds', JSON.stringify({ kind: 'oauth', token: 'demo', athlete: 'Ana' }))); await p.reload(); await shot('4-semana-lista');
  await p.click('.ent.m.hero'); await shot('5-detalle');
  await p.click('#go'); await p.waitForTimeout(1500); await shot('6-mandado');
  await p.click('#back'); await p.click('#setBtn'); await shot('7-ajustes');
  await b.close();
})();
