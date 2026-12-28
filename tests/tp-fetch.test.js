// Pruebas del empaquetado de la semana de TrainingPeaks (marcador → Strider web).  Correr:  npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../app/assets/tp-fetch.js');

// Semana de ejemplo con la forma que devuelve striderTp(): 4 semanas, ~25 entrenos.
function sample(n = 25) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const day = new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10);
    out.push({
      day, sport: i % 5 === 4 ? 'swim' : 'run', title: 'Series ' + i,
      description: 'Calentamiento 15´ AER, 6×400 en UAN con 1´ trote, enfriamiento 10´ AEL. Hidrátate bien.',
      hours: 1.1, meters: 12000,
      structure: { blocks: [
        { type: 'step', reps: 1, steps: [{ name: 'Calentamiento AER', value: 15, unit: 'minute', cls: 'warmUp', min: 65, max: 78 }] },
        { type: 'repetition', reps: 6, steps: [
          { name: 'UAN', value: 400, unit: 'meter', cls: 'active', min: 98, max: 102 },
          { name: 'Trote', value: 1, unit: 'minute', cls: 'rest', min: 60, max: 70 }] },
        { type: 'step', reps: 1, steps: [{ name: 'Enfriamiento AEL', value: 10, unit: 'minute', cls: 'coolDown', min: 65, max: 75 }] },
      ] },
    });
  }
  return out;
}

test('pack/unpack devuelve exactamente la misma semana', async () => {
  const data = sample();
  const s = await T.pack(data);
  assert.ok(s.startsWith('z.'));
  assert.match(s, /^[a-z]\.[A-Za-z0-9_-]+$/);
  assert.deepEqual(await T.unpack(s), data);
});

test('sin CompressionStream (iOS viejo) empaqueta sin comprimir y unpack lo lee', async () => {
  const saved = globalThis.CompressionStream;
  globalThis.CompressionStream = undefined;
  try {
    const data = sample(3);
    const s = await T.pack(data);
    assert.ok(s.startsWith('j.'));
    assert.deepEqual(await T.unpack(s), data);
  } finally { globalThis.CompressionStream = saved; }
});

test('una semana de 25 entrenos cabe en menos de 30000 caracteres', async () => {
  assert.ok((await T.pack(sample(25))).length < 30000);
});

test('unpack rechaza algo que no es una semana', async () => {
  await assert.rejects(() => T.unpack('x.nada'));
});
