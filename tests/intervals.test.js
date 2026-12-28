// Pruebas del cliente de Intervals.icu (con fetch simulado: no sale nada a internet).  Correr:  npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const I = require('../app/assets/intervals.js');

// fetch falso: guarda cada llamada y contesta lo que le digas.
function fakeFetch(reply = () => ({ status: 200, body: [] })) {
  const calls = [];
  const f = async (url, opt = {}) => {
    let json; try { json = opt.body ? JSON.parse(opt.body) : undefined; } catch (e) { json = undefined; }
    calls.push({ url, ...opt, json });
    const r = reply(url, opt);
    return { ok: r.status < 300, status: r.status, json: async () => r.body, text: async () => JSON.stringify(r.body) };
  };
  f.calls = calls;
  return f;
}

test('auth arma Bearer para la conexión con botón y Basic para la clave de API', () => {
  assert.deepEqual(I.auth({ kind: 'oauth', token: 'abc' }), { Authorization: 'Bearer abc' });
  assert.deepEqual(I.auth({ kind: 'key', key: 'k1' }), { Authorization: 'Basic ' + Buffer.from('API_KEY:k1').toString('base64') });
});

test('upsert manda los eventos juntos a events/bulk?upsert=true', async () => {
  const f = fakeFetch(() => ({ status: 200, body: [{ id: 1 }] }));
  const ev = [{ category: 'WORKOUT', external_id: 'strider-2027-01-05' }];
  const out = await I.upsert({ kind: 'key', key: 'k' }, ev, f);
  assert.equal(f.calls[0].url, 'https://intervals.icu/api/v1/athlete/0/events/bulk?upsert=true');
  assert.equal(f.calls[0].method, 'POST');
  assert.equal(f.calls[0].headers['Content-Type'], 'application/json');
  assert.deepEqual(f.calls[0].json, ev);
  assert.deepEqual(out, [{ id: 1 }]);
});

test('remove borra por id externo strider-<día>', async () => {
  const f = fakeFetch(() => ({ status: 200, body: {} }));
  await I.remove({ kind: 'key', key: 'k' }, ['2027-01-05', '2027-01-06'], f);
  assert.equal(f.calls[0].url, 'https://intervals.icu/api/v1/athlete/0/events/bulk-delete');
  assert.equal(f.calls[0].method, 'PUT');
  assert.deepEqual(f.calls[0].json, [{ external_id: 'strider-2027-01-05' }, { external_id: 'strider-2027-01-06' }]);
});

test('remove sin días no llama a Intervals', async () => {
  const f = fakeFetch();
  await I.remove({ kind: 'key', key: 'k' }, [], f);
  assert.equal(f.calls.length, 0);
});

test('readBack trae solo los eventos de Strider del rango', async () => {
  const f = fakeFetch(() => ({ status: 200, body: [{ external_id: 'strider-2027-01-05' }, { external_id: 'otra-app' }, {}] }));
  const out = await I.readBack({ kind: 'key', key: 'k' }, '2027-01-04', '2027-01-10', f);
  assert.equal(f.calls[0].url, 'https://intervals.icu/api/v1/athlete/0/events?oldest=2027-01-04&newest=2027-01-10');
  assert.deepEqual(out, [{ external_id: 'strider-2027-01-05' }]);
});

test('un 401 dice "Vuelve a conectar Intervals" y trae el estado', async () => {
  const f = fakeFetch(() => ({ status: 401, body: { error: 'nope' } }));
  await assert.rejects(() => I.upsert({ kind: 'key', key: 'mala' }, [{}], f), e => e.status === 401 && e.message === 'Vuelve a conectar Intervals');
});

test('otro error explica qué pasó', async () => {
  const f = fakeFetch(() => ({ status: 500, body: { error: 'boom' } }));
  await assert.rejects(() => I.upsert({ kind: 'key', key: 'k' }, [{}], f), e => e.status === 500 && /Intervals respondió 500/.test(e.message));
});

test('PKCE: el reto del ejemplo del RFC 7636', async () => {
  assert.equal(await I.challenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'), 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
});

test('loginUrl pide CALENDAR:WRITE con PKCE S256 y vuelve a la página de Strider', async () => {
  const u = new URL(await I.loginUrl('verif', 'estado', 'cid'));
  assert.equal(u.origin + u.pathname, 'https://intervals.icu/oauth/authorize');
  assert.equal(u.searchParams.get('client_id'), 'cid');
  assert.equal(u.searchParams.get('redirect_uri'), 'https://cxrlind7.github.io/strider/app/');
  assert.equal(u.searchParams.get('scope'), 'CALENDAR:WRITE,SETTINGS:WRITE');
  assert.equal(u.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(u.searchParams.get('code_challenge'), await I.challenge('verif'));
  assert.equal(u.searchParams.get('state'), 'estado');
});

test('exchange cambia el código por el token sin secreto (cliente público)', async () => {
  const f = fakeFetch(() => ({ status: 200, body: { access_token: 'tok', athlete: { id: 'i123', name: 'Ana' } } }));
  const c = await I.exchange('code1', 'verif', 'cid', f);
  assert.equal(f.calls[0].url, 'https://intervals.icu/api/oauth/token');
  assert.equal(f.calls[0].method, 'POST');
  const body = new URLSearchParams(f.calls[0].body);
  assert.equal(body.get('code'), 'code1');
  assert.equal(body.get('code_verifier'), 'verif');
  assert.equal(body.get('client_id'), 'cid');
  assert.equal(body.get('client_secret'), null);
  assert.deepEqual(c, { kind: 'oauth', token: 'tok', athlete: 'Ana' });
});

// Con clave de API Intervals no garantiza reemplazar ni borrar por external_id (eso es para apps con OAuth):
// sync primero lee lo que Strider ya puso y actualiza o borra por id.
test('sync actualiza por id lo que ya existe y crea solo lo nuevo', async () => {
  const f = fakeFetch((url, opt) => url.includes('/events?oldest')
    ? { status: 200, body: [{ id: 77, external_id: 'strider-2027-01-05' }, { id: 9, external_id: 'otra' }] }
    : { status: 200, body: opt.method === 'POST' ? [{ id: 78 }] : { id: 77 } });
  const ev = d => ({ category: 'WORKOUT', start_date_local: d + 'T00:00:00', external_id: 'strider-' + d });
  const r = await I.sync({ kind: 'key', key: 'k' }, [ev('2027-01-05'), ev('2027-01-06')], [], f);
  assert.equal(f.calls[0].url, 'https://intervals.icu/api/v1/athlete/0/events?oldest=2027-01-05&newest=2027-01-06');
  const put = f.calls.find(c => c.method === 'PUT');
  assert.equal(put.url, 'https://intervals.icu/api/v1/athlete/0/events/77');
  assert.equal(put.json.external_id, 'strider-2027-01-05');
  const post = f.calls.find(c => c.method === 'POST');
  assert.equal(post.url, 'https://intervals.icu/api/v1/athlete/0/events/bulk?upsert=true&upsertOnUid=false&updatePlanApplied=false');
  assert.deepEqual(post.json.map(e => e.external_id), ['strider-2027-01-06']);
  assert.deepEqual(r, { created: 1, updated: 1, removed: 0 });
});

test('sync borra por id solo los días de Strider que encuentra', async () => {
  const f = fakeFetch(url => url.includes('/events?oldest')
    ? { status: 200, body: [{ id: 5, external_id: 'strider-2027-01-08' }] } : { status: 200, body: {} });
  const r = await I.sync({ kind: 'key', key: 'k' }, [], ['2027-01-08', '2027-01-09'], f);
  const del = f.calls.find(c => c.url.endsWith('/events/bulk-delete'));
  assert.equal(del.method, 'PUT');
  assert.deepEqual(del.json, [{ id: 5 }]);
  assert.equal(r.removed, 1);
});

test('sync sin nada que hacer no llama a Intervals', async () => {
  const f = fakeFetch();
  await I.sync({ kind: 'key', key: 'k' }, [], [], f);
  assert.equal(f.calls.length, 0);
});

test('sin internet: mensaje en español, no "Load failed"', async () => {
  const f = async () => { throw new TypeError('Load failed'); };
  await assert.rejects(() => I.sync({ kind: 'key', key: 'k' }, [{ start_date_local: '2027-01-05T00:00:00', external_id: 'strider-2027-01-05' }], [], f),
    e => /Sin conexión con Intervals/.test(e.message));
});

test('sync: si ese día ahora hay menos carreras, borra la que sobra (strider-<día>-2)', async () => {
  const f = fakeFetch((url, opt) => url.includes('/events?oldest')
    ? { status: 200, body: [{ id: 1, external_id: 'strider-2027-01-05' }, { id: 2, external_id: 'strider-2027-01-05-2' }] }
    : { status: 200, body: {} });
  const r = await I.sync({ kind: 'key', key: 'k' }, [{ start_date_local: '2027-01-05T00:00:00', external_id: 'strider-2027-01-05' }], [], f);
  assert.deepEqual(f.calls.find(c => c.url.endsWith('/bulk-delete')).json, [{ id: 2 }]);
  assert.equal(r.removed, 1);
});

test('sync: quitar un día borra todas sus carreras', async () => {
  const f = fakeFetch(url => url.includes('/events?oldest')
    ? { status: 200, body: [{ id: 1, external_id: 'strider-2027-01-05' }, { id: 2, external_id: 'strider-2027-01-05-2' }, { id: 3, external_id: 'strider-2027-01-15' }] }
    : { status: 200, body: {} });
  await I.sync({ kind: 'key', key: 'k' }, [], ['2027-01-05'], f);
  assert.deepEqual(f.calls.find(c => c.url.endsWith('/bulk-delete')).json, [{ id: 1 }, { id: 2 }]);
});

// Sin "ritmo de umbral" para correr, Intervals no deja pasar los entrenos a Huawei ("no tiene pasos adecuados").
test('ensureThreshold pone el ritmo de umbral de correr si falta', async () => {
  const f = fakeFetch((url, opt) => url.endsWith('/sport-settings') && opt.method === 'GET'
    ? { status: 200, body: [{ id: 1, types: ['Ride'], threshold_pace: null }, { id: 2, types: ['Run', 'TrailRun'], threshold_pace: null }] }
    : { status: 200, body: { id: 2, threshold_pace: 4.2373 } });
  assert.equal(await I.ensureThreshold({ kind: 'key', key: 'k' }, 236, f), true);
  const put = f.calls.find(c => c.method === 'PUT');
  assert.equal(put.url, 'https://intervals.icu/api/v1/athlete/0/sport-settings/2');
  assert.deepEqual(put.json, { threshold_pace: 4.2373 });
});

test('ensureThreshold no toca el umbral si ya hay uno', async () => {
  const f = fakeFetch(() => ({ status: 200, body: [{ id: 2, types: ['Run'], threshold_pace: 3.9 }] }));
  assert.equal(await I.ensureThreshold({ kind: 'key', key: 'k' }, 236, f), false);
  assert.equal(f.calls.filter(c => c.method === 'PUT').length, 0);
});

test('la conexión con botón pide también permiso de ajustes (para el umbral)', async () => {
  const u = new URL(await I.loginUrl('v', 's', 'cid'));
  assert.equal(u.searchParams.get('scope'), 'CALENDAR:WRITE,SETTINGS:WRITE');
});

// El registro de Strider en Intervals es uno solo y no cambia con las actualizaciones (si cambiara, todos tendrían que reconectar).
test('Strider usa siempre la app 2967 de Intervals y la misma dirección de regreso', () => {
  assert.equal(I.CLIENT_ID, '2967');
  assert.equal(I.REDIRECT, 'https://cxrlind7.github.io/strider/app/');
  assert.equal(typeof I.OAUTH_ON, 'boolean');
});
