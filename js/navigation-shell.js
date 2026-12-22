const LINKS=[
 ['home','index.html','Inicio','<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>'],
 ['community','comunidad.html','Comunidad','<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 8h10M7 12h10M7 16h6"/>'],
 ['churches','iglesias.html','Iglesias','<path d="M3 21h18M5 21V9l7-6 7 6v12M9 21v-7h6v7M12 3v7m-3-4h6"/>'],
 ['bible','biblia.html','Biblia','<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22zM4 5.5v16M8 7h8M8 11h8"/>'],
 ['prayer','oracion.html','Oración','<path d="M20.8 8.8c0 5.5-8.8 11-8.8 11s-8.8-5.5-8.8-11A4.8 4.8 0 0 1 12 6a4.8 4.8 0 0 1 8.8 2.8Z"/>'],
 ['chats','chats.html','Chats','<path d="M4 5h16v12H8l-4 4zM8 9h8m-8 4h5"/>'],
 ['profile','perfil.html','Perfil','<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>']
];
function mountNavigation(){
 const body=document.body;
 if(!body || body.dataset.page==='auth' || new URLSearchParams(location.search).get('embed')==='1') return;
 let nav=document.getElementById('lumina-global-nav');
 if(!nav){
  document.querySelectorAll('body > nav.nav').forEach(n=>n.remove());
  nav=document.createElement('nav'); nav.id='lumina-global-nav'; nav.className='nav lumina-global-nav';
  nav.setAttribute('aria-label','Navegación principal');
  nav.innerHTML=LINKS.map(([id,url,label,svg])=>`<a href="${url}" data-nav="${id}" aria-label="${label}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${svg}</svg><span>${label}</span></a>`).join('');
  body.appendChild(nav);
 }
 nav.style.cssText='position:fixed!important;display:flex!important;visibility:visible!important;opacity:1!important;left:0;right:0;bottom:0;z-index:9999;background:#fff;box-shadow:0 -4px 18px #0f172a18;justify-content:center;padding:7px max(4px,calc((100vw - 720px)/2));padding-bottom:max(7px,env(safe-area-inset-bottom));';
 const active=({help:'prayer',prayer:'prayer',chat:'chats',school:'home',publication:'home',publish:'home',notifications:'profile'}[body.dataset.page]||body.dataset.page);
 nav.querySelectorAll('a').forEach(a=>a.classList.toggle('active',a.dataset.nav===active));
}
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',mountNavigation,{once:true});
else mountNavigation();
