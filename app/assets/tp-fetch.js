// Strider · lee tu semana de TrainingPeaks con la sesión que tengas abierta (no guarda contraseñas).
// Lo usan Android (lo evalúa dentro de su TrainingPeaks) y el marcador de la versión web (tp.js).
// Además empaqueta la semana para pasarla a Strider web en la dirección (#tp=…).
(function (root) {
  'use strict';

  /** 1 semana atrás y 3 adelante. Lanza 'login' si no hay sesión. Corre en app.trainingpeaks.com. */
  async function striderTp() {
    const d = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
    const tr = await fetch('https://tpapi.trainingpeaks.com/users/v3/token', { credentials: 'include' });
    if (!tr.ok) throw 'login';
    const tok = await tr.json();
    if (!tok.token) throw 'login';
    const H = { Authorization: 'Bearer ' + tok.token.access_token };
    const u = await (await fetch('https://tpapi.trainingpeaks.com/users/v3/user', { headers: H })).json();
    const aid = u.user.personId || u.user.userId;
    const w = await (await fetch(`https://tpapi.trainingpeaks.com/fitness/v6/athletes/${aid}/workouts/${d(-7)}/${d(21)}`, { headers: H })).json();
    // 1 natación, 2 bici, 3 carrera, 8 MTB, 13 caminata; cualquier otro (hike, fuerza…) como "other"; 7 = día libre.
    const SP = { 1: 'swim', 2: 'bike', 3: 'run', 8: 'bike', 13: 'walk' };
    return w.filter(x => x.workoutTypeValueId !== 7).map(x => {
      const s = typeof x.structure === 'string' ? JSON.parse(x.structure) : x.structure;
      return {
        day: x.workoutDay.slice(0, 10), sport: SP[x.workoutTypeValueId] || 'other', title: x.title, description: x.description,
        hours: x.totalTimePlanned, meters: x.distancePlanned,
        structure: s && { blocks: s.structure.map(b => ({ type: b.type, reps: b.length && b.length.value, steps: b.steps.map(t => ({
          name: t.name, value: t.length.value, unit: t.length.unit, cls: t.intensityClass,
          min: t.targets[0] && t.targets[0].minValue, max: t.targets[0] && t.targets[0].maxValue,
        })) })) },
      };
    });
  }

  // base64url sin relleno (cabe en una dirección sin escapar nada).
  const b64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const unb64 = s => { const t = atob(s.replace(/-/g, '+').replace(/_/g, '/')); const u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u; };
  const pipe = async (bytes, Stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new Stream('deflate-raw'))).arrayBuffer());

  /** 'z.' + comprimido; 'j.' + sin comprimir donde no hay CompressionStream (Safari antes de iOS 16.4). */
  async function pack(data) {
    const raw = new TextEncoder().encode(JSON.stringify(data));
    return typeof CompressionStream === 'function' ? 'z.' + b64(await pipe(raw, CompressionStream)) : 'j.' + b64(raw);
  }

  async function unpack(s) {
    const [kind, body] = [String(s).slice(0, 2), String(s).slice(2)];
    if (kind !== 'z.' && kind !== 'j.') throw new Error('No es una semana de Strider');
    const bytes = kind === 'z.' ? await pipe(unb64(body), DecompressionStream) : unb64(body);
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  root.striderTp = striderTp;
  root.StriderTp = { pack, unpack };
  if (typeof module !== 'undefined' && module.exports) module.exports = { striderTp, pack, unpack };
})(typeof window !== 'undefined' ? window : globalThis);
