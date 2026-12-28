// Page isolée des intégrations. Reçoit le code de la page d'accueil (la fenêtre
// parente) une seule fois, l'insère et exécute ses scripts dans l'ordre. Origine opaque : aucun
// accès aux données ni aux API de l'extension.
(function () {
  var done = false;
  window.addEventListener('message', function (e) {
    if (done || e.source !== window.parent) return;
    var d = e.data;
    if (!d || d.type !== 'home-s3w-embed' || typeof d.code !== 'string') return;
    done = true;
    var box = document.getElementById('box');
    box.innerHTML = d.code;
    var first = box.firstElementChild;
    if (box.children.length === 1 && first && first.tagName === 'IFRAME') document.body.classList.add('fill');
    // Les scripts insérés par innerHTML ne s'exécutent pas : on les recrée, dans l'ordre.
    var scripts = Array.prototype.slice.call(box.querySelectorAll('script'));
    (function next(i) {
      if (i >= scripts.length) return;
      var old = scripts[i];
      var s = document.createElement('script');
      for (var k = 0; k < old.attributes.length; k++) s.setAttribute(old.attributes[k].name, old.attributes[k].value);
      s.text = old.text;
      var wait = !!old.src && !old.async;
      if (wait) s.onload = s.onerror = function () { next(i + 1); };
      old.parentNode.replaceChild(s, old);
      if (!wait) next(i + 1);
    })(0);
  });
  window.parent.postMessage({ type: 'home-s3w-embed-ready' }, '*');
})();
