// Strider web · guía para empezar en iPhone (o cualquier navegador). Un solo texto para la app y para la página de GitHub.
(function (root) {
  'use strict';

  const APP = 'https://cxrlind7.github.io/strider/app/';
  // El marcador nunca cambia: solo carga tp.js, que sí se actualiza.
  const BOOKMARKLET = "javascript:(function(){var s=document.createElement('script');s.src='https://cxrlind7.github.io/strider/app/tp.js?'+Date.now();document.body.appendChild(s)})()";

  const STEPS = [
    { id: 'abrir', t: 'Abre Strider en Safari',
      x: `Entra a <b>${APP.replace('https://', '')}</b> en Safari. Ahí vive Strider: no se instala nada y se actualiza solo.` },
    { id: 'marcador', t: 'Agrega el marcador «Strider»',
      x: 'Es el botón que trae tu semana de TrainingPeaks. Se hace una sola vez:',
      list: [
        'Toca <b>Copiar el marcador</b> (abajo).',
        'En Safari toca <b>Compartir</b> (el cuadrito con flecha) → <b>Agregar marcador</b> → ponle de nombre <b>Strider</b> → <b>Guardar</b>.',
        'Abre tus marcadores (el ícono del libro), toca <b>Editar</b>, toca <b>Strider</b>, borra la dirección y <b>pega</b> lo que copiaste. Toca <b>OK</b>.',
      ], copy: true },
    { id: 'intervals', t: 'Crea tu cuenta gratis en Intervals.icu',
      x: 'Intervals es quien pasa tus carreras a Huawei Health. Entra a <a href="https://intervals.icu/signup" target="_blank" rel="noopener">intervals.icu/signup</a>, pon tu correo, una contraseña, tu nombre, año de nacimiento y peso, y toca <b>Registrarse</b>. Te llega un correo para confirmar.' },
    { id: 'huawei', t: 'Conecta HUAWEI Health en Intervals',
      x: 'En Intervals:',
      list: [
        '<a href="https://intervals.icu/settings" target="_blank" rel="noopener">Ajustes</a> → pestaña <b>Conexiones</b>.',
        'En la tarjeta <b>HUAWEI Health</b> toca <b>Conector</b> → <b>Aceptar</b> y entra con tu cuenta Huawei (la misma de tu app Huawei Health) → permite el acceso.',
        'De regreso, deja palomeado <b>Cargar entrenamientos planificados</b>.',
      ] },
    { id: 'conectar', t: 'Conecta Strider con Intervals',
      x: 'En Strider toca <b>Conectar con Intervals</b> → <b>Autorizar</b>. Si no ves ese botón, usa tu clave:',
      list: [
        'En Intervals: <a href="https://intervals.icu/settings" target="_blank" rel="noopener">Ajustes</a> → baja hasta <b>Configuración de desarrollador</b> → <b>Clave API (vista)</b> → <b>Aceptar</b> → <b>Generar</b>.',
        'Mantén presionada la clave → <b>Copiar</b>.',
        'En Strider: <b>Conectar con tu clave de API</b> → pega → <b>Guardar clave</b>. El círculo de arriba dice <b>Listo</b>.',
      ] },
    { id: 'semana', t: 'Cada semana: trae tu plan y mándalo',
      x: 'Abre <a href="https://app.trainingpeaks.com" target="_blank" rel="noopener">TrainingPeaks</a> en Safari (con tu sesión), toca el marcador <b>Strider</b> y se abre Strider con tu semana. Toca <b>Mandar a Intervals</b>. Si el coach cambia algo, repite: Strider actualiza solo lo que cambió.' },
    { id: 'reloj', t: 'Cada día de carrera: pásala al reloj',
      x: 'Intervals pasa a Huawei Health <b>solo tu próxima carrera</b> (Huawei guarda una a la vez; cuando la haces, pasa la siguiente). Ábrela en Huawei Health:',
      list: [
        '<b>Ejercicio</b> → <b>Carrera (exterior)</b> → <b>Todas las rutinas</b> → <b>Personalizar</b>.',
        'Toca la rutina que termina en <b>~ Intervals.icu</b> (ves tus ritmos por paso).',
        'Toca el ícono del <b>reloj</b> arriba a la derecha: pasa a tu reloj. En el reloj: <b>Entreno → Carrera → Rutinas</b>.',
      ] },
  ];

  /** HTML de la guía. Cada página le pone su estilo a .guide. */
  function html(opts = {}) {
    return '<ol class="guide">' + STEPS.map((s, i) => `<li id="g-${s.id}"><span class="gn">${i + 1}</span><div><h3>${s.t}</h3><p>${s.x}</p>` +
      (s.list ? '<ol class="gl">' + s.list.map(l => `<li>${l}</li>`).join('') + '</ol>' : '') +
      (s.copy ? `<button class="go gcopy" type="button" data-copy="bookmarklet">${opts.copyLabel || 'Copiar el marcador'}</button>` : '') +
      '</div></li>').join('') + '</ol>';
  }

  /** Conecta los botones de copiar dentro de un elemento. */
  function bind(el) {
    el.querySelectorAll('[data-copy="bookmarklet"]').forEach(b => b.onclick = async () => {
      try { await navigator.clipboard.writeText(BOOKMARKLET); b.textContent = 'Copiado: ahora pégalo en el marcador'; }
      catch (e) { root.prompt && root.prompt('Copia este texto:', BOOKMARKLET); }
    });
  }

  root.StriderGuide = { APP, BOOKMARKLET, STEPS, html, bind };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.StriderGuide;
})(typeof window !== 'undefined' ? window : globalThis);
