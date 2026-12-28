// Strider · convierte los entrenos de TrainingPeaks en rutinas de Huawei Health con TUS zonas de ritmo.
// Sin pantalla ni Android: la interfaz lo usa y las pruebas (tests/plan.test.js) lo corren con node.
(function (root) {
  'use strict';

  const mmss = s => { const [m, x] = String(s).split(':'); return +m * 60 + +x; };
  const fmt = s => Math.floor(s / 60) + ':' + String(Math.round(s) % 60).padStart(2, '0');
  const validPace = s => /^\d{1,2}:[0-5]\d$/.test(String(s || '').trim()) && mmss(s) >= 120 && mmss(s) <= 900;
  const PALETTE = ['#7d8b99', '#46b276', '#e3b23c', '#e8822c', '#d9483b', '#8e5bd6', '#2a9d8f', '#d65b9a', '#3b6fd4', '#6b4f3a'];
  // Sin acentos y en mayúsculas: "Recuperación" → "RECUPERACION".
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
  const tokens = s => norm(s).match(/[A-Z0-9]+/g) || [];

  // Ritmo de un % del umbral (TrainingPeaks usa % de la VELOCIDAD de umbral): 110 % = más rápido.
  const paceAt = (thr, pct) => Math.round(mmss(thr) * 100 / pct);

  // Plantillas. pct = qué % del umbral de TrainingPeaks cae en la zona (para pasos sin nombre de zona).
  const TEMPLATES = {
    z5: {
      label: 'Z1 a Z5',
      zones: [
        ['Z1', 'Recuperación', 65, 78], ['Z2', 'Aeróbico', 78, 88], ['Z3', 'Tempo', 88, 95],
        ['Z4', 'Umbral', 95, 102], ['Z5', 'VO2 máx', 102, 125],
      ],
    },
    aer: {
      label: 'AER · AEL · AEM · UAN · AEI · PAE',
      zones: [
        ['AER', 'Regenerativo', 66, 80, null], ['AEL', 'Aeróbico ligero', 77, 90, [0, 75]],
        ['AEM', 'Aeróbico medio', 86, 97, [75, 90]], ['UAN', 'Umbral anaeróbico', 93, 103, [90, 105]],
        ['AEI', 'Aeróbico intenso', 99, 116, [105, 200], ['PROGRESIVO', 'SPRINT']], ['PAE', 'Potencia aeróbica', 111, 131, null, ['VO2']],
      ],
    },
  };

  /** Zonas a partir del ritmo umbral (min/km) con una plantilla. */
  function zonesFromThreshold(thr, template = 'z5') {
    const t = TEMPLATES[template] || TEMPLATES.z5;
    return t.zones.map(([k, name, slowPct, fastPct, pct, alias], i) => ({
      k, name,
      pace: [fmt(paceAt(thr, fastPct)), fmt(paceAt(thr, slowPct))],
      pct: pct === undefined ? [slowPct, fastPct] : pct,
      alias: alias || [],
      c: PALETTE[i % PALETTE.length],
    }));
  }

  /** Deja la configuración siempre usable, venga de donde venga (la guardó la app, una versión vieja, a mano…). */
  function normalizeCfg(cfg) {
    if (!cfg || typeof cfg !== 'object') return null;
    const out = { thr: validPace(cfg.thr) ? String(cfg.thr).trim() : '', exact: !!cfg.exact, zones: [] };
    const seen = new Set();
    (Array.isArray(cfg.zones) ? cfg.zones : []).forEach((z, i) => {
      if (!z) return;
      const k = tokens(z.k).join('').slice(0, 10);
      if (!k || seen.has(k)) return;
      let pace = Array.isArray(z.pace) && validPace(z.pace[0]) && validPace(z.pace[1]) ? z.pace.map(p => String(p).trim()) : null;
      if (pace && mmss(pace[0]) > mmss(pace[1])) pace = [pace[1], pace[0]];          // [rápido, lento]
      let pct = Array.isArray(z.pct) && z.pct.length === 2 && z.pct.every(n => isFinite(n) && n !== null && n !== '') ? z.pct.map(Number) : null;
      if (pct && pct[0] > pct[1]) pct = [pct[1], pct[0]];
      const alias = (Array.isArray(z.alias) ? z.alias : String(z.alias || '').split(/[,\s]+/))
        .map(a => tokens(a).join('')).filter(a => a && a !== k);
      seen.add(k);
      out.zones.push({ k, name: String(z.name || '').trim().slice(0, 40), pace, pct, alias: [...new Set(alias)],
        c: /^#[0-9a-f]{6}$/i.test(z.c || '') ? z.c : PALETTE[i % PALETTE.length] });
    });
    // De la más lenta a la más rápida (las que no tienen ritmo, al final, en su orden).
    const withPace = out.zones.filter(z => z.pace).sort((a, b) => mmss(b.pace[1]) - mmss(a.pace[1]) || mmss(b.pace[0]) - mmss(a.pace[0]));
    out.zones = [...withPace, ...out.zones.filter(z => !z.pace)];
    return out;
  }

  // Zonas del coach del equipo (dic 2026: 2000 m en 6:55, umbral 3:56). Así arranca la app; todo se puede cambiar.
  const COACH = { AER: ['4:56', '6:00'], AEL: ['4:23', '5:08'], AEM: ['4:03', '4:33'], UAN: ['3:49', '4:13'], AEI: ['3:23', '3:58'], PAE: ['3:00', '3:32'] };
  function coachCfg() {
    const cfg = { thr: '3:56', exact: false, zones: zonesFromThreshold('3:56', 'aer') };
    cfg.zones.forEach(z => { z.pace = COACH[z.k]; });
    return normalizeCfg(cfg);
  }

  /** Versiones viejas guardaban {AER:["4:56","6:00"], …}: se vuelven la plantilla AER con esos ritmos. */
  function migrate(old, hasHistory) {
    if (old && typeof old === 'object' && !Array.isArray(old) && !old.zones) {
      const cfg = { thr: '3:56', exact: false, zones: zonesFromThreshold('3:56', 'aer') };
      cfg.zones.forEach(z => { if (Array.isArray(old[z.k])) z.pace = old[z.k]; });
      return normalizeCfg(cfg);
    }
    if (old && old.zones) return normalizeCfg(old);
    return coachCfg();                                   // nadie configuró nada: las del coach
  }

  /** Todo lo que depende de tus zonas. */
  function Planner(rawCfg) {
    const cfg = normalizeCfg(rawCfg) || { thr: '', exact: false, zones: [] };
    const zones = cfg.zones;
    const rank = zones.map(z => z.k);
    const get = k => zones.find(z => z.k === k) || null;
    const color = k => (get(k) || {}).c || '#EAD9D1';

    /** Zonas nombradas en el paso ("AEL", "Z2", "trote en z1", "VO2" si es alias de otra). */
    function zonesInName(name) {
      const out = [];
      for (const w of tokens(name)) {
        const z = zones.find(z => z.k === w || z.alias.includes(w));
        if (z && !out.includes(z.k)) out.push(z.k);
      }
      return out;
    }
    const zoneByName = n => zonesInName(n)[0] || null;

    /** Zona según el % del umbral que puso el coach: la primera (de lenta a rápida) cuyo tope lo alcanza. */
    function zoneByPct(p) {
      const list = zones.filter(z => z.pct);
      if (!list.length || !p) return null;
      for (const z of list) if (p <= z.pct[1]) return z.k;
      return list[list.length - 1].k;
    }

    // En calentamiento/enfriamiento gana la zona más suave entre el nombre y el %:
    // "AEM" en un enfriamiento al 55-75 % va en AEL; "AER-AEL" al 85 % va en AEL, no en AEM.
    function pickZone(name, pmax, warmCool) {
      const p = pmax ? zoneByPct(pmax) : null, zs = zonesInName(name);
      if (warmCool) {
        const z = zs.length ? zs.reduce((a, b) => rank.indexOf(b) > rank.indexOf(a) ? b : a) : null;
        return z && p ? (rank.indexOf(z) < rank.indexOf(p) ? z : p) : (z || p);
      }
      return zs[0] || p;
    }

    const paceOf = k => { const z = get(k); return z && z.pace ? z.pace.map(mmss) : null; };

    /** Ritmo exacto del % de TrainingPeaks (modo "exacto", con umbral). */
    function exactPace(t) {
      if (!cfg.exact || !cfg.thr || !t.max) return null;
      let fast = paceAt(cfg.thr, t.max), slow = paceAt(cfg.thr, t.min || t.max);
      if (slow - fast < 10) { const mid = (fast + slow) / 2; fast = Math.round(mid - 5); slow = Math.round(mid + 5); }
      return [fast, slow];
    }

    function makeStep(t, first, last, inSeries, run = true) {
      const name = norm(t.name);
      // Solo la PAUSA total va sin ritmo; cualquier otro descanso (trote, recuperación…) es activo y lleva ritmo.
      const rest = /PAUSA|PAUSE/.test(name);
      const jog = !rest && (t.cls === 'rest' || /TROTE|JOG|RECUP/.test(name));
      const type = /CAMINA|WALK/.test(name) ? 'Caminata' : rest ? 'Descanso'
        : first && !inSeries ? 'Calentamiento' : last && !inSeries ? 'Relajación' : 'Carrera';
      let pace = null, zone = null;
      if (type !== 'Caminata' && type !== 'Descanso') {
        zone = jog ? (zoneByName(name) || rank.find(k => get(k).pace) || null)
          : pickZone(name, t.max, type === 'Calentamiento' || type === 'Relajación');
        if (run) {
          const named = zonesInName(name).length > 0;
          pace = (!named && !jog && exactPace(t)) || (zone ? paceOf(zone) : null);
        }
      }
      const mult = { meter: 1, kilometer: 1000, mile: 1609 }[t.unit];
      const base = { type, pace, zone, name: t.name || '', pct: t.max ? [t.min, t.max] : null };
      return mult ? { ...base, kind: 'Distancia', value: Math.max(50, Math.round(t.value * mult / 50) * 50) }
        : { ...base, kind: 'Tiempo', value: Math.max(1, Math.round(t.value * ({ second: 1, minute: 60, hour: 3600 }[t.unit] || 1))) };
    }

    function convert(w, run = true) {
      const bl = (w.structure && w.structure.blocks) || [];
      const one = bl.length === 1;                       // un solo bloque: ni calentamiento ni relajación
      const out = bl.map((b, i) => {
        const s = b.type === 'repetition';
        const steps = (b.steps || []).map(t => makeStep(t, i === 0 && !one, i === bl.length - 1 && !one, s, run));
        return s ? { reps: b.reps || 1, steps } : steps[0];
      }).filter(Boolean);
      // Progresivos: pausa total de 1 min antes del primer bloque (para no arrancar de inmediato) y 1 min después
      // del último (para recuperar antes de lo que sigue). Las pausas entre progresivos vienen de TrainingPeaks.
      const isProg = b => (b.reps ? b.steps : [b]).some(s => /PROGRESIV/i.test(norm(s.name)));
      const isPause = b => b && !b.reps && b.type === 'Descanso';
      const pause = () => ({ type: 'Descanso', pace: null, zone: null, name: 'PAUSA TOTAL', pct: null, kind: 'Tiempo', value: 60 });
      if (run) {
        let last = -1;
        out.forEach((b, i) => { if (isProg(b)) last = i; });
        if (last >= 0 && last < out.length - 1 && !isPause(out[last + 1])) out.splice(last + 1, 0, pause());
        const first = out.findIndex(isProg);
        if (first > 0 && !isPause(out[first - 1])) out.splice(first, 0, pause());
      }
      return out;
    }

    const clean = (s, n) => String(s || '').replace(/´/g, 'min').replace(/¨/g, 's').replace(/\n/g, ' / ').replace(/\s+/g, ' ').trim().slice(0, n);
    const title = w => clean(w.day.slice(8, 10) + '/' + w.day.slice(5, 7) + ' ' + w.title, 40);
    const plan = w => ({ name: title(w), desc: clean(w.description, 200), blocks: convert(w) });
    function planWalk(w) {
      const walk = s => s.type === 'Descanso' ? s : { ...s, type: 'Caminata', pace: null, zone: null };
      const blocks = convert(w, false).map(b => b.reps ? { reps: b.reps, steps: b.steps.map(walk) } : walk(b));
      return { name: title(w), desc: clean(w.description, 200), blocks };
    }
    function minutes(blocks) {
      let t = 0;
      blocks.forEach(b => (b.reps ? b.steps : [b]).forEach(s => { if (s.kind === 'Tiempo') t += s.value * (b.reps || 1); }));
      return Math.round(t / 60);
    }
    /** Huella de los ritmos de un entreno: si cambia, lo que está en el reloj quedó viejo. */
    function paceSig(blocks) {
      const u = new Set();
      (blocks || []).forEach(b => (b.reps ? b.steps : [b]).forEach(s => { if (s.pace) u.add((s.zone || '') + ':' + s.pace.join('-')); }));
      return [...u].sort().join(',');
    }

    return { cfg, zones, rank, get, color, zonesInName, zoneByName, zoneByPct, pickZone, makeStep, convert, plan, planWalk, minutes, paceSig };
  }

  // ---------------------------------------------------------------- Intervals.icu (versión web)
  // Lo que Huawei acepta desde Intervals (temari lo probó con un Watch Fit 4): cada paso con RANGO de ritmo;
  // intensity=rest y pasos sin objetivo se pierden; "m" son minutos (la distancia va en km); Huawei ignora
  // la repetición de una serie de un solo paso.
  const SLOW_STOP = ['10:00', '15:00'];                // pausa total y caminata: ritmo de "casi parado"
  const INTENSITY = { Calentamiento: 'warmup', Relajación: 'cooldown', Caminata: 'recovery', Descanso: 'recovery' };
  const hms = s => { const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + 'h' : '') + (m ? m + 'm' : '') + (x ? x + 's' : '') || '0s'; };
  // Texto del paso sin números ni zonas: Intervals los leería como duración u objetivo ("400m", "Z5").
  const cue = s => String(s || '').split(/\s+/).filter(w => w && !/\d/.test(w) && !/^[-–]+$/.test(w)).join(' ');

  function stepLine(s, slowest) {
    const stop = s.type === 'Descanso' || s.type === 'Caminata';
    const [fast, slow] = stop ? SLOW_STOP : (s.pace || slowest).map(fmt);
    const dur = s.kind === 'Distancia' ? +(s.value / 1000).toFixed(3) + 'km' : hms(s.value);
    return ['-', cue(s.name), dur, `${fast}-${slow}/km Pace`, 'intensity=' + (INTENSITY[s.type] || 'active')].filter(Boolean).join(' ');
  }

  /** Texto de Intervals para un entreno ya convertido (Planner.plan / planWalk). slowest = [rápido, lento] en segundos. */
  function toIntervals(plan, slowest) {
    const parts = [];
    plan.blocks.forEach(b => {
      if (!b.reps) parts.push(stepLine(b, slowest));
      else if (b.steps.length === 1) for (let i = 0; i < b.reps; i++) parts.push(stepLine(b.steps[0], slowest));
      else parts.push('', b.reps + 'x', ...b.steps.map(s => stepLine(s, slowest)), '');
    });
    const desc = String(plan.desc || '').replace(/(\d)\s*[x×]\s*(?=\d)/gi, '$1 por ').replace(/(^|\/\s*)-+\s*/g, '$1').trim();
    const body = parts.join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\n+$/g, '');
    return (desc ? desc + '\n\n' : '') + body;
  }

  /** Evento del calendario de Intervals. El id externo es el día; la 2.ª carrera de ese día, strider-<día>-2, etc. */
  function intervalsEvent(plan, day, slowest, sport, n = 1) {
    return { category: 'WORKOUT', type: sport === 'run' ? 'Run' : 'Walk', start_date_local: day + 'T00:00:00',
      name: plan.name, description: toIntervals(plan, slowest), external_id: 'strider-' + day + (n > 1 ? '-' + n : '') };
  }

  /** Firma de un entreno de TrainingPeaks (igual idea que Sent.java): si cambia, el coach lo editó. */
  function workoutSig(w) {
    const s = (w.title || '') + '|' + (w.description || '') + '|' + JSON.stringify(w.structure || null);
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(16);
  }

  const sendable = w => !!w.structure && ['run', 'walk', 'other'].includes(w.sport || 'run');
  /** El entreno de ese día que va al reloj: la carrera si hay; si no, la caminata u otro (nunca bici ni nado). */
  const sentOf = (workouts, day) => {
    const l = (workouts || []).filter(x => x.day === day && sendable(x));
    return l.find(x => (x.sport || 'run') === 'run') || l[0] || null;
  };

  /** Lo ya mandado contra TrainingPeaks: changed = el coach lo editó; removed = ya no está (solo días >= from). */
  function sentDiff(workouts, sent, sentsig, from) {
    const changed = [], removed = [];
    Object.keys(sent || {}).sort().forEach(day => {
      const w = sentOf(workouts, day);
      if (!w) { if (day >= from) removed.push(day); return; }
      if ((sentsig || {})[day] && sentsig[day] !== workoutSig(w)) changed.push(day);
    });
    return { changed, removed };
  }

  const api = { COACH, coachCfg, mmss, fmt, validPace, norm, tokens, paceAt, PALETTE, TEMPLATES, zonesFromThreshold, normalizeCfg, migrate, Planner,
    toIntervals, intervalsEvent, workoutSig, sentOf, sentDiff };
  root.StriderPlan = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
