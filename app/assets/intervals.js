// Strider web · habla con Intervals.icu: sube tus carreras al calendario (Intervals las pasa a Huawei Health)
// y conecta tu cuenta con un botón (OAuth con PKCE, sin secreto: no hace falta servidor).
(function (root) {
  'use strict';

  const API = 'https://intervals.icu/api/v1/athlete/0';         // 0 = la cuenta conectada
  // Strider está registrada en Intervals UNA vez, como app 2967 (cuenta jueves0111). Ese número y REDIRECT no deben
  // cambiar nunca: los permisos que dan los atletas van ligados a ellos. No crear otra app en Intervals.
  const CLIENT_ID = '2967';
  // true cuando Intervals apruebe la app: aparece "Conectar con Intervals" (sin claves). Mientras, clave de API.
  const OAUTH_ON = false;
  const REDIRECT = 'https://cxrlind7.github.io/strider/app/';
  const b64 = s => typeof btoa === 'function' ? btoa(s) : Buffer.from(s, 'binary').toString('base64');
  const b64url = bytes => b64(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const net = f => f || root.fetch.bind(root);

  /** creds = {kind:'oauth', token} | {kind:'key', key} */
  function auth(creds) {
    return { Authorization: creds.kind === 'oauth' ? 'Bearer ' + creds.token : 'Basic ' + b64('API_KEY:' + creds.key) };
  }

  async function call(creds, method, path, body, f) {
    let r;
    try {
      r = await net(f)(API + path, { method, headers: { ...auth(creds), ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined });
    } catch (e) {
      throw new Error('Sin conexión con Intervals. Revisa tu internet e intenta otra vez.');
    }
    if (r.status === 401 || r.status === 403) throw Object.assign(new Error('Vuelve a conectar Intervals'), { status: r.status });
    if (!r.ok) throw Object.assign(new Error('Intervals respondió ' + r.status + '. Intenta otra vez en un rato.'), { status: r.status });
    return r.json();
  }

  /** Crea o reemplaza (por external_id) los eventos del calendario. */
  const upsert = (creds, events, f) => call(creds, 'POST', '/events/bulk?upsert=true', events, f);

  /** Borra los eventos de Strider de esos días. */
  async function remove(creds, days, f) {
    if (!days.length) return;
    await call(creds, 'PUT', '/events/bulk-delete', days.map(d => ({ external_id: 'strider-' + d })), f);
  }

  /** Eventos de Strider entre dos días (para comprobar que Intervals entendió cada paso). */
  async function readBack(creds, oldest, newest, f) {
    const all = await call(creds, 'GET', `/events?oldest=${oldest}&newest=${newest}`, null, f);
    return (all || []).filter(e => String(e.external_id || '').startsWith('strider-'));
  }

  /**
   * Deja en Intervals justo estas carreras y quita las de removeDays. Con clave de API Intervals no garantiza reemplazar
   * ni borrar por external_id (eso es para apps con OAuth), así que primero lee lo que Strider ya puso y actualiza o
   * borra por id. Devuelve {created, updated, removed}.
   */
  async function sync(creds, events, removeDays, f) {
    const sentDays = events.map(e => e.start_date_local.slice(0, 10));
    const days = [...sentDays, ...removeDays].sort();
    if (!days.length) return { created: 0, updated: 0, removed: 0 };
    const have = {};
    (await readBack(creds, days[0], days[days.length - 1], f)).forEach(e => { have[e.external_id] = e.id; });
    const dayOf = ext => ext.slice(8, 18);                                   // strider-AAAA-MM-DD[-n]
    const fresh = [];
    let updated = 0;
    for (const e of events) {
      if (have[e.external_id] != null) { await call(creds, 'PUT', '/events/' + have[e.external_id], e, f); updated++; }
      else fresh.push(e);
    }
    if (fresh.length) await call(creds, 'POST', '/events/bulk?upsert=true&upsertOnUid=false&updatePlanApplied=false', fresh, f);
    // Se borran los días quitados y, en los días mandados, las carreras de Strider que ya no están (había 2, ahora 1).
    const keep = new Set(events.map(e => e.external_id));
    const ids = Object.keys(have).filter(ext => removeDays.includes(dayOf(ext)) || (sentDays.includes(dayOf(ext)) && !keep.has(ext))).map(ext => have[ext]);
    if (ids.length) await call(creds, 'PUT', '/events/bulk-delete', ids.map(id => ({ id })), f);
    return { created: fresh.length, updated, removed: ids.length };
  }

  /**
   * Sin ritmo de umbral para correr, Intervals no pasa los entrenos a Huawei ("no tiene pasos adecuados").
   * Si falta, pone el de tus zonas de Strider (segundos por km). Devuelve true si lo puso.
   */
  async function ensureThreshold(creds, secsPerKm, f) {
    const run = (await call(creds, 'GET', '/sport-settings', null, f) || []).find(s => (s.types || []).includes('Run'));
    if (!run || run.threshold_pace) return false;
    await call(creds, 'PUT', '/sport-settings/' + run.id, { threshold_pace: +(1000 / secsPerKm).toFixed(4) }, f);
    return true;
  }

  // ---------------------------------------------------------------- conexión con botón (OAuth + PKCE S256)
  async function challenge(verifier) {
    const c = root.crypto && root.crypto.subtle ? root.crypto : require('node:crypto').webcrypto;
    return b64url(new Uint8Array(await c.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  }

  async function loginUrl(verifier, state, clientId = CLIENT_ID) {
    const q = new URLSearchParams({ client_id: clientId, redirect_uri: REDIRECT, scope: 'CALENDAR:WRITE,SETTINGS:WRITE', state,
      code_challenge: await challenge(verifier), code_challenge_method: 'S256' });
    return 'https://intervals.icu/oauth/authorize?' + q;
  }

  async function exchange(code, verifier, clientId = CLIENT_ID, f) {
    const r = await net(f)('https://intervals.icu/api/oauth/token', { method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: clientId, code, code_verifier: verifier, redirect_uri: REDIRECT }).toString() });
    if (!r.ok) throw Object.assign(new Error('Intervals no aceptó la conexión. Toca «Conectar con Intervals» otra vez.'), { status: r.status });
    const j = await r.json();
    return { kind: 'oauth', token: j.access_token, athlete: (j.athlete && (j.athlete.name || j.athlete.id)) || '' };
  }

  // En el navegador: guardar el verificador mientras vas y vuelves de Intervals.
  async function startLogin() {
    const rnd = n => b64url(root.crypto.getRandomValues(new Uint8Array(n)));
    const v = rnd(48), st = rnd(12);
    sessionStorage.setItem('strider:pkce', JSON.stringify({ v, st }));
    location.href = await loginUrl(v, st);
  }

  /** Si la dirección trae ?code= de Intervals, termina la conexión. Si no, null. */
  async function finishLogin(url) {
    const u = new URL(url), code = u.searchParams.get('code');
    if (!code) return null;
    const saved = JSON.parse(sessionStorage.getItem('strider:pkce') || 'null');
    sessionStorage.removeItem('strider:pkce');
    if (!saved || saved.st !== u.searchParams.get('state')) throw new Error('La conexión con Intervals no coincide. Toca «Conectar con Intervals» otra vez.');
    return exchange(code, saved.v);
  }

  /** Quita el permiso de Strider en Intervals (solo con la conexión por botón). */
  async function disconnect(creds, f) {
    if (creds.kind === 'oauth') await net(f)('https://intervals.icu/api/v1/disconnect-app', { method: 'DELETE', headers: auth(creds) }).catch(() => {});
  }

  const api = { CLIENT_ID, OAUTH_ON, REDIRECT, auth, upsert, remove, readBack, sync, ensureThreshold, challenge, loginUrl, exchange, startLogin, finishLogin, disconnect };
  root.StriderIntervals = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
