// Strider · lo que corre el marcador "Strider" en Safari (o cualquier navegador).
// En TrainingPeaks lee tu semana con tu sesión (tp-fetch.js) y abre Strider con ella en la misma pestaña.
// El marcador solo carga este archivo, así que se actualiza solo: nunca hay que volver a crear el marcador.
(function () {
  'use strict';
  const me = document.currentScript && document.currentScript.src;
  const BASE = me ? me.replace(/tp\.js(\?.*)?$/, '') : 'https://cxrlind7.github.io/strider/app/';
  const TP = 'https://app.trainingpeaks.com/';

  // Aviso chico con los colores de Strider, encima de la página.
  function say(html, done) {
    let box = document.getElementById('strider-msg');
    if (!box) {
      box = document.createElement('div');
      box.id = 'strider-msg';
      box.style.cssText = 'position:fixed;left:12px;right:12px;bottom:max(16px,env(safe-area-inset-bottom));z-index:2147483647;' +
        'background:#FFF4EC;color:#3B2422;border-radius:20px;padding:18px 18px 16px;box-shadow:0 12px 40px rgba(59,36,34,.28);' +
        'font:15px/1.45 -apple-system,system-ui,sans-serif;max-width:460px;margin:0 auto';
      document.body.appendChild(box);
    }
    box.innerHTML = '<div style="display:flex;gap:12px;align-items:flex-start"><div style="flex:none;width:34px;height:34px;border-radius:11px;' +
      'background:linear-gradient(135deg,#ffb08a,#f0705a 55%,#d9533f)"></div><div style="flex:1">' + html + '</div></div>' +
      (done ? '<button style="margin-top:12px;width:100%;border:0;border-radius:14px;padding:11px;background:#f0705a;color:#fff;font:600 15px -apple-system,system-ui,sans-serif" onclick="this.parentNode.remove()">Entendido</button>' : '');
  }

  function load(src) {
    return new Promise((ok, fail) => {
      const s = document.createElement('script');
      s.src = src; s.onload = ok; s.onerror = () => fail(new Error('red'));
      document.head.appendChild(s);
    });
  }

  (async () => {
    if (/(^|\.)trainingpeaks\.com$/.test(location.hostname) && location.hostname !== 'app.trainingpeaks.com') {
      say('<b>Primero inicia sesión en TrainingPeaks.</b><br>Cuando veas tu calendario, toca otra vez el marcador <b>Strider</b>.', true);
      return;
    }
    if (location.hostname !== 'app.trainingpeaks.com') {
      say('<b>Te llevo a TrainingPeaks.</b><br>Cuando cargue tu calendario, toca otra vez el marcador <b>Strider</b>.');
      setTimeout(() => { location.href = TP; }, 1800);
      return;
    }
    say('<b>Leyendo tu semana…</b><br>Unos segundos y se abre Strider.');
    try {
      if (!window.striderTp) await load(BASE + 'tp-fetch.js?' + Date.now());
      const week = await window.striderTp();
      location.href = BASE + '#tp=' + await window.StriderTp.pack(week);
    } catch (e) {
      say(e === 'login'
        ? '<b>Primero inicia sesión en TrainingPeaks.</b><br>Cuando veas tu calendario, toca otra vez el marcador <b>Strider</b>.'
        : '<b>No pude leer tu semana.</b><br>Revisa tu internet y toca otra vez el marcador <b>Strider</b>. (' + String(e && e.message || e).slice(0, 80) + ')', true);
    }
  })();
})();
