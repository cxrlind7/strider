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
  assert.equal(u.searchParams.get('scope'), 'CALENDAR:WRITE');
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
