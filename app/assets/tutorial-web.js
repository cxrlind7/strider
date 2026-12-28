// Strider web · guía para empezar en iPhone. Un solo texto (y las mismas capturas, en guia/) para la app y la página de GitHub.
// Probado en un iPhone 11 con iOS 27, Safari, Salud de HUAWEI y un Watch Fit 4.
(function (root) {
  'use strict';

  const APP = 'https://cxrlind7.github.io/strider/app/';
  // El marcador nunca cambia: solo carga tp.js, que sí se actualiza.
  const BOOKMARKLET = "javascript:(function(){var s=document.createElement('script');s.src='https://cxrlind7.github.io/strider/app/tp.js?'+Date.now();document.body.appendChild(s)})()";

  const STEPS = [
    { id: 'abrir', t: 'Abre Strider en Safari y copia el marcador',
      x: `Entra a <b>${APP.replace('https://', '')}</b> en Safari (no se instala nada). En la guía toca <b>Copiar el marcador</b>.`,
      imgs: ['01-copiar'], copy: true },
    { id: 'marcador', t: 'Agrega el marcador «Strider» (una sola vez)',
      x: 'Es el botón que trae tu semana de TrainingPeaks.',
      list: [
        'Toca el botón <b>≡</b> (a la izquierda de la dirección) → <b>Agregar marcador a…</b>',
        'Cambia el nombre a <b>Strider</b> y toca <b>Guardar</b>.',
        'Abre tus marcadores: toca la barra de dirección y luego el ícono del <b>libro</b>.',
        '<b>Mantén presionado</b> «Strider» → <b>Editar</b>.',
        'Borra la dirección (la que empieza con https…), <b>pega</b> lo que copiaste y toca <b>Guardar</b>. Debe empezar con <b>javascript:</b>',
      ], imgs: ['02-menu', '03-nombre', '04-marcadores', '05-editar', '06-pegar'] },
    { id: 'intervals', t: 'Crea tu cuenta de Intervals.icu y conecta Huawei',
      x: 'Intervals es quien pasa tus carreras a Huawei Health. Es gratis.',
      list: [
        'Entra a <a href="https://intervals.icu/signup" target="_blank" rel="noopener">intervals.icu/signup</a> y crea tu cuenta (correo, contraseña, año de nacimiento y peso).',
        'Ve a <a href="https://intervals.icu/settings/connections" target="_blank" rel="noopener">Ajustes → Conexiones</a> y toca <b>HUAWEI Health</b>.',
        'Entra con tu cuenta Huawei (la misma de tu app Salud de HUAWEI). Si te sale «Seleccionar todo», palomea todo y toca <b>Autorizar</b>.',
        'De regreso, revisa que esté palomeado <b>Cargar entrenamientos planificados</b> y que no haya avisos rojos.',
      ], imgs: ['07-huawei', '08-huawei-entrar', '09-huawei-listo'] },
    { id: 'conectar', t: 'Conecta Strider con Intervals',
      x: 'En Strider toca <b>Conectar con Intervals</b> → en Intervals toca <b>Aceptar</b>. Regresas solo y arriba dice <b>Listo</b>.',
      imgs: ['10-conectar', '11-listo'] },
    { id: 'semana', t: 'Cada semana: trae tu plan y mándalo',
      list: [
        'Abre <a href="https://app.trainingpeaks.com" target="_blank" rel="noopener">TrainingPeaks</a> en Safari (con tu sesión).',
        'Toca la <b>barra de dirección</b> y luego tu marcador <b>Strider</b>: se abre Strider con tu semana.',
        'Toca <b>Mandar … carreras a Intervals</b>. Si el coach cambia algo, repite: solo se actualiza lo que cambió.',
        'Para que tu iPhone te avise, toca <b>Recordarme cada domingo</b> y <b>Avisarme en días de carrera</b> → <b>Agregar</b>. La hora del aviso la cambias en Ajustes → Recordatorios. El de carrera, cada semana después de mandar (el del domingo te lo recuerda).',
      ], imgs: ['12-favoritos', '13-mandado'] },
    { id: 'reloj', t: 'Cada día de carrera: pásala al reloj',
      x: 'Intervals pasa <b>sola</b> a Huawei Health tu <b>próxima carrera</b> (Huawei guarda una a la vez; cuando la haces, llega la siguiente).',
      list: [
        'En Salud de HUAWEI: <b>Ejercicio → Carrera (exterior) → Todas las rutinas → Personalizar</b>.',
        'Abre la rutina que termina en <b>~ Intervals.icu</b>: ahí ves tus ritmos.',
        'Toca el ícono del <b>reloj</b> arriba a la derecha. En el reloj: <b>Entreno → Carrera → Rutinas</b>.',
      ], imgs: ['14-rutinas', '15-reloj'] },
  ];

  /** HTML de la guía. base = dónde están las capturas ('guia/' en la app, 'app/guia/' en la página). */
  function html(opts = {}) {
    const base = opts.base == null ? 'guia/' : opts.base;
    return '<ol class="guide">' + STEPS.map((s, i) => `<li id="g-${s.id}"><span class="gn">${i + 1}</span><div><h3>${s.t}</h3>` +
      (s.x ? `<p>${s.x}</p>` : '') +
      (s.list ? '<ol class="gl">' + s.list.map(l => `<li>${l}</li>`).join('') + '</ol>' : '') +
      (s.copy ? `<button class="go gcopy" type="button" data-copy="bookmarklet">${opts.copyLabel || 'Copiar el marcador'}</button>` : '') +
      (s.imgs ? '<div class="gimgs">' + s.imgs.map(n => `<img src="${base}${n}.jpg" alt="" loading="lazy">`).join('') + '</div>' : '') +
      '</div></li>').join('') + '</ol>';
  }

  /** Conecta los botones de copiar dentro de un elemento. */
  function bind(el) {
    el.querySelectorAll('[data-copy="bookmarklet"]').forEach(b => b.onclick = async () => {
      try { await navigator.clipboard.writeText(BOOKMARKLET); b.textContent = 'Copiado: ahora guárdalo como marcador (paso 2)'; }
      catch (e) { root.prompt && root.prompt('Copia este texto:', BOOKMARKLET); }
    });
  }

  root.StriderGuide = { APP, BOOKMARKLET, STEPS, html, bind };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.StriderGuide;
})(typeof window !== 'undefined' ? window : globalThis);
