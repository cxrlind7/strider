// Strider web · el mismo "Android" que usa la interfaz (index.html), pero en el navegador:
// guarda todo en el teléfono (localStorage), recibe la semana del marcador (#tp=…) y manda las carreras a Intervals.icu.
// En la app de Android no hace nada: ahí "Android" ya existe.
(function (root) {
  'use strict';

  const TP = 'https://app.trainingpeaks.com/';
  const VERSION = 'web';
  const pad = n => String(n).padStart(2, '0');
  const localDay = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const stamp = d => pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());

  // Recordatorios como archivo de calendario (.ics): el iPhone los agrega a Calendario y avisa solo, sin servidor.
  const icsEvent = (uid, day, hhmm, title, text, rrule) => ['BEGIN:VEVENT', 'UID:' + uid + '@cxrlind7.github.io',
    'DTSTAMP:' + day.replace(/-/g, '') + 'T000000', 'DTSTART:' + day.replace(/-/g, '') + 'T' + hhmm + '00',
    'DURATION:PT15M', ...(rrule ? ['RRULE:' + rrule] : []), 'SUMMARY:' + title, 'DESCRIPTION:' + text,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + title, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT'];
  const ics = events => events.length ? ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Strider//ES', ...events.flat(), 'END:VCALENDAR', ''].join('\r\n') : '';
  const addDay = (day, n) => { const d = new Date(day + 'T12:00:00'); d.setDate(d.getDate() + n); return localDay(d); };

  /** deps: storage, intervals, location, history, today(), plan (plan.js), tp (tp-fetch.js), notify(js) */
  function create(deps) {
    const S = deps.storage, IV = deps.intervals, P = deps.plan;
    const get = (k, def) => { try { const v = S.getItem('strider:' + k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } };
    const set = (k, v) => { try { v == null ? S.removeItem('strider:' + k) : S.setItem('strider:' + k, JSON.stringify(v)); } catch (e) { /* sin almacenamiento */ } };
    const today = () => deps.today ? deps.today() : localDay(new Date());

    let job = { running: false, ok: null, day: '', step: '', progress: 0, log: [], report: false };
    let reportText = '';

    function slowest() {
      const cfg = P.migrate(get('zonesRaw', null));
      const z = P.Planner(cfg).zones.find(x => x.pace);
      return z ? z.pace.map(P.mmss) : [P.mmss('6:00'), P.mmss('7:30')];
    }
    // Ritmo de umbral de tus zonas (el que pones en Mis zonas); sin umbral, el de la zona que cubre el 100 %.
    function thresholdSecs() {
      const cfg = P.migrate(get('zonesRaw', null)), pl = P.Planner(cfg);
      if (cfg && cfg.thr) return P.mmss(cfg.thr);
      const z = pl.get(pl.zoneByPct(100)) || pl.zones.find(x => x.pace);
      return z && z.pace ? Math.round((P.mmss(z.pace[0]) + P.mmss(z.pace[1])) / 2) : P.mmss('4:00');
    }
    const sportOf = day => (P.sentOf(get('workouts', []), day) || {}).sport || 'run';

    function progress(p, s) { job.progress = p; job.step = s; job.log.push(s); }
    // Error de Intervals: si ya no acepta la conexión, se olvida para que regrese la tarjeta de conectar.
    function fail(e) {
      if (e && (e.status === 401 || e.status === 403)) set('creds', null);
      finish(false, (e && e.message) || String(e));
    }
    function finish(ok, s) {
      job.running = false; job.ok = ok; job.step = s; job.log.push(s);
      if (ok) job.progress = 100;
      else {
        job.report = true;
        reportText = ['Strider web · reporte de error', 'Fecha: ' + new Date().toString(), 'Navegador: ' + (root.navigator ? navigator.userAgent : 'node'),
          'Error: ' + s, '', 'Pasos:', ...job.log.map(l => '  ' + l)].join('\n');
      }
    }

    /** items = [{day, plan}] — sube todo junto, borra lo que el coach quitó (de hoy en adelante) y marca como mandado. */
    function run(items, forget) {
      const creds = get('creds', null);
      if (!creds) return 'Primero conecta Intervals (tarjeta de arriba).';
      if (job.running) return 'Ya estoy mandando algo. Espera a que termine.';
      job = { running: true, ok: null, day: items[0].day, step: '', progress: 2, log: [], report: false };
      reportText = '';
      (async () => {
        try {
          const slow = slowest();
          const nth = {};                                            // 2 carreras el mismo día: strider-<día> y strider-<día>-2
          const events = items.map(i => P.intervalsEvent(i.plan, i.day, slow, sportOf(i.day), nth[i.day] = (nth[i.day] || 0) + 1));
          const gone = [...new Set(forget)].filter(d => d >= today() && !items.some(i => i.day === d));
          progress(10, 'Revisando tu cuenta de Intervals…');
          if (await IV.ensureThreshold(creds, thresholdSecs())) job.log.push('Puse tu ritmo de umbral en Intervals (de tus zonas)');
          progress(20, items.length > 1 ? `Mandando ${items.length} entrenos a Intervals…` : 'Mandando a Intervals…');
          await IV.sync(creds, events, gone);
          const sent = get('sent', {}), sig = get('sentsig', {}), ws = get('workouts', []);
          items.forEach(i => { sent[i.day] = stamp(new Date()); const w = P.sentOf(ws, i.day); if (w) sig[i.day] = P.workoutSig(w); });
          gone.forEach(d => { delete sent[d]; delete sig[d]; });
          set('sent', sent); set('sentsig', sig);
          finish(true, 'Listo: está en Intervals. Huawei Health recibe sola la próxima carrera; ábrela y toca el reloj.');
        } catch (e) { fail(e); }
      })();
      return '';
    }

    const A = {
      status: () => JSON.stringify({ web: true, intervals: !!get('creds', null), lang: root.navigator ? navigator.language : 'es' }),
      data: () => {
        const ws = get('workouts', []), sent = get('sent', {});
        const d = P.sentDiff(ws, sent, get('sentsig', {}), today());
        return JSON.stringify({ workouts: ws, updated: get('updated', ''), sent, changed: d.changed, removed: d.removed, today: today(), demo: false });
      },
      zones: () => { const z = get('zonesRaw', null); return z == null ? '' : JSON.stringify(z); },
      setZones: json => { try { set('zonesRaw', JSON.parse(json)); } catch (e) { /* inválido: se ignora */ } },
      settings: () => { const c = get('creds', null);
        return JSON.stringify({ version: VERSION, profile: get('profile', ''), tp: get('workouts', null) != null, web: true,
          intervals: c ? { kind: c.kind, athlete: c.athlete || '' } : null, remAt: get('remAt', '06:00') }); },
      setSetting: (k, v) => { if (k === 'profile' && (v === 'run' || v === 'tri')) set('profile', v);
        if (k === 'remAt' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)) set('remAt', v); },
      send: (planJson, day) => { const p = JSON.parse(planJson); return run([{ day, plan: p }], p.forget || []); },
      sendMany: itemsJson => { const it = JSON.parse(itemsJson); return run(it, it.flatMap(i => i.plan.forget || [])); },
      cleanup: reqJson => {
        const r = JSON.parse(reqJson), creds = get('creds', null);
        if (!creds) return 'Primero conecta Intervals (tarjeta de arriba).';
        if (job.running) return 'Ya estoy mandando algo. Espera a que termine.';
        const gone = (r.forget || []).filter(d => d >= today());
        job = { running: true, ok: null, day: r.day, step: 'Quitando lo que el coach borró…', progress: 30, log: [], report: false };
        IV.sync(creds, [], gone).then(() => {
          const sent = get('sent', {}), sig = get('sentsig', {});
          gone.forEach(d => { delete sent[d]; delete sig[d]; }); set('sent', sent); set('sentsig', sig);
          finish(true, 'Listo: Intervals ya no tiene lo que el coach borró.');
        }, fail);
        return '';
      },
      job: () => JSON.stringify(job),
      /** 'week': cada domingo 7 pm, traer la semana. 'runs': a la hora elegida (6:00 si no) de cada carrera ya mandada, desde mañana. */
      reminderIcs: kind => {
        if (kind === 'week') {
          const t = today(), sun = addDay(t, (7 - new Date(t + 'T12:00:00').getDay()) % 7 || 7);
          return ics([icsEvent('strider-semana', sun, '1900', 'Trae tu semana a Strider',
            'Abre TrainingPeaks en Safari, toca el marcador Strider y luego Mandar a Intervals y Avisarme en días de carrera.', 'FREQ=WEEKLY;BYDAY=SU')]);
        }
        const sent = get('sent', {}), ws = get('workouts', []), hhmm = get('remAt', '06:00').replace(':', '');   // en el id: el iPhone no cambia un aviso que ya tiene
        return ics(Object.keys(sent).filter(d => d > today() && P.sentOf(ws, d)).sort().map(d => icsEvent('strider-carrera-' + d + '-' + hhmm, d, hhmm,
          'Pasa tu carrera al reloj', 'Salud de HUAWEI: Ejercicio, Todas las rutinas, Personalizar, abre la rutina de Intervals y toca el reloj.')));
      },
      /** Abre el recordatorio en Calendario (en iPhone: Agregar). */
      addReminder: kind => {
        const t = A.reminderIcs(kind);
        if (t && root.Blob && root.URL) root.location.href = URL.createObjectURL(new Blob([t], { type: 'text/calendar' }));
        return t ? '' : 'Aún no hay carreras mandadas.';
      },
      refresh: () => { deps.location.href = TP; },
      tpLogout: () => { ['workouts', 'updated', 'sent', 'sentsig'].forEach(k => set(k, null)); },
      shareReport: () => {
        if (root.navigator && navigator.share) navigator.share({ title: 'Strider · reporte', text: reportText }).catch(() => {});
        else if (root.navigator && navigator.clipboard) navigator.clipboard.writeText(reportText);
      },
      intervalsConnect: () => { IV.startLogin(); },
      intervalsKey: key => { const k = String(key || '').trim(); if (k) set('creds', { kind: 'key', key: k, athlete: '' }); },
      intervalsDisconnect: () => { const c = get('creds', null); if (c) IV.disconnect(c); set('creds', null); },
      openUrl: url => { if (/^https:\/\//.test(url)) root.open ? root.open(url, '_blank') : null; },
      haptic: () => {}, askPerms: () => {}, askBt: () => {}, devices: () => '{}', openA11y: () => {}, openAppInfo: () => {},
      statusBar: () => {}, updateCheck: () => {}, updateInfo: () => '{}', updateInstall: () => {}, nextCheck: () => '',

      /** Al abrir: semana que trae el marcador (#tp=…) o regreso de Intervals (?code=…). ui = {onTpData, onIntervals}. */
      init: async (ui = {}) => {
        const L = deps.location, clean = () => deps.history.replaceState(null, '', L.pathname);
        if (String(L.hash).startsWith('#tp=')) {
          try {
            set('workouts', await deps.tp.unpack(L.hash.slice(4)));
            set('updated', stamp(new Date()));
            clean();
            if (ui.onTpData) ui.onTpData();
          } catch (e) { clean(); }
        }
        if (/[?&]code=/.test(L.search || '')) {
          try { const c = await IV.finishLogin(L.href); if (c) set('creds', c); } catch (e) { if (ui.onIntervalsError) ui.onIntervalsError(e.message); }
          clean();
          if (ui.onIntervals) ui.onIntervals();
        }
      },
    };
    return A;
  }

  // En el navegador (sin la app de Android): instalar el puente y leer lo que trae la dirección.
  if (typeof window !== 'undefined' && !window.Android) {
    let S; try { S = window.localStorage; S.getItem('x'); } catch (e) { const m = {}; S = { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } }; }
    const A = create({ storage: S, intervals: window.StriderIntervals, location: window.location, history: window.history, plan: window.StriderPlan, tp: window.StriderTp });
    window.Android = A;
    window.StriderWeb = true;
    // La interfaz define onTpData/onIntervals después: se llaman cuando ya existan.
    const later = name => () => { const t = setInterval(() => { if (window[name]) { clearInterval(t); window[name](); } }, 50); };
    const ui = { onTpData: later('onTpData'), onIntervals: later('onIntervals'), onIntervalsError: msg => setTimeout(() => alert(msg), 600) };
    window.addEventListener('DOMContentLoaded', () => A.init(ui));
    window.addEventListener('hashchange', () => A.init(ui));     // otra semana con Strider ya abierto
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { create };
})(typeof window !== 'undefined' ? window : globalThis);
