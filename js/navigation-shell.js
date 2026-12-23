(function () {
  'use strict';
  var links = [
    ['community','comunidad.html','Comunidad','<circle cx="12" cy="12" r="9"/><path d="M8 12h.01M12 12h.01M16 12h.01"/>'],
    ['home','index.html','Inicio','<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>'],
    ['churches','iglesias.html','Iglesias','<path d="M3 21h18M5 21V9l7-6 7 6v12M9 21v-7h6v7M12 3v7m-3-4h6"/>'],
    ['bible','biblia.html','Biblia','<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22zM4 5.5v16M8 7h8M8 11h8"/>'],
    ['prayer','oracion.html','Oración','<path d="M20.8 8.8c0 5.5-8.8 11-8.8 11s-8.8-5.5-8.8-11A4.8 4.8 0 0 1 12 6a4.8 4.8 0 0 1 8.8 2.8Z"/>'],
    ['chats','chats.html','Chats','<path d="M4 5h16v12H8l-4 4zM8 9h8m-8 4h5"/>'],
    ['profile','perfil.html','Perfil','<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>']
  ];
  function popup(options) {
    options = options || {};
    return new Promise(function(resolve) {
      var old = document.getElementById('luminaGlobalDialog'); if (old) old.remove();
      var dialog = document.createElement('dialog'); dialog.id = 'luminaGlobalDialog'; dialog.className = 'lumina-global-dialog';
      var input = options.input ? '<textarea id="luminaGlobalDialogInput" maxlength="4000" placeholder="' + String(options.placeholder || '').replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]}) + '"></textarea>' : '';
      function safe(v){return String(v || '').replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
      dialog.innerHTML = '<form method="dialog" class="lumina-global-dialog-panel"><h3>' + safe(options.title || 'LUMINA') + '</h3>' + (options.message ? '<p>' + safe(options.message) + '</p>' : '') + input + '<div class="lumina-global-dialog-actions">' + (options.kind === 'alert' ? '' : '<button type="button" class="btn secondary" data-cancel>Cancelar</button>') + '<button type="submit" class="btn ' + (options.danger ? 'danger' : '') + '" data-accept>' + safe(options.confirmText || (options.kind === 'alert' ? 'Entendido' : 'Aceptar')) + '</button></div></form>';
      document.body.appendChild(dialog); var field = dialog.querySelector('#luminaGlobalDialogInput'); if(field){field.value=options.value || '';}
      function finish(value){if(dialog.open)dialog.close();dialog.remove();resolve(value)}
      dialog.querySelector('[data-cancel]')?.addEventListener('click',function(){finish(null)});
      dialog.querySelector('form').addEventListener('submit',function(e){e.preventDefault();finish(options.input ? field.value : options.kind === 'confirm' ? true : true)});
      dialog.addEventListener('cancel',function(e){e.preventDefault();finish(null)},{once:true});
      dialog.showModal(); if(field){field.focus();field.setSelectionRange(field.value.length,field.value.length)}
    });
  }
  window.luminaAlert = function(message,title){return popup({kind:'alert',title:title || 'Aviso',message:String(message || '')})};
  window.luminaConfirm = function(message,options){options=options||{};return popup({kind:'confirm',title:options.title || 'Confirmar acción',message:String(message || ''),danger:!!options.danger,confirmText:options.confirmText || 'Continuar'}).then(function(v){return v === true})};
  window.luminaPrompt = function(message,options){options=options||{};return popup({kind:'prompt',input:true,title:options.title || 'LUMINA',message:String(message || ''),value:options.value || '',placeholder:options.placeholder || '',confirmText:options.confirmText || 'Guardar'})};

  function mount() {
    var body = document.body;
    if (!body || body.dataset.page === 'auth' || body.dataset.page === 'publication' || body.dataset.page === 'chat') return;
    var nav = document.getElementById('lumina-global-nav') || body.querySelector('nav.nav');
    if (!nav) {
      nav = document.createElement('nav');
      body.appendChild(nav);
    }
    nav.id = 'lumina-global-nav';
    nav.className = 'nav lumina-global-nav';
    nav.setAttribute('aria-label', 'Navegación principal');
    nav.innerHTML = links.map(function (item) {
      return '<a href="' + item[1] + '" data-nav="' + item[0] + '">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + item[3] + '</svg>' +
        '<span>' + item[2] + '</span></a>';
    }).join('');
    var page = body.dataset.page || '';
    var active = ({help:'prayer',chat:'chats',school:'home',publication:'community',publish:'community',notifications:'profile'}[page] || page);
    Array.prototype.forEach.call(nav.querySelectorAll('a'), function (a) {
      if (a.dataset.nav === active) a.classList.add('active');
      else a.classList.remove('active');
    });
    nav.style.setProperty('display','flex','important');
    nav.style.setProperty('visibility','visible','important');
    nav.style.setProperty('opacity','1','important');
    nav.style.setProperty('position','fixed','important');
    nav.style.setProperty('left','0','important');
    nav.style.setProperty('right','0','important');
    nav.style.setProperty('bottom','0','important');
    nav.style.setProperty('z-index','99999','important');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, {once:true});
  else mount();
  window.addEventListener('pageshow', mount);
}());