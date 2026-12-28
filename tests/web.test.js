// Pruebas del puente del navegador (web.js): el mismo "Android" que usa la interfaz, pero con Intervals.  Correr:  npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../app/assets/plan.js');
const T = require('../app/assets/tp-fetch.js');
const W = require('../app/assets/web.js');

const store = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), m }; };
const step = (name, value, unit) => ({ name, value, unit, cls: 'active' });
const run = (day, title = 'Series') => ({ day, sport: 'run', title, description: '', structure: { blocks: [{ type: 'step', reps: 1, steps: [step('AEM', 30, 'minute')] }] } });

// Intervals falso: guarda lo que se le pide.
function fakeIntervals(fail) {
  const log = { upsert: [], remove: [] };
  return {
    log,
    sync: async (c, ev, days) => {
      if (fail) throw Object.assign(new Error(fail.msg), { status: fail.status });
      if (ev.length) log.upsert.push(ev);
      if (days.length) log.remove.push(days);
      return { created: ev.length, updated: 0, removed: days.length };
    },
    readBack: async () => [],
    ensureThreshold: async (c, secs) => { log.thr = secs; return true; },
    startLogin: async () => {}, finishLogin: async () => null, disconnect: async () => {},
  };
}

function make({ intervals = fakeIntervals(), hash = '', today = '2027-01-04' } = {}) {
  const ls = store();
  const loc = { hash, search: '', pathname: '/strider/app/', href: 'https://cxrlind7.github.io/strider/app/' + hash };
  const hist = { replaceState: (a, b, url) => { loc.hash = ''; loc.href = 'https://cxrlind7.github.io' + url; } };
  const A = W.create({ storage: ls, intervals, location: loc, history: hist, today: () => today, plan: P, tp: T, notify: () => {} });
  return { A, ls, loc, intervals };
}
const until = async (A, ms = 1000) => { const t = Date.now(); while (JSON.parse(A.job()).running && Date.now() - t < ms) await new Promise(r => setTimeout(r, 5)); return JSON.parse(A.job()); };
const connect = A => A.intervalsKey('k123');
const planOf = (w, today) => { const pl = P.Planner(P.coachCfg()); return { ...pl.plan(w), keep: [], forget: [], cleanup: true }; };

test('data() devuelve la semana guardada con lo cambiado y lo quitado', async () => {
  const { A, ls } = make();
  ls.setItem('strider:workouts', JSON.stringify([run('2027-01-05'), run('2027-01-06', 'Nuevo título')]));
  ls.setItem('strider:sent', JSON.stringify({ '2027-01-05': 'x', '2027-01-06': 'x', '2027-01-07': 'x' }));
  ls.setItem('strider:sentsig', JSON.stringify({ '2027-01-05': P.workoutSig(run('2027-01-05')), '2027-01-06': P.workoutSig(run('2027-01-06')) }));
  const d = JSON.parse(A.data());
  assert.equal(d.today, '2027-01-04');
  assert.equal(d.workouts.length, 2);
  assert.deepEqual(d.changed, ['2027-01-06']);
  assert.deepEqual(d.removed, ['2027-01-07']);
  assert.equal(d.demo, false);
});

test('al abrir con #tp= guarda la semana, limpia la dirección y avisa a la interfaz', async () => {
  const week = [run('2027-01-05')];
  const { A, ls, loc } = make({ hash: '#tp=' + await T.pack(week) });
  let told = 0;
  await A.init({ onTpData: () => told++ });
  assert.deepEqual(JSON.parse(ls.getItem('strider:workouts')), week);
  assert.ok(ls.getItem('strider:updated'));
  assert.equal(loc.hash, '');
  assert.equal(told, 1);
  assert.equal(JSON.parse(A.settings()).tp, true);
});

test('sin Intervals conectado, mandar avisa en vez de empezar', () => {
  const { A } = make();
  assert.match(A.send(JSON.stringify(planOf(run('2027-01-05'))), '2027-01-05'), /conecta Intervals/i);
  assert.equal(JSON.parse(A.job()).running, false);
});

test('mandar: corre, sube el evento y lo marca como mandado', async () => {
  const { A, ls, intervals } = make();
  connect(A);
  ls.setItem('strider:workouts', JSON.stringify([run('2027-01-05')]));
  assert.equal(A.send(JSON.stringify(planOf(run('2027-01-05'))), '2027-01-05'), '');
  assert.equal(JSON.parse(A.job()).running, true);
  const j = await until(A);
  assert.equal(j.ok, true);
  assert.equal(intervals.log.upsert[0][0].external_id, 'strider-2027-01-05');
  assert.match(intervals.log.upsert[0][0].description, /intensity=active/);
  assert.ok(JSON.parse(A.data()).sent['2027-01-05']);
});

test('mandar con 401: termina con "Vuelve a conectar Intervals" y no marca nada', async () => {
  const { A, ls } = make({ intervals: fakeIntervals({ status: 401, msg: 'Vuelve a conectar Intervals' }) });
  connect(A);
  ls.setItem('strider:workouts', JSON.stringify([run('2027-01-05')]));
  A.send(JSON.stringify(planOf(run('2027-01-05'))), '2027-01-05');
  const j = await until(A);
  assert.equal(j.ok, false);
  assert.equal(j.step, 'Vuelve a conectar Intervals');
  assert.equal(j.report, true);
  assert.deepEqual(JSON.parse(A.data()).sent, {});
  assert.equal(JSON.parse(A.status()).intervals, false);     // vuelve la tarjeta de conectar
});

test('mandar dos veces usa el mismo id externo (Intervals reemplaza, no duplica)', async () => {
  const { A, ls, intervals } = make();
  connect(A);
  ls.setItem('strider:workouts', JSON.stringify([run('2027-01-05')]));
  A.send(JSON.stringify(planOf(run('2027-01-05'))), '2027-01-05'); await until(A);
  A.send(JSON.stringify(planOf(run('2027-01-05'))), '2027-01-05'); await until(A);
  assert.equal(intervals.log.upsert.length, 2);
  assert.equal(intervals.log.upsert[0][0].external_id, intervals.log.upsert[1][0].external_id);
});

test('lo que el coach quitó se borra de Intervals, pero nunca días pasados', async () => {
  const { A, ls, intervals } = make();
  connect(A);
  ls.setItem('strider:workouts', JSON.stringify([run('2027-01-05')]));
  ls.setItem('strider:sent', JSON.stringify({ '2027-01-02': 'x', '2027-01-06': 'x' }));
  A.send(JSON.stringify({ ...planOf(run('2027-01-05')), forget: ['2027-01-02', '2027-01-06'] }), '2027-01-05');
  await until(A);
  assert.deepEqual(intervals.log.remove.flat(), ['2027-01-06']);
  const sent = JSON.parse(A.data()).sent;
  assert.equal(sent['2027-01-06'], undefined);
  assert.ok(sent['2027-01-02']);
});

test('mandar la semana sube todas las carreras en una sola llamada', async () => {
  const { A, ls, intervals } = make();
  connect(A);
  ls.setItem('strider:workouts', JSON.stringify([run('2027-01-05'), run('2027-01-07')]));
  const items = ['2027-01-05', '2027-01-07'].map(day => ({ day, plan: planOf(run(day)) }));
  assert.equal(A.sendMany(JSON.stringify(items)), '');
  const j = await until(A);
  assert.equal(j.ok, true);
  assert.deepEqual(intervals.log.upsert[0].map(e => e.external_id), ['strider-2027-01-05', 'strider-2027-01-07']);
});

test('una caminata va como Walk', async () => {
  const { A, ls, intervals } = make();
  connect(A);
  const w = { ...run('2027-01-05'), sport: 'walk' };
  ls.setItem('strider:workouts', JSON.stringify([w]));
  A.send(JSON.stringify({ ...P.Planner(P.coachCfg()).planWalk(w), keep: [], forget: [] }), '2027-01-05');
  await until(A);
  assert.equal(intervals.log.upsert[0][0].type, 'Walk');
});

test('zonas y perfil se guardan en el navegador', () => {
  const { A } = make();
  A.setZones('{"zones":[]}');
  assert.equal(A.zones(), '{"zones":[]}');
  A.setSetting('profile', 'run');
  assert.equal(JSON.parse(A.settings()).profile, 'run');
  A.setSetting('profile', 'nada');
  assert.equal(JSON.parse(A.settings()).profile, 'run');
});

test('desconectar Intervals deja el chip en "falta"', () => {
  const { A } = make();
  connect(A);
  assert.equal(JSON.parse(A.status()).intervals, true);
  A.intervalsDisconnect();
  assert.equal(JSON.parse(A.status()).intervals, false);
});

test('día con bici antes de la carrera: va como Run y no queda "Cambió"', async () => {
  const { A, ls, intervals } = make();
  connect(A);
  const bike = { ...run('2027-01-05', 'Rodillo'), sport: 'bike' };
  const r = run('2027-01-05', 'Trote');
  ls.setItem('strider:workouts', JSON.stringify([bike, r]));
  A.send(JSON.stringify(planOf(r)), '2027-01-05');
  await until(A);
  assert.equal(intervals.log.upsert[0][0].type, 'Run');
  assert.deepEqual(JSON.parse(A.data()).changed, []);
});

test('quitar de Intervals con 401: avisa y regresa la tarjeta de conectar', async () => {
  const { A } = make({ intervals: fakeIntervals({ status: 401, msg: 'Vuelve a conectar Intervals' }) });
  connect(A);
  assert.equal(A.cleanup(JSON.stringify({ day: '2027-01-05', keep: [], forget: ['2027-01-06'] })), '');
  const j = await until(A);
  assert.equal(j.ok, false);
  assert.equal(j.step, 'Vuelve a conectar Intervals');
  assert.equal(JSON.parse(A.status()).intervals, false);
});

test('quitar mientras se está mandando no pisa el envío', async () => {
  const { A, ls } = make();
  connect(A);
  ls.setItem('strider:workouts', JSON.stringify([run('2027-01-05')]));
  A.send(JSON.stringify(planOf(run('2027-01-05'))), '2027-01-05');
  assert.match(A.cleanup(JSON.stringify({ day: '2027-01-05', keep: [], forget: ['2027-01-06'] })), /Espera/);
  await until(A);
});

test('dos carreras el mismo día: ids distintos y se mandan las dos', async () => {
  const { A, ls, intervals } = make();
  connect(A);
  const a = run('2027-01-07', 'Escaleras'), b = run('2027-01-07', 'Reto final');
  ls.setItem('strider:workouts', JSON.stringify([a, b]));
  A.sendMany(JSON.stringify([{ day: '2027-01-07', plan: planOf(a) }, { day: '2027-01-07', plan: planOf(b) }]));
  const j = await until(A);
  assert.equal(j.ok, true);
  assert.deepEqual(intervals.log.upsert[0].map(e => e.external_id), ['strider-2027-01-07', 'strider-2027-01-07-2']);
});

test('antes de mandar, Strider se asegura de que Intervals tenga ritmo de umbral (el de tus zonas)', async () => {
  const { A, ls, intervals } = make();
  connect(A);
  ls.setItem('strider:workouts', JSON.stringify([run('2027-01-05')]));
  A.send(JSON.stringify(planOf(run('2027-01-05'))), '2027-01-05');
  await until(A);
  assert.equal(intervals.log.thr, P.mmss('3:56'));
});

test('olvidar semana también olvida lo mandado: al traerla otra vez nada sale "En Intervals" sin mandarlo', async () => {
  const { A, ls } = make();
  connect(A);
  ls.setItem('strider:workouts', JSON.stringify([run('2027-01-05')]));
  A.send(JSON.stringify(planOf(run('2027-01-05'))), '2027-01-05');
  await until(A);
  A.tpLogout();
  ls.setItem('strider:workouts', JSON.stringify([run('2027-01-05')]));
  assert.deepEqual(JSON.parse(A.data()).sent, {});
});

test('recordatorio semanal: cada domingo 7 pm con aviso, para traer la semana', () => {
  const { A } = make({ today: '2027-01-05' });   // martes
  const ics = A.reminderIcs('week');
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /DTSTART:20270110T190000\r\n/);         // el domingo siguiente
  assert.match(ics, /RRULE:FREQ=WEEKLY;BYDAY=SU\r\n/);
  assert.match(ics, /BEGIN:VALARM\r\nACTION:DISPLAY\r\n/);
  assert.match(ics, /SUMMARY:Trae tu semana a Strider/);
  assert.match(ics, /END:VCALENDAR\r\n$/);
});

test('avisos de días de carrera: solo lo mandado desde mañana (hoy a las 6 ya pasó), con id fijo por día', async () => {
  const { A, ls } = make({ today: '2027-01-05' });
  connect(A);
  ls.setItem('strider:workouts', JSON.stringify([run('2027-01-04'), run('2027-01-05'), run('2027-01-07'), run('2027-01-09')]));
  ls.setItem('strider:sent', JSON.stringify({ '2027-01-04': 'x', '2027-01-05': 'x', '2027-01-07': 'x' }));
  const ics = A.reminderIcs('runs');
  assert.deepEqual(ics.match(/DTSTART:\d+T\d+/g), ['DTSTART:20270107T060000']);
  assert.match(ics, /UID:strider-carrera-2027-01-07-0600@cxrlind7\.github\.io/);   // la hora va en el id: el iPhone no cambia un aviso que ya tiene
  assert.match(ics, /SUMMARY:Pasa tu carrera al reloj/);
  assert.equal((ics.match(/BEGIN:VALARM/g) || []).length, 1);
});

test('sin carreras mandadas no hay avisos que agregar', () => {
  const { A } = make({ today: '2027-01-05' });
  assert.equal(A.reminderIcs('runs'), '');
});

test('la hora de los avisos de carrera la elige el usuario (6:00 si no elige)', () => {
  const { A, ls } = make({ today: '2027-01-05' });
  ls.setItem('strider:workouts', JSON.stringify([run('2027-01-07')]));
  ls.setItem('strider:sent', JSON.stringify({ '2027-01-07': 'x' }));
  assert.equal(JSON.parse(A.settings()).remAt, '06:00');
  A.setSetting('remAt', '07:30');
  assert.equal(JSON.parse(A.settings()).remAt, '07:30');
  assert.match(A.reminderIcs('runs'), /DTSTART:20270107T073000/);
  A.setSetting('remAt', '25:99');                      // inválida: se queda la anterior
  assert.equal(JSON.parse(A.settings()).remAt, '07:30');
});
