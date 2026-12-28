// Pruebas de la conversión TrainingPeaks → rutina de Huawei Health.  Correr:  node --test tests
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../app/assets/plan.js');

const { mmss, fmt } = P;
const step = (name, value, unit, min, max, cls = 'active') => ({ name, value, unit, cls, min, max });
const one = (...steps) => ({ type: 'step', reps: 1, steps });
const rep = (reps, ...steps) => ({ type: 'repetition', reps, steps });
const workout = (...blocks) => ({ day: '2027-01-05', sport: 'run', title: 'Series', description: 'Series de 400', structure: { blocks } });

// Zonas de ejemplo, escritas a mano como lo haría cualquier persona en "Mis zonas".
const MINE = {
  thr: '4:30',
  zones: [
    { k: 'Z2', name: 'Fondo', pace: ['5:10', '5:40'], pct: [70, 85] },
    { k: 'Z1', name: 'Suave', pace: ['5:40', '6:30'], pct: [0, 70], alias: ['regenerativo'] },
    { k: 'Z4', name: 'Umbral', pace: ['4:20', '4:35'], pct: [95, 103] },
    { k: 'Z3', name: 'Tempo', pace: ['4:40', '5:05'], pct: [85, 95] },
    { k: 'Z5', name: 'VO2', pace: ['3:50', '4:15'], pct: [103, 130], alias: ['VO2MAX', 'series'] },
  ],
};

test('las zonas se ordenan de la más lenta a la más rápida', () => {
  const cfg = P.normalizeCfg(MINE);
  assert.deepEqual(cfg.zones.map(z => z.k), ['Z1', 'Z2', 'Z3', 'Z4', 'Z5']);
});

test('normalizeCfg arregla rangos al revés, nombres raros y duplicados', () => {
  const cfg = P.normalizeCfg({
    thr: 'abc',
    zones: [
      { k: ' fácil ', pace: ['6:00', '5:30'], pct: [80, 60], alias: 'trote, suave' },
      { k: 'FACIL', pace: ['5:00', '5:10'] },
      { k: '', pace: ['5:00', '5:10'] },
      { k: 'sin ritmo', pace: ['x', '5:10'] },
    ],
  });
  assert.equal(cfg.thr, '');
  assert.equal(cfg.zones.length, 2);
  assert.deepEqual(cfg.zones[0], { k: 'FACIL', name: '', pace: ['5:30', '6:00'], pct: [60, 80], alias: ['TROTE', 'SUAVE'], c: cfg.zones[0].c });
  assert.equal(cfg.zones[1].k, 'SINRITMO');
  assert.equal(cfg.zones[1].pace, null);
  assert.equal(P.normalizeCfg(null), null);
});

test('el nombre de la zona en el paso manda (sin importar mayúsculas ni acentos)', () => {
  const pl = P.Planner(MINE);
  const [b] = pl.convert(workout(one(step('Rodaje en z2', 30, 'minute', 60, 70))));
  assert.equal(b.zone, 'Z2');
  assert.deepEqual(b.pace, [mmss('5:10'), mmss('5:40')]);
});

test('los alias sirven como nombre de zona', () => {
  const pl = P.Planner(MINE);
  assert.equal(pl.zoneByName('Regenerativo'), 'Z1');
  assert.equal(pl.zoneByName('8 x 400 series'), 'Z5');
  assert.equal(pl.zoneByName('nada que ver'), null);
});

test('sin nombre de zona se usa el % del umbral de TrainingPeaks', () => {
  const pl = P.Planner(MINE);
  assert.equal(pl.zoneByPct(65), 'Z1');
  assert.equal(pl.zoneByPct(85), 'Z2');
  assert.equal(pl.zoneByPct(90), 'Z3');
  assert.equal(pl.zoneByPct(100), 'Z4');
  assert.equal(pl.zoneByPct(150), 'Z5');      // más rápido que todo: la más rápida
  const blocks = pl.convert(workout(one(step('', 10, 'minute', 60, 70)), rep(5, step('', 400, 'meter', 100, 105), step('', 2, 'minute', 60, 65)), one(step('', 10, 'minute', 60, 70))));
  assert.equal(blocks[1].reps, 5);
  assert.deepEqual(blocks[1].steps.map(s => s.zone), ['Z5', 'Z1']);
});

test('calentamiento, series y relajación', () => {
  const pl = P.Planner(MINE);
  const b = pl.convert(workout(one(step('Calentar', 15, 'minute', 60, 70)), rep(4, step('Z4', 1, 'kilometer', 95, 100), step('PAUSA', 1, 'minute')), one(step('Soltar', 10, 'minute', 60, 70))));
  assert.equal(b[0].type, 'Calentamiento');
  assert.equal(b[1].steps[0].type, 'Carrera');
  assert.equal(b[1].steps[0].kind, 'Distancia');
  assert.equal(b[1].steps[0].value, 1000);
  assert.equal(b[1].steps[1].type, 'Descanso');
  assert.equal(b[1].steps[1].pace, null);         // la pausa total va sin ritmo
  assert.equal(b[2].type, 'Relajación');
  assert.equal(pl.minutes(b), 15 + 4 + 10);
});

test('en el calentamiento gana la zona más suave entre el nombre y el %', () => {
  const pl = P.Planner(MINE);
  const b = pl.convert(workout(one(step('Z3', 15, 'minute', 60, 70)), one(step('Z4', 20, 'minute', 95, 100)), one(step('Z1-Z2', 10, 'minute', 85, 92))));
  assert.equal(b[0].zone, 'Z1');   // dice Z3 pero el coach puso 70 %: Z1
  assert.equal(b[2].zone, 'Z2');   // la más rápida del nombre (Z2) contra el % (Z3): Z2
});

test('el trote de recuperación va en la zona que diga o en la más lenta', () => {
  const pl = P.Planner(MINE);
  const b = pl.convert(workout(one(step('Z2', 10, 'minute')), rep(3, step('Z5', 400, 'meter'), step('trote', 200, 'meter', 0, 0, 'rest'), step('trote z2', 1, 'minute', 0, 0, 'rest')), one(step('Z1', 5, 'minute'))));
  assert.equal(b[1].steps[1].zone, 'Z1');
  assert.equal(b[1].steps[2].zone, 'Z2');
});

test('caminata y pasos sin datos', () => {
  const pl = P.Planner(MINE);
  const b = pl.convert(workout(one(step('Caminata', 5, 'minute')), one(step('', 20, 'minute')), one(step('Caminata', 5, 'minute'))));
  assert.equal(b[0].type, 'Caminata');
  assert.equal(b[0].pace, null);
  assert.equal(b[1].zone, null);                  // sin nombre ni %: sin ritmo
  assert.equal(b[1].pace, null);
});

test('distancias en millas y metros raros se redondean a 50 m', () => {
  const pl = P.Planner(MINE);
  const b = pl.convert(workout(one(step('Z2', 1, 'mile')), one(step('Z5', 437, 'meter')), one(step('Z2', 3, 'meter'))));
  assert.deepEqual(b.map(s => s.value), [1600, 450, 50]);
});

test('modo exacto: el ritmo sale del % y tu umbral cuando el paso no nombra zona', () => {
  const pl = P.Planner({ ...MINE, exact: true });
  const [, s] = pl.convert(workout(one(step('Z1', 10, 'minute')), one(step('', 1, 'kilometer', 100, 105)), one(step('Z1', 10, 'minute'))));
  assert.deepEqual(s.pace, [P.paceAt('4:30', 105), P.paceAt('4:30', 100)]);
  assert.equal(fmt(s.pace[1]), '4:30');
  const [, named] = pl.convert(workout(one(step('Z1', 10, 'minute')), one(step('Z3', 1, 'kilometer', 100, 105)), one(step('Z1', 10, 'minute'))));
  assert.deepEqual(named.pace, [mmss('4:40'), mmss('5:05')]);   // si nombra zona, manda la zona
});

test('rutina de caminata/hike: todo sin ritmo', () => {
  const pl = P.Planner(MINE);
  const p = pl.planWalk({ ...workout(one(step('Z2', 30, 'minute')), one(step('PAUSA', 2, 'minute'))), sport: 'walk' });
  assert.deepEqual(p.blocks.map(s => [s.type, s.pace]), [['Caminata', null], ['Descanso', null]]);
});

test('el nombre de la rutina lleva el día y cabe en Huawei Health', () => {
  const pl = P.Planner(MINE);
  const p = pl.plan({ ...workout(one(step('Z2', 30, 'minute'))), title: 'Un título larguísimo que no cabe en la pantalla del reloj' });
  assert.ok(p.name.startsWith('05/01 '));
  assert.ok(p.name.length <= 40);
});

test('progresivos: 1 min de pausa total antes y 1 min después; sus pausas internas se respetan', () => {
  const pl = P.Planner(MINE);
  // Como los carga el coach: 6 × (progresivo 15 s + PAUSA TOTAL 15 s) entre el calentamiento y las series.
  const b = pl.convert(workout(one(step('Z2', 12, 'minute')), rep(6, step('PROGRESIVO', 15, 'second'), step('PAUSA TOTAL', 15, 'second')),
    rep(3, step('Z4', 1500, 'meter'), step('PAUSA TOTAL', 150, 'second')), one(step('Z1', 10, 'minute'))));
  assert.deepEqual(b.map(x => x.reps ? x.reps + 'x' : x.type + ' ' + x.value), ['Calentamiento 720', 'Descanso 60', '6x', 'Descanso 60', '3x', 'Relajación 600']);
  assert.deepEqual(b[2].steps.map(s => [s.type, s.value]), [['Carrera', 15], ['Descanso', 15]]);
  assert.equal(b[2].steps[1].pace, null);
  const aer = P.Planner(P.coachCfg()).convert(workout(one(step('AEL', 12, 'minute')), rep(6, step('PROGRESIVO', 15, 'second'), step('PAUSA TOTAL', 15, 'second')), one(step('AEL', 10, 'minute'))));
  assert.equal(aer[2].steps[0].zone, 'AEI');   // en la plantilla AER, PROGRESIVO es otro nombre de AEI
});

test('progresivos al final o con pausa ya puesta: no se duplica', () => {
  const pl = P.Planner(MINE);
  const end = pl.convert(workout(one(step('Z2', 20, 'minute')), rep(4, step('Progresivo', 100, 'meter'), step('PAUSA', 1, 'minute'))));
  assert.deepEqual(end.map(x => x.reps ? x.reps + 'x' : x.type), ['Calentamiento', 'Descanso', '4x']);
  const had = pl.convert(workout(one(step('Z2', 20, 'minute')), one(step('PAUSA', 2, 'minute')), rep(4, step('Progresivo', 100, 'meter')), one(step('PAUSA', 2, 'minute')), one(step('Z1', 5, 'minute'))));
  assert.deepEqual(had.map(x => x.reps ? x.reps + 'x' : x.type + ' ' + x.value), ['Calentamiento 1200', 'Descanso 120', '4x', 'Descanso 120', 'Relajación 300']);
});

test('caminata y hike no llevan las pausas de progresivos', () => {
  const pl = P.Planner(MINE);
  const b = pl.convert(workout(one(step('Z2', 20, 'minute')), rep(4, step('Progresivo', 100, 'meter')), one(step('Z1', 5, 'minute'))), false);
  assert.equal(b.length, 3);
});

test('la huella de ritmos cambia si cambias una zona', () => {
  const w = workout(one(step('Z2', 30, 'minute')));
  const a = P.Planner(MINE), b = P.Planner({ ...MINE, zones: MINE.zones.map(z => z.k === 'Z2' ? { ...z, pace: ['5:05', '5:40'] } : z) });
  assert.notEqual(a.paceSig(a.convert(w)), b.paceSig(b.convert(w)));
  assert.equal(a.paceSig(a.convert(w)), P.Planner(MINE).paceSig(P.Planner(MINE).convert(w)));
});

test('zonas desde el umbral: rangos ordenados y sin huecos raros', () => {
  for (const t of Object.keys(P.TEMPLATES)) {
    const zs = P.normalizeCfg({ zones: P.zonesFromThreshold('4:00', t) }).zones;
    zs.forEach(z => assert.ok(mmss(z.pace[0]) < mmss(z.pace[1]), z.k));
    for (let i = 1; i < zs.length; i++) assert.ok(mmss(zs[i].pace[1]) < mmss(zs[i - 1].pace[1]), t + ' ' + zs[i].k);
  }
  const z4 = P.zonesFromThreshold('4:00', 'z5').find(z => z.k === 'Z4');
  assert.ok(mmss(z4.pace[0]) <= 240 && mmss(z4.pace[1]) >= 240);   // el umbral cae en Z4
});

test('la configuración de versiones viejas se conserva', () => {
  const cfg = P.migrate({ AER: ['5:00', '6:00'], AEL: ['4:23', '5:08'] });
  assert.deepEqual(cfg.zones.find(z => z.k === 'AER').pace, ['5:00', '6:00']);
  assert.equal(cfg.zones.length, 6);
  const fresh = P.migrate(null, false);                    // persona nueva: arranca con las del coach
  assert.deepEqual(fresh.zones.map(z => z.k + ' ' + z.pace.join('-')),
    ['AER 4:56-6:00', 'AEL 4:23-5:08', 'AEM 4:03-4:33', 'UAN 3:49-4:13', 'AEI 3:23-3:58', 'PAE 3:00-3:32']);
  assert.equal(fresh.thr, '3:56');
  assert.deepEqual(P.migrate(MINE).zones.map(z => z.k), ['Z1', 'Z2', 'Z3', 'Z4', 'Z5']);
});

test('sin zonas configuradas no truena: pasos sin ritmo', () => {
  const pl = P.Planner(null);
  const b = pl.convert(workout(one(step('Z2', 30, 'minute', 60, 70))));
  assert.equal(b[0].pace, null);
  assert.equal(b[0].zone, null);
});

// ---------------------------------------------------------------- Intervals.icu (versión web)
// Lo que Huawei acepta desde Intervals (probado por temari con un Watch Fit 4): cada paso con un RANGO de ritmo,
// nunca intensity=rest ni pasos sin objetivo; "m" son minutos, así que la distancia va en km.
const SLOW = [mmss('5:40'), mmss('6:30')];          // la zona más lenta de MINE (Z1)
const lines = txt => txt.split('\n').filter(l => l.startsWith('- '));

test('toIntervals: calentamiento, carrera y relajación con su intensidad y rango de ritmo', () => {
  const pl = P.Planner(MINE);
  const w = workout(one(step('Calentar Z1', 15, 'minute')), one(step('Fondo Z2', 30, 'minute')), one(step('Soltar Z1', 10, 'minute')));
  const L = lines(P.toIntervals(pl.plan(w), SLOW));
  assert.deepEqual(L, [
    '- Calentar 15m 5:40-6:30/km Pace intensity=warmup',
    '- Fondo 30m 5:10-5:40/km Pace intensity=active',
    '- Soltar 10m 5:40-6:30/km Pace intensity=cooldown',
  ]);
});

test('toIntervals: 400 m van como 0.4km, nunca como 400m (serían minutos)', () => {
  const pl = P.Planner(MINE);
  const txt = P.toIntervals(pl.plan(workout(one(step('Z4', 400, 'meter')), one(step('Z1', 1.25, 'kilometer')))), SLOW);
  assert.match(txt, / 0\.4km /);
  assert.match(txt, / 1\.25km /);
  assert.doesNotMatch(txt, / 400m /);
});

test('toIntervals: 6×(400 m + 1 min trote) es un bloque "6x" con 2 pasos', () => {
  const pl = P.Planner(MINE);
  const txt = P.toIntervals(pl.plan(workout(one(step('Z1', 10, 'minute')), rep(6, step('Z5', 400, 'meter'), step('trote Z1', 1, 'minute', 0, 0, 'rest')), one(step('Z1', 10, 'minute')))), SLOW);
  const parts = txt.split('\n');
  const i = parts.indexOf('6x');
  assert.ok(i > 0, txt);
  assert.equal(parts[i - 1], '');
  assert.equal(parts[i + 1], '- 0.4km 3:50-4:15/km Pace intensity=active');
  assert.equal(parts[i + 2], '- trote 1m 5:40-6:30/km Pace intensity=active');
  assert.equal(parts[i + 3], '');
});

test('toIntervals: una serie de un solo paso se escribe repetida (Huawei ignora la repetición)', () => {
  const pl = P.Planner(MINE);
  const txt = P.toIntervals(pl.plan(workout(rep(3, step('Z4', 1, 'kilometer')))), SLOW);
  assert.doesNotMatch(txt, /^3x$/m);
  assert.equal(lines(txt).length, 3);
});

test('toIntervals: PAUSA va como recuperación muy lenta, nunca intensity=rest', () => {
  const pl = P.Planner(MINE);
  const txt = P.toIntervals(pl.plan(workout(rep(4, step('Z4', 1, 'kilometer'), step('PAUSA', 90, 'second')))), SLOW);
  assert.match(txt, /^- PAUSA 1m30s 10:00-15:00\/km Pace intensity=recovery$/m);
  assert.doesNotMatch(txt, /intensity=rest/);
});

test('toIntervals: un paso sin zona usa el rango de la zona más lenta', () => {
  const pl = P.Planner({ zones: [{ k: 'Z2', pace: ['5:10', '5:40'] }] });
  const txt = P.toIntervals(pl.plan(workout(one(step('libre', 20, 'minute')))), SLOW);
  assert.deepEqual(lines(txt), ['- libre 20m 5:40-6:30/km Pace intensity=active']);
});

test('toIntervals: el tiempo largo va como 1h2m30s', () => {
  const pl = P.Planner(MINE);
  const txt = P.toIntervals(pl.plan(workout(one(step('Z2', 3750, 'second')))), SLOW);
  assert.match(txt, /^- 1h2m30s /m);
});

test('toIntervals: el texto del paso no lleva números ni zonas que Intervals leería como objetivo', () => {
  const pl = P.Planner(MINE);
  const txt = P.toIntervals(pl.plan(workout(one(step('8x400 en Z5 rápido', 400, 'meter')))), SLOW);
  assert.deepEqual(lines(txt), ['- en rápido 0.4km 3:50-4:15/km Pace intensity=active']);
});

test('toIntervals: la descripción va arriba, sin "6x" que Intervals lea como serie', () => {
  const pl = P.Planner(MINE);
  const w = { ...workout(one(step('Z2', 30, 'minute'))), description: '6x400 al final\n- ojo' };
  const txt = P.toIntervals(pl.plan(w), SLOW);
  const first = txt.split('\n')[0];
  assert.equal(first, '6 por 400 al final / ojo');
  assert.equal(txt.split('\n')[1], '');
});

test('intervalsEvent: id externo por día, tipo Run o Walk', () => {
  const pl = P.Planner(MINE);
  const w = workout(one(step('Z2', 30, 'minute')));
  const e = P.intervalsEvent(pl.plan(w), '2027-01-05', SLOW, 'run');
  assert.deepEqual({ ...e, description: undefined }, {
    category: 'WORKOUT', type: 'Run', start_date_local: '2027-01-05T00:00:00', name: '05/01 Series',
    description: undefined, external_id: 'strider-2027-01-05',
  });
  assert.equal(P.intervalsEvent(pl.planWalk(w), '2027-01-05', SLOW, 'walk').type, 'Walk');
});

test('sentDiff: cambió si el coach editó; quitado si ya no está (solo de hoy en adelante)', () => {
  const a = { ...workout(one(step('Z2', 30, 'minute'))), day: '2027-01-05' };
  const b = { ...workout(one(step('Z2', 30, 'minute'))), day: '2027-01-06' };
  const sent = { '2027-01-05': '04/01 10:00', '2027-01-06': '04/01 10:00', '2027-01-07': '04/01 10:00', '2027-01-02': '01/01 10:00' };
  const sig = { '2027-01-05': P.workoutSig(a), '2027-01-06': P.workoutSig(b) };
  const edited = { ...b, title: 'Otra cosa' };
  const d = P.sentDiff([a, edited], sent, sig, '2027-01-04');
  assert.deepEqual(d.changed, ['2027-01-06']);
  assert.deepEqual(d.removed, ['2027-01-07']);           // el 02 ya pasó: no se toca
});

test('sentOf: el entreno que se manda ese día es la carrera, aunque antes haya bici', () => {
  const bike = { ...workout(one(step('Z2', 60, 'minute'))), day: '2027-01-05', sport: 'bike' };
  const run = { ...workout(one(step('Z2', 30, 'minute'))), day: '2027-01-05', sport: 'run', title: 'Trote' };
  const walk = { ...workout(one(step('Z1', 30, 'minute'))), day: '2027-01-05', sport: 'walk', title: 'Caminata' };
  assert.equal(P.sentOf([bike, walk, run], '2027-01-05').title, 'Trote');
  assert.equal(P.sentOf([bike, walk], '2027-01-05').title, 'Caminata');
  assert.equal(P.sentOf([bike], '2027-01-05'), null);
});

test('intervalsEvent: la segunda carrera del mismo día lleva su propio id (strider-<día>-2)', () => {
  const pl = P.Planner(MINE);
  const w = workout(one(step('Z2', 30, 'minute')));
  assert.equal(P.intervalsEvent(pl.plan(w), '2027-01-05', SLOW, 'run', 1).external_id, 'strider-2027-01-05');
  assert.equal(P.intervalsEvent(pl.plan(w), '2027-01-05', SLOW, 'run', 2).external_id, 'strider-2027-01-05-2');
});
