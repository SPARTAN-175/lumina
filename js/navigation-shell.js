const NAV_HTML = `<nav class="nav" id="globalNav" aria-label="Navegación principal">
<a href="index.html" data-nav="home"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/></svg><span>Inicio</span></a>
<a href="iglesias.html" data-nav="churches"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 21h18M5 21V9l7-6 7 6v12M9 21v-7h6v7M12 3v7m-3-4h6"/></svg><span>Iglesias</span></a>
<a href="biblia.html" data-nav="bible"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22zM4 5.5v16M8 7h8M8 11h8"/></svg><span>Biblia</span></a>
<a href="oracion.html" data-nav="prayer"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 21s-8-4.5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 6.5-8 11-8 11z"/></svg><span>Oración</span></a>
<a href="chats.html" data-nav="chats"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 5h16v12H8l-4 4z"/><path d="M8 9h8m-8 4h5"/></svg><span>Chats</span></a>
<a href="perfil.html" data-nav="profile"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg><span>Perfil</span></a></nav>`;
const page=document.body?.dataset?.page;
if(page && page!=='auth'){
 document.querySelectorAll('nav.nav').forEach(n=>n.remove());
 document.body.insertAdjacentHTML('beforeend',NAV_HTML);
 const active=({home:'home',churches:'churches',bible:'bible',prayer:'prayer',help:'prayer',chats:'chats',chat:'chats',profile:'profile',school:'home',publication:'home',publish:'home',notifications:'profile',admin:'profile'}[page]||'');
 document.querySelectorAll('#globalNav [data-nav]').forEach(a=>a.classList.toggle('active',a.dataset.nav===active));
}
