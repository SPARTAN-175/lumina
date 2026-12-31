import './navigation-shell.js';
import {mountLuminaRichEditor,sanitizeLuminaRichHtml,luminaRichHtmlToText} from './lumina-rich-editor.js';
import {mountLuminaChat,renderLuminaChatMessage,renderLuminaChatDateDivider} from './lumina-chat.js';
import {mountLuminaChat as mountPrivateLuminaChat,renderLuminaChatMessage as renderPrivateLuminaChatMessage} from './lumina-private-chat.js';
import {auth,db,storage} from './firebase.js';
import {ref as storageRef,uploadBytes,getDownloadURL} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js';
import {onAuthStateChanged,createUserWithEmailAndPassword,signInWithEmailAndPassword,signOut,updateProfile,sendPasswordResetEmail} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {collection,doc,getDoc,getDocs,addDoc,setDoc,updateDoc,deleteDoc,query,where,orderBy,onSnapshot,serverTimestamp,limit,runTransaction} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
let currentUser=null,userData=null,stopListeners=[],registrationInProgress=false;
const $=id=>document.getElementById(id); const page=document.body.dataset.page;
function toast(msg){const el=$('toast');if(!el)return;el.textContent=msg;el.classList.remove('hidden');setTimeout(()=>el.classList.add('hidden'),3000)}
function luminaDialog({title='LUMINA',message='',value='',placeholder='',confirmText='Aceptar',danger=false,input=false}={}){return new Promise(resolve=>{let dlg=$('luminaActionDialog');if(dlg)dlg.remove();dlg=document.createElement('dialog');dlg.id='luminaActionDialog';dlg.className='lumina-action-dialog';dlg.innerHTML=`<form method="dialog" class="lumina-action-panel"><h3>${esc(title)}</h3>${message?`<p>${esc(message)}</p>`:''}${input?`<textarea id="luminaDialogInput" maxlength="4000" placeholder="${esc(placeholder)}"></textarea>`:''}<div class="lumina-dialog-actions"><button type="button" class="btn secondary" data-cancel>Cancelar</button><button type="submit" class="btn ${danger?'danger':''}" data-accept>${esc(confirmText)}</button></div></form>`;document.body.append(dlg);const field=dlg.querySelector('#luminaDialogInput');if(field)field.value=value;const finish=result=>{dlg.close();dlg.remove();resolve(result)};dlg.querySelector('[data-cancel]').onclick=()=>finish(null);dlg.querySelector('form').onsubmit=e=>{e.preventDefault();finish(input?field.value:true)};dlg.addEventListener('cancel',e=>{e.preventDefault();finish(null)},{once:true});dlg.showModal();if(field){field.focus();field.setSelectionRange(field.value.length,field.value.length)}})}
async function luminaConfirm(message,{title='Confirmar acción',danger=false,confirmText='Continuar'}={}){return (await luminaDialog({title,message,danger,confirmText}))===true}
async function luminaPrompt(message,{title='Editar mensaje',value='',placeholder='Escribe aquí'}={}){return luminaDialog({title,message,value,placeholder,input:true,confirmText:'Guardar'})}

function esc(s=''){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function ts(v){if(!v)return '';const d=v.toDate?v.toDate():new Date(v);return d.toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit'})}
function churchId(){return userData?.churchId||''}
function isPlatformAdmin(){return userData?.role==='admin'}
function canPublish(){return isPlatformAdmin()||userData?.role==='publisher'||userData?.role==='churchAdmin'}
function canCounsel(){return isPlatformAdmin()||userData?.role==='counselor'||userData?.role==='churchAdmin'}
function navActive(){document.querySelectorAll('.nav a').forEach(a=>a.classList.toggle('active',a.dataset.nav===({home:'home',churches:'churches',help:'prayer',prayer:'prayer',chats:'chats',chat:'chats',profile:'profile',school:'home',publish:'home',publication:'home',notifications:'profile'}[page]||page)))}
function showAuthRedirect(){if(page!=='auth')location.href='auth.html'}
async function loadUser(u){const ref=doc(db,'users',u.uid);let snap=await getDoc(ref);if(!snap.exists()){await setDoc(ref,{uid:u.uid,email:u.email||'',displayName:u.displayName||'Usuario',role:'member',churchId:null,createdAt:serverTimestamp(),status:'active'});snap=await getDoc(ref)}userData=snap.data()||{uid:u.uid,email:u.email||'',role:'member',churchId:null};try{const profileRef=doc(db,'publicProfiles',u.uid);const profileSnap=await getDoc(profileRef);const savedAlias=(userData.alias||(profileSnap.exists()?profileSnap.data().alias||profileSnap.data().handle:'')||'').trim();const publicData={uid:u.uid,displayName:savedAlias||userData.displayName||u.displayName||'Usuario',displayNameLower:(savedAlias||userData.displayName||u.displayName||'Usuario').toLowerCase(),churchId:userData.churchId||null,discoverable:profileSnap.exists()?!!profileSnap.data().discoverable:false,updatedAt:serverTimestamp()};if(savedAlias){publicData.alias=savedAlias;publicData.handle=savedAlias}if(profileSnap.exists())await updateDoc(profileRef,publicData);else await setDoc(profileRef,{...publicData,createdAt:serverTimestamp()});if(savedAlias){try{await saveUniqueAlias(savedAlias)}catch(aliasMigrationError){console.warn('El alias anterior no pudo reservarse automáticamente; puede estar repetido. Elige otro alias desde Perfil.',aliasMigrationError)}}if(u.email)await setDoc(doc(db,'emailDirectory',encodeURIComponent(u.email.toLowerCase())),{uid:u.uid,emailLower:u.email.toLowerCase(),updatedAt:serverTimestamp()});}catch(profileError){console.warn('No se pudo sincronizar el directorio público; revisa las reglas nuevas de Firestore.',profileError)}}
function randomAlias(){const a=['luz','gracia','fe','vida','roca','esperanza','camino','paz','alabanza','semilla','olivo','cielo','fuente','refugio','promesa'];const b=['azul','firme','viva','serena','fiel','brillante','nueva','fuerte','eterna','valiente','radiante','amable'];return a[Math.floor(Math.random()*a.length)]+b[Math.floor(Math.random()*b.length)]+String(Math.floor(100+Math.random()*900))}
function randomPublicCode(){const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let out='LM-';for(let i=0;i<6;i++)out+=chars[Math.floor(Math.random()*chars.length)];return out}
function randomCommunityCode(){const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let out='IG-';for(let i=0;i<6;i++)out+=chars[Math.floor(Math.random()*chars.length)];return out}
async function ensureCommunityCode(church){if(church.communityCode)return church.communityCode;for(let attempt=0;attempt<12;attempt++){const candidate=randomCommunityCode(),codeRef=doc(db,'communityPublicIds',candidate),churchRef=doc(db,'churches',church.id);try{await runTransaction(db,async tx=>{const [c,occupied]=await Promise.all([tx.get(churchRef),tx.get(codeRef)]);if(!c.exists())throw new Error('No se encontró la comunidad.');if(c.data().communityCode)return;if(occupied.exists())throw new Error('COMMUNITY_CODE_TAKEN');tx.set(codeRef,{churchId:church.id,createdAt:serverTimestamp()});tx.update(churchRef,{communityCode:candidate,updatedAt:serverTimestamp()})});return (await getDoc(churchRef)).data().communityCode||candidate}catch(e){if(e.message!=='COMMUNITY_CODE_TAKEN')throw e}}throw new Error('No se pudo generar un identificador único para la comunidad.')}
function formatCommunityDescription(value='',richHtml=''){if(richHtml)return sanitizeLuminaRichHtml(richHtml);return String(value).replace(/\r\n?/g,'\n').split('\n').map(line=>{let t=esc(line.trim());if(!t)return '<div class="community-description-gap"></div>';if(/^###\s+/.test(t))return `<h4>${t.replace(/^###\s+/,'')}</h4>`;if(/^##\s+/.test(t)||/^#\s+/.test(t))return `<h3>${t.replace(/^#{1,2}\s+/,'')}</h3>`;if(/^[-•]\s+/.test(t))return `<p class="community-description-bullet">• ${t.replace(/^[-•]\s+/,'')}</p>`;t=t.replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/(^|\s)\*(.+?)\*(?=\s|$)/g,'$1<em>$2</em>');return `<p>${t}</p>`}).join('')}
async function ensurePublicCode(){const userRef=doc(db,'users',currentUser.uid);let snap=await getDoc(userRef);let code=snap.data()?.publicCode;if(code)return code;for(let attempt=0;attempt<8;attempt++){const candidate=randomPublicCode();try{await runTransaction(db,async tx=>{const fresh=await tx.get(userRef);if(fresh.data()?.publicCode){code=fresh.data().publicCode;return}const codeRef=doc(db,'publicIds',candidate);const occupied=await tx.get(codeRef);if(occupied.exists())throw new Error('CODE_TAKEN');tx.set(codeRef,{uid:currentUser.uid,createdAt:serverTimestamp()});tx.update(userRef,{publicCode:candidate,updatedAt:serverTimestamp()})});return code||candidate}catch(e){if(e.message!=='CODE_TAKEN')throw e}}throw new Error('No se pudo generar un identificador. Inténtalo de nuevo.')}
async function saveUniqueAlias(raw){const alias=String(raw??'').normalize('NFC').replace(/^@/,'').trim().replace(/\s+/gu,' ');const chars=[...alias].length;if(chars<3||chars>30||! /^[\p{L}\p{N} ._-]+$/u.test(alias))throw new Error('Usa entre 3 y 30 caracteres. Puedes escribir letras, números, espacios, punto, guion o guion bajo.');const key=alias.normalize('NFC').toLocaleLowerCase('es-MX').replace(/\s+/gu,' '),userRef=doc(db,'users',currentUser.uid),profileRef=doc(db,'publicProfiles',currentUser.uid),handleRef=doc(db,'publicHandles',encodeURIComponent(key));await runTransaction(db,async tx=>{const [userSnap,profileSnap,handleSnap]=await Promise.all([tx.get(userRef),tx.get(profileRef),tx.get(handleRef)]);if(handleSnap.exists()&&handleSnap.data().uid!==currentUser.uid)throw new Error('Ese alias ya está ocupado. Prueba otro o usa el dado.');const oldAlias=(userSnap.data()?.alias||profileSnap.data()?.alias||profileSnap.data()?.handle||'').normalize('NFC').trim().replace(/\s+/gu,' '),oldKey=oldAlias.toLocaleLowerCase('es-MX');if(oldKey&&oldKey!==key){const oldRef=doc(db,'publicHandles',encodeURIComponent(oldKey)),oldSnap=await tx.get(oldRef);if(oldSnap.exists()&&oldSnap.data().uid===currentUser.uid)tx.delete(oldRef)}tx.set(handleRef,{uid:currentUser.uid,alias,aliasKey:key,updatedAt:serverTimestamp()});tx.set(userRef,{alias,updatedAt:serverTimestamp()},{merge:true});tx.set(profileRef,{uid:currentUser.uid,alias,handle:alias,displayName:alias,displayNameLower:key,discoverable:profileSnap.exists()?!!profileSnap.data().discoverable:false,updatedAt:serverTimestamp()},{merge:true})});userData.alias=alias;return alias}
async function logSocialActivity(type,details={}){try{await addDoc(collection(db,'socialActivity'),{uid:currentUser.uid,type,title:details.title||'Actividad social',description:details.description||'',targetId:details.targetId||'',targetType:details.targetType||'',publicationId:details.publicationId||'',reaction:details.reaction||'',createdAt:serverTimestamp()})}catch(e){console.warn('No se pudo guardar el historial social:',e)}}
function showSessionRecovery(error){
 const host=page==='auth'?(document.querySelector('.auth-wrap')||document.querySelector('main')):(document.querySelector('main.wrap')||document.body);
 if(!host)return;
 let panel=$('sessionRecoveryPanel');
 if(!panel){panel=document.createElement('section');panel.id='sessionRecoveryPanel';panel.className='card';panel.style.cssText='margin:16px auto;padding:18px;border:1px solid #d9a441;background:#fffaf0;max-width:620px';host.prepend(panel)}
 const detail=error?.code==='permission-denied'
  ?'Firebase Auth reconoce la cuenta, pero Firestore no permite leer el perfil. Puedes cerrar la sesión desde aquí.'
  :'Firebase Auth reconoce la cuenta, pero LUMINA no pudo cargar el perfil. Puedes reintentar o cerrar la sesión.';
 panel.innerHTML=`<h2 style="margin:0 0 8px">Sesión detectada, perfil sin cargar</h2><p id="sessionRecoveryMessage">${esc(detail)}</p><p class="muted small">Cuenta: ${esc(auth.currentUser?.email||'Correo no disponible')}</p><div class="row" style="gap:10px;flex-wrap:wrap"><button type="button" class="btn secondary" id="retrySessionLoad">Reintentar</button><button type="button" class="btn danger" id="closeBrokenSession">Cerrar sesión</button></div>`;
 $('retrySessionLoad').onclick=async()=>{const b=$('retrySessionLoad');b.disabled=true;b.textContent='Cargando…';try{await loadUser(auth.currentUser);panel.remove();if(page==='auth')location.replace('index.html');else await initPage()}catch(err){console.error('Reintento de perfil fallido:',err);const msg=$('sessionRecoveryMessage');if(msg)msg.textContent='No se pudo cargar el perfil: '+(err.message||'Error desconocido');}finally{if($('retrySessionLoad')){$('retrySessionLoad').disabled=false;$('retrySessionLoad').textContent='Reintentar'}}};
 $('closeBrokenSession').onclick=async()=>{const b=$('closeBrokenSession');b.disabled=true;b.textContent='Cerrando…';try{await signOut(auth)}catch(err){console.error('Error al cerrar sesión:',err);$('sessionRecoveryMessage').textContent='No se pudo cerrar la sesión: '+(err.message||'Error desconocido');b.disabled=false;b.textContent='Cerrar sesión'}};
}
let presenceTimer=null,presenceCleanup=null;
function stopPresence(){
 if(presenceTimer)clearInterval(presenceTimer);
 presenceTimer=null;
 if(presenceCleanup)presenceCleanup();
 presenceCleanup=null;
}
function startPresence(user){
 stopPresence();
 if(!user)return;
 let lastInteraction=Date.now();
 const markInteraction=()=>{lastInteraction=Date.now()};
 ['pointerdown','keydown','touchstart','focus'].forEach(type=>document.addEventListener(type,markInteraction,{passive:true}));
 const heartbeat=async()=>{
  if(document.visibilityState==='hidden'||Date.now()-lastInteraction>120000)return;
  try{await updateDoc(doc(db,'publicProfiles',user.uid),{lastActiveAt:serverTimestamp()})}
  catch(err){console.warn('No se pudo actualizar la actividad del perfil:',err)}
 };
 document.addEventListener('visibilitychange',heartbeat);
 heartbeat();
 presenceTimer=setInterval(heartbeat,45000);
 presenceCleanup=()=>{['pointerdown','keydown','touchstart','focus'].forEach(type=>document.removeEventListener(type,markInteraction));document.removeEventListener('visibilitychange',heartbeat)};
}
onAuthStateChanged(auth,async u=>{currentUser=u;if(u){if(registrationInProgress)return;try{await loadUser(u);startPresence(u);$('sessionRecoveryPanel')?.remove();if(page==='auth')location.replace('index.html');else await initPage()}catch(e){console.error('No se pudo cargar el perfil de la sesión activa:',e);showSessionRecovery(e);if(page==='auth')initAuth()}}else{stopPresence();userData=null;$('sessionRecoveryPanel')?.remove();if(page!=='auth'){showAuthRedirect()}else initAuth()}});
function initAuth(){let mode='login';const login=$('tabLogin'),reg=$('tabRegister'),form=$('authForm');if(!form)return;function setMode(m){mode=m;login.classList.toggle('active',m==='login');reg.classList.toggle('active',m==='register');$('nameField').classList.toggle('hidden',m!=='register');$('roleField').classList.toggle('hidden',m!=='register');$('authSubmit').textContent=m==='login'?'Iniciar sesión':'Crear cuenta';$('authMessage').textContent=''}login.onclick=()=>setMode('login');reg.onclick=()=>setMode('register');form.onsubmit=async e=>{e.preventDefault();const email=$('email').value.trim().toLowerCase(),password=$('password').value,submit=$('authSubmit');submit.disabled=true;const original=mode==='login'?'Iniciar sesión':'Crear cuenta';submit.textContent='Comprobando…';try{if(mode==='login'){await signInWithEmailAndPassword(auth,email,password)}else{const name=$('displayName').value.trim();if(!name)throw Error('Escribe tu nombre.');const requestedRole=$('requestedRole').value;registrationInProgress=true;const cred=await createUserWithEmailAndPassword(auth,email,password);await updateProfile(cred.user,{displayName:name});await setDoc(doc(db,'users',cred.user.uid),{uid:cred.user.uid,email,displayName:name,role:'member',churchId:null,status:'active',createdAt:serverTimestamp()});if(requestedRole!=='member'){await addDoc(collection(db,'roleRequests'),{uid:cred.user.uid,email,displayName:name,requestedRole,status:'pending',churchId:null,createdAt:serverTimestamp()})}registrationInProgress=false;location.href='index.html'}}catch(err){registrationInProgress=false;if(auth.currentUser){try{await loadUser(auth.currentUser);location.href='index.html';return}catch(profileErr){console.error('No se pudo completar el perfil después de autenticar.',profileErr)}}$('authMessage').textContent=authError(err)}finally{submit.disabled=false;submit.textContent=original}}}
function authError(e){const map={'auth/email-already-in-use':'Ese correo ya tiene una cuenta.','auth/invalid-credential':'Correo o contraseña incorrectos.','auth/weak-password':'La contraseña debe tener al menos 6 caracteres.','auth/invalid-email':'El correo no es válido.'};return map[e.code]||e.message||'Ocurrió un error.'}
function setupPublicationNavigation(){if(!['publication','chat'].includes(page))return;const isChat=page==='chat',toggle=$(isChat?'chatMenuToggle':'publicationMenuToggle'),nav=$(isChat?'chatNav':'publicationNav'),openClass=isChat?'chat-nav-open':'publication-nav-open';if(!toggle||!nav)return;const close=()=>{document.body.classList.remove(openClass);toggle.setAttribute('aria-expanded','false')};toggle.onclick=()=>{const open=!document.body.classList.contains(openClass);document.body.classList.toggle(openClass,open);toggle.setAttribute('aria-expanded',String(open))};nav.querySelectorAll('a').forEach(a=>a.addEventListener('click',close));document.addEventListener('click',e=>{if(!e.target.closest(isChat?'#chatNav,#chatMenuToggle':'#publicationNav,#publicationMenuToggle'))close()});}
async function initPage(){navActive();setupPublicationNavigation();switch(page){case'home':await homePage();break;case'churches':await churchesPage();break;case'profile':await profilePage();break;case'admin':await adminPage();break;case'publish':await publishPage();break;case'school':await schoolPage();break;case'publication':await publicationPage();break;case'help':await helpPage();break;case'prayer':await prayerPage();break;case'chats':await chatsPage();break;case'chat':await chatPage();break;case'notifications':await notificationsPage();}bindBibleQuickAccess();}
function bindBibleQuickAccess(){document.querySelectorAll('[data-open-bible]').forEach(btn=>btn.onclick=e=>{e.preventDefault();let dlg=document.getElementById('luminaBibleDialog');if(!dlg){dlg=document.createElement('dialog');dlg.id='luminaBibleDialog';dlg.className='bible-quick-dialog';dlg.innerHTML='<div class="bible-quick-head"><strong>Biblia LUMINA</strong><button type="button" class="btn secondary" data-close-quick-bible>Cerrar</button></div><iframe title="Biblia LUMINA" src="biblia.html?embed=1'+(page==='publication'?'&conversation=publication&id='+encodeURIComponent(new URLSearchParams(location.search).get('id')||''):'')+'"></iframe>';document.body.append(dlg);dlg.querySelector('[data-close-quick-bible]').onclick=()=>dlg.close();dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close()})}dlg.showModal()})}
async function getChurch(){if(!churchId())return null;const s=await getDoc(doc(db,'churches',churchId()));return s.exists()?{id:s.id,...s.data()}:null}
async function homePage(){const church=await getChurch();$('churchLabel').textContent=church?church.name:'Únete a una iglesia para ver su contenido';if(!church){$('reflectionVerse').textContent='Tu comunidad comienza aquí';$('reflectionText').textContent='Explora el directorio y únete a tu iglesia.';return}const q=query(collection(db,'publications'),where('churchId','==',churchId()),where('type','==','reflection'),where('status','==','published'),orderBy('publishedAt','desc'),limit(1));onSnapshot(q,s=>{if(s.empty){$('reflectionVerse').textContent='Aún no hay reflexión publicada';$('reflectionText').textContent='Cuando tu iglesia comparta una reflexión, aparecerá aquí.';return}const d=s.docs[0];const x=d.data();$('reflectionVerse').textContent=x.verse||x.title;$('reflectionText').textContent=x.body||'';$('reflectionQuestion').textContent=x.question||'';$('reflectionQuestion').classList.toggle('hidden',!x.question);$('reflectionAuthor').textContent=x.authorName||'';$('reflectionComments').href='publicacion.html?id='+d.id});const cq=query(collection(db,'publications'),where('churchId','==',churchId()),where('type','==','class'),where('status','==','published'),orderBy('publishedAt','desc'),limit(3));onSnapshot(cq,s=>{$('homeClasses').innerHTML=s.empty?'<div class="empty">Todavía no hay clases publicadas.</div>':s.docs.map(d=>`<a class="list-item" href="publicacion.html?id=${d.id}"><h3>${esc(d.data().title)}</h3><p>${esc(d.data().verse||'Clase de Escuela Dominical')}</p></a>`).join('')})}
async function churchesPage(){
 const list=$('churchList');if(!list)return;let all=[];
 const snap=await getDocs(query(collection(db,'churches'),where('status','==','active')));
 all=snap.docs.map(d=>({id:d.id,...d.data()}));
 const owned=all.find(c=>c.ownerUid===currentUser.uid||c.createdBy===currentUser.uid);
 const manager=$('churchManager');
 if(manager&&owned){
  manager.classList.remove('hidden');
  const nameInput=$('managedChurchName'),save=$('saveChurchName');
  if(nameInput)nameInput.value=owned.name||'';
  if(save)save.onclick=async()=>{const name=(nameInput?.value||'').trim();if(!name)return toast('Escribe el nombre de la comunidad.');save.disabled=true;try{await updateDoc(doc(db,'churches',owned.id),{name,updatedAt:serverTimestamp()});toast('Nombre de la comunidad actualizado.');const item=all.find(c=>c.id===owned.id);if(item)item.name=name;draw($('churchSearch')?.value||'')}catch(e){toast('No se pudo actualizar el nombre: '+e.message)}finally{save.disabled=false}};
  const pendingBox=$('churchPendingList'),membersBox=$('churchMembersList');
  if(pendingBox)try{
   const requests=await getDocs(query(collection(db,'churchMembershipRequests'),where('churchId','==',owned.id),where('status','==','pending')));
   pendingBox.innerHTML=requests.empty?'<div class="empty">No hay solicitudes pendientes.</div>':requests.docs.map(d=>{const x=d.data();return `<div class="list-item"><strong>${esc(x.displayName||x.email||'Usuario')}</strong><p class="small muted">${esc(x.email||'')}</p><div class="row"><button class="btn" data-approve-member="${d.id}">Aprobar</button><button class="btn danger" data-reject-member="${d.id}">Rechazar</button></div></div>`}).join('');
   pendingBox.querySelectorAll('[data-approve-member]').forEach(b=>b.onclick=()=>resolveChurchMember(b.dataset.approveMember,'approved',owned.id));
   pendingBox.querySelectorAll('[data-reject-member]').forEach(b=>b.onclick=()=>resolveChurchMember(b.dataset.rejectMember,'rejected',owned.id));
  }catch(e){console.error('Solicitudes de membresía:',e);pendingBox.innerHTML='<div class="empty">No se pudieron cargar las solicitudes. Revisa las reglas de Firestore.</div>'}
  if(membersBox)try{
   const members=await getDocs(query(collection(db,'users'),where('churchId','==',owned.id)));
   membersBox.innerHTML=`<p class="muted small">Participantes activos: ${members.size}</p>`+(members.empty?'<div class="empty">Aún no hay participantes.</div>':members.docs.map(d=>{const x=d.data();return `<div class="list-item row between"><div><strong>${esc(x.alias||x.displayName||'Miembro')}</strong><p class="small muted">${esc(x.email||'')}</p></div>${d.id===currentUser.uid?'<span class="pill">Creador</span>':`<div class="row"><button type="button" class="btn secondary" data-suspend-member="${d.id}">Suspender</button><button type="button" class="btn danger" data-remove-member="${d.id}">Eliminar</button></div>`}</div>`}).join(''));
   membersBox.querySelectorAll('[data-suspend-member]').forEach(b=>b.onclick=()=>changeChurchMemberStatus(b.dataset.suspendMember,owned.id,'suspended'));
   membersBox.querySelectorAll('[data-remove-member]').forEach(b=>b.onclick=()=>changeChurchMemberStatus(b.dataset.removeMember,owned.id,'removed'));
  }catch(e){console.error('Participantes:',e);membersBox.innerHTML='<div class="empty">No se pudieron cargar los participantes. Revisa las reglas de Firestore.</div>'}
 }
 function draw(term=''){const needle=term.trim().toLocaleLowerCase('es-MX');const filtered=all.filter(c=>[c.name,c.city,c.communityCode,c.description].filter(Boolean).join(' ').toLocaleLowerCase('es-MX').includes(needle));list.innerHTML=filtered.length?filtered.map(c=>`<div class="list-item"><div class="row between"><div><h3>${esc(c.name)}</h3><p>${esc(c.city||'')}</p>${c.communityCode?`<small class="community-public-code">ID: ${esc(c.communityCode)}</small>`:''}<span class="pill">Comunidad activa</span></div><button class="btn" data-join="${c.id}" ${churchId()?'disabled':''}>${churchId()===c.id?'Mi iglesia':churchId()?'Ya perteneces a una iglesia':'Solicitar ingreso'}</button></div></div>`).join(''):'<div class="empty">No encontramos comunidades. Prueba con su nombre o identificador.</div>';list.querySelectorAll('[data-join]').forEach(b=>b.onclick=()=>requestChurchMembership(b.dataset.join))}
 draw();$('churchSearch')?.addEventListener('input',e=>draw(e.target.value));
 $('requestChurchBtn')?.addEventListener('click',async()=>{const name=prompt('Nombre de la iglesia que deseas encontrar:');if(name?.trim()){await addDoc(collection(db,'churchRequests'),{name:name.trim(),uid:currentUser.uid,email:currentUser.email,status:'pending',createdAt:serverTimestamp()});toast('Solicitud enviada.')}});
}
async function requestChurchMembership(id){
 if(churchId())return toast('Ya perteneces a una comunidad.');
 const ref=doc(db,'churchMembershipRequests',`${currentUser.uid}__${id}`);
 try{const old=await getDoc(ref);if(old.exists()&&old.data().status==='pending')return toast('Ya tienes una solicitud pendiente.');await setDoc(ref,{uid:currentUser.uid,churchId:id,displayName:userData.alias||userData.displayName||currentUser.displayName||'Usuario',email:currentUser.email||'',status:'pending',createdAt:serverTimestamp(),updatedAt:serverTimestamp()});toast('Solicitud enviada al creador de la comunidad.')}catch(e){toast('No se pudo enviar la solicitud: '+e.message)}
}
async function resolveChurchMember(requestId,status,cid){
 try{const ref=doc(db,'churchMembershipRequests',requestId),snap=await getDoc(ref);if(!snap.exists()||snap.data().churchId!==cid||snap.data().status!=='pending')return toast('La solicitud ya no está disponible.');const x=snap.data();await updateDoc(ref,{status,reviewedBy:currentUser.uid,reviewedAt:serverTimestamp(),updatedAt:serverTimestamp()});if(status==='approved'){await updateDoc(doc(db,'users',x.uid),{churchId:cid,membershipStatus:'active',suspendedChurchId:null,updatedAt:serverTimestamp()});try{await updateDoc(doc(db,'publicProfiles',x.uid),{churchId:cid,updatedAt:serverTimestamp()})}catch(e){console.warn('Perfil público de miembro:',e)}}toast(status==='approved'?'Miembro aprobado.':'Solicitud rechazada.');await churchesPage()}catch(e){console.error('Aprobación de miembro:',e);toast('No se pudo procesar la solicitud: '+e.message)}
}
async function changeChurchMemberStatus(uid,cid,status){
 const action=status==='suspended'?'suspender':'eliminar';if(!await luminaConfirm(`¿Deseas ${action} a este participante? Sus conversaciones privadas se conservarán.`,{danger:true,confirmText:status==='suspended'?'Suspender':'Eliminar'}))return;
 try{await updateDoc(doc(db,'users',uid),{churchId:null,suspendedChurchId:cid,membershipStatus:status,updatedAt:serverTimestamp()});try{await updateDoc(doc(db,'publicProfiles',uid),{churchId:null,updatedAt:serverTimestamp()})}catch(e){console.warn(e)}toast(status==='suspended'?'Participante suspendido.':'Participante eliminado.');await churchesPage()}catch(e){toast('No se pudo actualizar el participante: '+e.message)}
}
async function profilePage(){
 const name=userData.displayName||currentUser.displayName||'Usuario';
 const nameEl=$('profileName'),initialEl=$('profileInitial'),emailEl=$('profileEmail'),nameInput=$('profileNameInput'),avatar=$('profileAvatar');
 if(nameEl)nameEl.textContent=name;
 if(initialEl)initialEl.textContent=name[0].toUpperCase();
 if(emailEl)emailEl.textContent=currentUser.email||'';
 if(nameInput)nameInput.value=name;
 if(avatar&&userData.photoURL)avatar.innerHTML=`<img src="${esc(userData.photoURL)}" alt="Foto de perfil">`;
 const photoInput=$('profilePhotoInput');
 photoInput?.addEventListener('change',async()=>{const file=photoInput.files?.[0];if(!file)return;if(!file.type.startsWith('image/')||file.size>5*1024*1024){toast('Selecciona una imagen de máximo 5 MB.');photoInput.value='';return}const label=document.querySelector('.profile-photo-button');if(label){label.textContent='Subiendo…';label.style.pointerEvents='none'}try{const path=`users/${currentUser.uid}/profile/avatar_${Date.now()}`;const r=storageRef(storage,path);await uploadBytes(r,file,{contentType:file.type,customMetadata:{ownerUid:currentUser.uid}});const photoURL=await getDownloadURL(r);await updateDoc(doc(db,'users',currentUser.uid),{photoURL,photoPath:path,updatedAt:serverTimestamp()});await updateDoc(doc(db,'publicProfiles',currentUser.uid),{photoURL,updatedAt:serverTimestamp()});userData.photoURL=photoURL;if(avatar)avatar.innerHTML=`<img src="${esc(photoURL)}" alt="Foto de perfil">`;toast('Foto de perfil actualizada.')}catch(err){console.error(err);toast('No se pudo guardar la foto: '+err.message)}finally{photoInput.value='';if(label){label.textContent='Cambiar foto';label.style.pointerEvents=''}}});
 const discoverToggle=$('discoverToggle');
 if(discoverToggle){try{const publicProfile=await getDoc(doc(db,'publicProfiles',currentUser.uid));discoverToggle.checked=publicProfile.exists()&&publicProfile.data().discoverable===true}catch(e){discoverToggle.checked=false;console.warn('No se pudo leer la visibilidad',e)}discoverToggle.addEventListener('change',async()=>{const enabled=discoverToggle.checked;discoverToggle.disabled=true;try{await updateDoc(doc(db,'publicProfiles',currentUser.uid),{discoverable:enabled,updatedAt:serverTimestamp()});userData.discoverable=enabled;toast(enabled?'Ahora pueden encontrarte en Comunidad.':'Ya no aparecerás en sugerencias.')}catch(e){discoverToggle.checked=!enabled;toast('No se pudo actualizar la visibilidad: '+e.message)}finally{discoverToggle.disabled=false}})}
 const uidEl=$('profileUid'),aliasEl=$('profileAlias'),aliasInput=$('profileAliasInput'),publicCodeEl=$('profilePublicCode');
 const publicSnap=await getDoc(doc(db,'publicProfiles',currentUser.uid));
 const aliasValue=(userData.alias||(publicSnap.exists()?publicSnap.data().alias||publicSnap.data().handle:'')||'').trim();
 try{const code=await ensurePublicCode();if(uidEl)uidEl.textContent=code;if(publicCodeEl)publicCodeEl.textContent=code}catch(e){console.error('Identificador público:',e);if(uidEl)uidEl.textContent='No disponible';toast('No se pudo generar tu identificador público: '+e.message)}
 if(aliasEl)aliasEl.textContent=aliasValue?'@'+aliasValue:'Sin alias';
 if(aliasInput)aliasInput.value=aliasValue;
 $('copyProfileUid')?.addEventListener('click',async()=>{const code=publicCodeEl?.textContent||uidEl?.textContent||'';try{await navigator.clipboard.writeText(code);toast('Identificador público copiado.')}catch(e){toast('No se pudo copiar el identificador.')}});
 $('shareProfileId')?.addEventListener('click',async()=>{const code=publicCodeEl?.textContent||uidEl?.textContent||'';const url=new URL('perfil-publico.html?code='+encodeURIComponent(code),location.href).href;try{if(navigator.share)await navigator.share({title:'Mi perfil en LUMINA',text:'Encuéntrame en LUMINA con el código '+code,url});else{await navigator.clipboard.writeText(url);toast('Enlace del perfil copiado.')}await logSocialActivity('profile_share',{title:'Compartiste tu perfil',description:'Compartiste tu perfil de LUMINA.',targetType:'profile',targetId:currentUser.uid})}catch(e){if(e.name!=='AbortError')toast('No se pudo compartir el perfil.')}});
 const saveAliasBtn=$('saveProfileAlias'),rollAliasBtn=$('generateProfileAlias');
 if(saveAliasBtn)saveAliasBtn.onclick=async()=>{saveAliasBtn.disabled=true;try{const next=await saveUniqueAlias(aliasInput?.value||'');if(aliasEl)aliasEl.textContent='@'+next;await logSocialActivity('alias_change',{title:'Actualizaste tu alias',description:'Tu alias público ahora es @'+next,targetType:'profile',targetId:currentUser.uid});toast('Alias único guardado correctamente.')}catch(e){console.error('Error al guardar alias único:',e);toast(e.message==='Ese alias ya está ocupado. Prueba otro o usa el dado.'?e.message:'No se pudo guardar el alias: '+e.message)}finally{saveAliasBtn.disabled=false}};
 if(rollAliasBtn)rollAliasBtn.onclick=async()=>{rollAliasBtn.disabled=true;try{let chosen='';for(let i=0;i<8;i++){const candidate=randomAlias();try{chosen=await saveUniqueAlias(candidate);break}catch(e){if(!String(e.message).includes('ya está ocupado'))throw e}}if(!chosen)throw new Error('No se encontró un alias libre. Vuelve a lanzar el dado.');if(aliasInput)aliasInput.value=chosen;if(aliasEl)aliasEl.textContent='@'+chosen;await logSocialActivity('alias_generated',{title:'Generaste un alias',description:'Tu nuevo alias es @'+chosen,targetType:'profile',targetId:currentUser.uid});toast('Alias aleatorio único generado.')}catch(e){console.error('Generación de alias:',e);toast('No se pudo generar el alias: '+e.message)}finally{rollAliasBtn.disabled=false}};
 const resetPasswordBtn=$('sendPasswordReset');if(resetPasswordBtn)resetPasswordBtn.onclick=async()=>{resetPasswordBtn.disabled=true;try{await sendPasswordResetEmail(auth,currentUser.email);toast('Enviamos a tu correo el enlace seguro para cambiar tu contraseña.')}catch(e){toast('No se pudo enviar el enlace: '+e.message)}finally{resetPasswordBtn.disabled=false}};
 const activityBox=$('profileActivity');if(activityBox){try{
  const activity=await getDocs(query(collection(db,'socialActivity'),where('uid','==',currentUser.uid),limit(100)));
  const entries=activity.docs.sort((a,b)=>(b.data().createdAt?.seconds||0)-(a.data().createdAt?.seconds||0)).slice(0,50);
  activityBox.innerHTML=entries.length?entries.map(d=>{const x=d.data(),isComment=x.type==='comment'||x.targetType==='comment',isReaction=x.type==='reaction',canOpen=!!(x.publicationId||x.targetType==='publications'),when=ts(x.createdAt);
   const actions=`${canOpen?`<button type="button" class="btn secondary small" data-activity-open="${esc(x.publicationId||x.targetId)}">Ver publicación</button>`:''}${isComment?`<button type="button" class="btn secondary small" data-activity-edit-comment="${esc(x.targetId)}">Editar comentario</button><button type="button" class="btn danger small" data-activity-delete-comment="${esc(x.targetId)}">Eliminar comentario</button>`:''}${isReaction?`<button type="button" class="btn secondary small" data-activity-remove-reaction="${esc(x.targetId)}" data-reaction-target="${esc(x.targetType||'publications')}" data-reaction="${esc(x.reaction||'')}">Quitar reacción</button>`:''}`;
   return `<article class="profile-activity-item" data-activity-id="${d.id}"><strong>${esc(x.title||'Actividad social')}</strong><p>${esc(x.description||'')}</p><small>${when}</small>${actions?`<div class="profile-activity-actions">${actions}</div>`:''}</article>`;
  }).join(''):'<div class="empty">Todavía no hay actividad registrada.</div>';
  activityBox.onclick=async event=>{
   const open=event.target.closest('[data-activity-open]');if(open){location.href='publicacion.html?id='+encodeURIComponent(open.dataset.activityOpen);return}
   const edit=event.target.closest('[data-activity-edit-comment]');if(edit){try{const ref=doc(db,'comments',edit.dataset.activityEditComment),snap=await getDoc(ref);if(!snap.exists()||snap.data().uid!==currentUser.uid)return toast('No puedes editar este comentario.');const value=await luminaPrompt('Modifica tu comentario.',{value:snap.data().text||'',placeholder:'Escribe tu comentario…'});if(value===null)return;const text=value.trim();if(!text)return toast('El comentario no puede quedar vacío.');await updateDoc(ref,{text,editedAt:serverTimestamp()});toast('Comentario actualizado.')}catch(err){toast('No se pudo editar el comentario: '+err.message)}return}
   const del=event.target.closest('[data-activity-delete-comment]');if(del){if(!await luminaConfirm('¿Eliminar tu comentario? Esta acción no se puede deshacer.',{title:'Eliminar comentario',danger:true,confirmText:'Eliminar'}))return;try{const ref=doc(db,'comments',del.dataset.activityDeleteComment),snap=await getDoc(ref);if(!snap.exists()||snap.data().uid!==currentUser.uid)return toast('No puedes eliminar este comentario.');await deleteDoc(ref);del.closest('.profile-activity-item')?.remove();toast('Comentario eliminado.')}catch(err){toast('No se pudo eliminar el comentario: '+err.message)}return}
   const reaction=event.target.closest('[data-activity-remove-reaction]');if(reaction){if(!await luminaConfirm('¿Quitar tu reacción de esta publicación o comentario?',{title:'Quitar reacción',danger:true,confirmText:'Quitar'}))return;try{const targetType=reaction.dataset.reactionTarget,targetId=reaction.dataset.activityRemoveReaction;await deleteDoc(doc(db,targetType,targetId,'reacciones',currentUser.uid));reaction.closest('.profile-activity-item')?.remove();toast('Reacción retirada.')}catch(err){toast('No se pudo quitar la reacción: '+err.message)}}
  };
 }catch(e){console.warn('Historial social:',e);activityBox.innerHTML='<div class="empty">No se pudo cargar el historial. Revisa las reglas e índices de Firestore.</div>'}}

 const rolesEl=$('profileRoles');if(rolesEl)rolesEl.textContent=({admin:'Administrador de plataforma',churchAdmin:'Administrador de iglesia',publisher:'Publicador',counselor:'Consejero',member:'Miembro'}[userData.role]||'Miembro');
 const churchEl=$('profileChurch');try{const church=await getChurch();if(church){try{church.communityCode=await ensureCommunityCode(church)}catch(codeError){console.warn('Identificador de comunidad:',codeError)}const description=church.description||'Comunidad cristiana en LUMINA.';const descriptionHtml=church.descriptionHtml||'';if(churchEl)churchEl.innerHTML=`<div class="profile-community-card">${church.logoURL?`<img src="${esc(church.logoURL)}" alt="" class="profile-community-logo">`:''}<div class="profile-community-content"><h3>${esc(church.name||'Mi comunidad')}</h3>${church.communityCode?`<p class="community-public-code">Identificador: <strong>${esc(church.communityCode)}</strong></p>`:''}<div class="community-description">${formatCommunityDescription(description,descriptionHtml)}</div><small>${esc(church.city||'')}${church.memberCount!=null?' · '+esc(church.memberCount)+' participantes':''}</small></div></div>`}else if(churchEl)churchEl.textContent='Aún no perteneces a una iglesia.';const owner=church&&(church.ownerUid===currentUser.uid||church.createdBy===currentUser.uid);$('profileCommunityEdit')?.classList.toggle('hidden',!owner);if(owner){$('profileCommunityName').value=church.name||'';$('profileCommunityCity').value=church.city||'';const codeInput=$('profileCommunityCode');if(codeInput)codeInput.value=church.communityCode||'';const richEditor=mountLuminaRichEditor($('profileCommunityEditor'),{value:church.descriptionHtml||formatCommunityDescription(church.description||'')});$('saveProfileCommunity')?.addEventListener('click',async()=>{const name=$('profileCommunityName').value.trim(),descriptionHtml=sanitizeLuminaRichHtml(richEditor.getHtml()),description=luminaRichHtmlToText(descriptionHtml),city=$('profileCommunityCity').value.trim();if(!name)return toast('Escribe el nombre de la comunidad.');if([...description].length>5000)return toast('La descripción no puede superar 5000 caracteres.');try{const code=church.communityCode||await ensureCommunityCode(church);await updateDoc(doc(db,'churches',church.id),{name,description,descriptionHtml,city,communityCode:code,updatedAt:serverTimestamp()});church.name=name;church.description=description;church.descriptionHtml=descriptionHtml;church.city=city;church.communityCode=code;toast('Perfil de comunidad actualizado.');if(churchEl)churchEl.innerHTML=`<div class="profile-community-card"><div class="profile-community-content"><h3>${esc(name)}</h3><p class="community-public-code">Identificador: <strong>${esc(code)}</strong></p><div class="community-description">${formatCommunityDescription(description,descriptionHtml)}</div><small>${esc(city)}</small></div></div>`}catch(e){console.error('No se pudo actualizar el perfil de comunidad:',e);toast('No se pudo actualizar la comunidad: '+e.message)}})}}catch(e){console.warn('No se pudo cargar la iglesia del perfil',e);if(churchEl)churchEl.textContent='No se pudo cargar la iglesia.'}
 const adminLink=$('adminLink');if(adminLink)adminLink.style.display=(isPlatformAdmin()||['churchAdmin','publisher'].includes(userData.role))?'flex':'none';
 const saveProfile=$('saveProfile');if(saveProfile&&nameInput)saveProfile.onclick=async()=>{const n=nameInput.value.trim();if(!n)return toast('Escribe tu nombre.');await updateDoc(doc(db,'users',currentUser.uid),{displayName:n});await updateProfile(currentUser,{displayName:n});userData.displayName=n;try{await updateDoc(doc(db,'publicProfiles',currentUser.uid),{displayName:n,displayNameLower:n.toLowerCase(),handle:n.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'').slice(0,18)+'-'+currentUser.uid.slice(0,8),updatedAt:serverTimestamp()})}catch(e){console.warn('No se pudo actualizar el perfil público',e)}toast('Perfil actualizado.')};
 const logoutBtn=$('logoutBtn');if(logoutBtn)logoutBtn.onclick=()=>signOut(auth);
 const requestPublisher=$('requestPublisher');if(requestPublisher)requestPublisher.onclick=()=>requestRole('publisher');
 const requestCounselor=$('requestCounselor');if(requestCounselor)requestCounselor.onclick=()=>requestRole('counselor');

 const requestBox=$('profileFriendRequests');
 if(requestBox){const stop=onSnapshot(query(collection(db,'friendRequests'),where('toUid','==',currentUser.uid),where('status','==','pending')),async snap=>{if(snap.empty){requestBox.innerHTML='<p class="muted small">No tienes solicitudes pendientes.</p>';return}const rows=await Promise.all(snap.docs.map(async d=>{const x=d.data();let p={displayName:x.fromName||'Usuario',photoURL:''};try{const ps=await getDoc(doc(db,'publicProfiles',x.fromUid));if(ps.exists())p={...p,...ps.data()}}catch(_){}return `<div class="profile-person-row"><a class="profile-person-main" href="perfil-publico.html?uid=${encodeURIComponent(x.fromUid)}"><span class="profile-mini-avatar">${p.photoURL?`<img src="${esc(p.photoURL)}" alt="">`:esc((p.displayName||'U').slice(0,1).toUpperCase())}</span><span><strong>${esc(p.displayName||x.fromName||'Usuario')}</strong><small>Quiere agregarte a sus amigos</small></span></a><div class="profile-person-actions"><button class="btn small" data-profile-accept="${d.id}">Aceptar</button><button class="btn ghost small" data-profile-reject="${d.id}">Rechazar</button></div></div>`}));requestBox.innerHTML=rows.join('');requestBox.querySelectorAll('[data-profile-accept]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{const r=doc(db,'friendRequests',b.dataset.profileAccept),x=(await getDoc(r)).data();await updateDoc(r,{status:'accepted',respondedAt:serverTimestamp()});await setDoc(doc(db,'friendships',pairKey(x.fromUid,x.toUid)),{members:[x.fromUid,x.toUid],createdAt:serverTimestamp()});await addDoc(collection(db,'notifications'),{uid:x.fromUid,title:'Solicitud aceptada',body:(userData.displayName||'Un usuario')+' aceptó tu solicitud.',type:'friend_accepted',createdAt:serverTimestamp(),read:false});toast('Ahora ya son amigos.')}catch(e){toast('No se pudo aceptar: '+e.message)}finally{b.disabled=false}});requestBox.querySelectorAll('[data-profile-reject]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{await updateDoc(doc(db,'friendRequests',b.dataset.profileReject),{status:'rejected',respondedAt:serverTimestamp()});toast('Solicitud rechazada.')}catch(e){toast('No se pudo rechazar: '+e.message)}finally{b.disabled=false}})},e=>{console.warn('Solicitudes de amistad:',e);requestBox.innerHTML='<p class="muted small">No se pudieron cargar las solicitudes. Revisa los permisos de friendRequests.</p>'});stopListeners.push(stop)}
 const friendsBox=$('profileFriends');
 if(friendsBox){const stop=onSnapshot(query(collection(db,'friendships'),where('members','array-contains',currentUser.uid)),async snap=>{const count=$('profileFriendsCount');if(count)count.textContent=String(snap.size);if(snap.empty){friendsBox.innerHTML='<p class="muted small">Todavía no tienes amigos agregados.</p>';return}const people=await Promise.all(snap.docs.map(async d=>{const uid=(d.data().members||[]).find(x=>x!==currentUser.uid);if(!uid)return '';try{const ps=await getDoc(doc(db,'publicProfiles',uid));const x=ps.exists()?ps.data():{};return `<div class="profile-person-row profile-friend-row"><a class="profile-person-main" href="perfil-publico.html?uid=${encodeURIComponent(uid)}"><span class="profile-mini-avatar">${x.photoURL?`<img src="${esc(x.photoURL)}" alt="">`:esc((x.displayName||'U').slice(0,1).toUpperCase())}</span><span class="profile-person-text"><strong>${esc(x.displayName||'Amigo')}</strong><small>${esc(x.handle?'@'+x.handle:'Amigo de LUMINA')}</small></span></a><button type="button" class="btn ghost small profile-remove-friend" data-remove-friend="${esc(d.id)}" data-friend-name="${esc(x.displayName||'este amigo')}">Eliminar amigo</button></div>`}catch(_){return ''}}));friendsBox.innerHTML=people.filter(Boolean).join('')||'<p class="muted small">No se pudieron cargar los perfiles de tus amigos.</p>';friendsBox.querySelectorAll('[data-remove-friend]').forEach(button=>button.onclick=async()=>{const friendName=button.dataset.friendName||'este amigo';const confirmed=await luminaConfirm(`Si eliminas a ${friendName} de tus amigos, dejará de aparecer en tu lista y ya no figurará como tu amigo. El historial de mensajes y la conversación no se eliminarán. Si desean volver a ser amigos, tendrán que enviarse y aceptar una nueva solicitud. ¿Quieres continuar?`,{title:'Eliminar amigo',danger:true,confirmText:'Sí, eliminar'});if(!confirmed)return;button.disabled=true;try{await deleteDoc(doc(db,'friendships',button.dataset.removeFriend));toast(`${friendName} fue eliminado de tu lista de amigos.`)}catch(err){console.error('No se pudo eliminar la amistad:',err);toast('No se pudo eliminar al amigo: '+(err.code||err.message));button.disabled=false}})},e=>{console.warn('Amigos:',e);friendsBox.innerHTML='<p class="muted small">No se pudieron cargar tus amigos. Revisa los permisos de friendships.</p>'});stopListeners.push(stop)}
}
async function requestRole(role){const q=query(collection(db,'roleRequests'),where('uid','==',currentUser.uid),where('status','==','pending'));const s=await getDocs(q);if(!s.empty)return toast('Ya tienes una solicitud pendiente.');await addDoc(collection(db,'roleRequests'),{uid:currentUser.uid,email:currentUser.email,displayName:userData.displayName,requestedRole:role,status:'pending',churchId:churchId(),createdAt:serverTimestamp()});toast('Solicitud enviada para revisión.')}
async function adminPage(){
 const platform=isPlatformAdmin();
 const churchAdmin=userData.role==='churchAdmin';
 const publisher=userData.role==='publisher';
 if(!platform&&!churchAdmin&&!publisher){$('adminContent').innerHTML='<div class="empty">Tu cuenta todavía no tiene permisos de publicación o administración.</div>';return}
 $('adminSubtitle').textContent=platform?'Administración general de LUMINA':churchAdmin?'Administración de tu iglesia':'Panel de publicador';
 const createChurchTile=(platform||publisher)?'<button class="admin-tile" id="newChurch"><strong>＋ Crear iglesia o grupo</strong><span>Publica tu comunidad en el directorio para que otros puedan unirse</span></button>':'';
 $('adminContent').innerHTML=platform?`<div class="admin-grid">${createChurchTile}<button class="admin-tile" id="manageChurches"><strong>⌂ Iglesias</strong><span>Administrar congregaciones</span></button><button class="admin-tile" id="manageRequests"><strong>✓ Solicitudes</strong><span>Revisar permisos de usuarios</span></button><button class="admin-tile" id="manageUsers"><strong>◎ Miembros</strong><span>Consultar cuentas</span></button><button class="admin-tile" id="importLegacy"><strong>↻ Importar contenido anterior</strong><span>Traer reflexión y clases antiguas</span></button></div><div id="adminPanel" class="card"><h2>Administración</h2><div id="adminList" class="list">Selecciona una sección.</div></div>`:
 `<div class="admin-grid">${createChurchTile}<a class="admin-tile" href="publicar.html"><strong>＋ Crear publicación</strong><span>Reflexión o clase</span></a><button class="admin-tile" id="manageRequests"><strong>✓ Solicitudes</strong><span>Autorizar publicadores y consejeros</span></button></div><div class="card"><h2>Mis publicaciones</h2><div id="adminList" class="list">Cargando...</div></div>`;
 if($('newChurch'))$('newChurch').onclick=createChurchFromPanel;
 if($('manageRequests'))$('manageRequests').onclick=loadRoleRequests;
 if(platform){$('manageChurches').onclick=loadChurchesAdmin;$('manageUsers').onclick=loadUsersAdmin;$('importLegacy').onclick=importLegacyContent;await loadRoleRequests()}
 else if(churchAdmin)await loadMyPublications();
 else if(churchId())await loadMyPublications();
 else $('adminList').innerHTML='<div class="empty">Crea tu iglesia o grupo para comenzar a publicar.</div>';
}
async function importLegacyContent(){
 if(!churchId()){toast('Primero únete a la iglesia destino desde Iglesias.');return}
 if(!confirm('Se copiarán los contenidos anteriores a tu iglesia actual. No se borrarán los registros originales. ¿Continuar?'))return;
 const target=churchId();let count=0;
 const oldRef=await getDoc(doc(db,'reflexion_actual','actual'));
 if(oldRef.exists()){
  const x=oldRef.data();const existsOld=await getDocs(query(collection(db,'publications'),where('legacySource','==','reflexion_actual/actual'),where('churchId','==',target)));
  if(existsOld.empty){await addDoc(collection(db,'publications'),{churchId:target,type:'reflection',title:'Reflexión del día',verse:x.versiculo||'',body:x.texto||'',question:x.pregunta||'',status:'published',publishedAt:serverTimestamp(),createdAt:serverTimestamp(),updatedAt:serverTimestamp(),createdBy:currentUser.uid,authorName:userData.displayName,legacySource:'reflexion_actual/actual'});count++}
 }
 const oldThemes=await getDocs(collection(db,'temas_escuela'));
 for(const d of oldThemes.docs){const existsOld=await getDocs(query(collection(db,'publications'),where('legacySource','==',`temas_escuela/${d.id}`),where('churchId','==',target)));if(!existsOld.empty)continue;const x=d.data();await addDoc(collection(db,'publications'),{churchId:target,type:'class',title:x.titulo||'Clase',verse:x.versiculo||'',verseText:x.textoVersiculo||'',body:x.resumen||'',activity:x.actividad||'',status:'published',publishedAt:x.fecha?new Date(x.fecha):serverTimestamp(),createdAt:serverTimestamp(),updatedAt:serverTimestamp(),createdBy:currentUser.uid,authorName:userData.displayName,legacySource:`temas_escuela/${d.id}`});count++}
 toast(`Importación terminada: ${count} publicaciones copiadas.`);
}

async function loadRoleRequests(){const box=$('adminList');const q0=isPlatformAdmin()?query(collection(db,'roleRequests'),where('status','==','pending')):query(collection(db,'roleRequests'),where('churchId','==',churchId()),where('status','==','pending'));const s=await getDocs(q0);box.innerHTML=s.empty?'<div class="empty">No hay solicitudes pendientes.</div>':s.docs.map(d=>{const x=d.data();return `<div class="list-item"><h3>${esc(x.displayName||x.email)}</h3><p>${esc(x.email)} · ${esc(x.requestedRole)}</p><div class="row"><button class="btn success" data-approve="${d.id}">Aprobar</button><button class="btn danger" data-reject="${d.id}">Rechazar</button></div></div>`}).join('');box.querySelectorAll('[data-approve]').forEach(b=>b.onclick=()=>resolveRole(b.dataset.approve,true));box.querySelectorAll('[data-reject]').forEach(b=>b.onclick=()=>resolveRole(b.dataset.reject,false))}
async function resolveRole(id,ok){const ref=doc(db,'roleRequests',id),s=await getDoc(ref),x=s.data();await updateDoc(ref,{status:ok?'approved':'rejected',reviewedBy:currentUser.uid,reviewedAt:serverTimestamp()});if(ok){const roles=x.requestedRole==='both'?['publisher','counselor']:[x.requestedRole];const role=roles.includes('publisher')?'publisher':'counselor';await updateDoc(doc(db,'users',x.uid),{role,approvedRoles:roles});await addDoc(collection(db,'notifications'),{uid:x.uid,churchId:x.churchId||null,title:'Solicitud aprobada',body:'Tus permisos han sido actualizados.',createdAt:serverTimestamp(),read:false})}toast(ok?'Solicitud aprobada.':'Solicitud rechazada.');loadRoleRequests()}
async function loadChurchesAdmin(){const s=await getDocs(collection(db,'churches'));$('adminList').innerHTML=s.empty?'Sin iglesias':s.docs.map(d=>`<div class="list-item"><h3>${esc(d.data().name)}</h3><p>${esc(d.data().city||'')}</p><span class="pill">${esc(d.data().status||'active')}</span></div>`).join('')}
async function loadUsersAdmin(){const s=await getDocs(collection(db,'users'));$('adminList').innerHTML=s.docs.map(d=>`<div class="list-item"><h3>${esc(d.data().displayName||'Usuario')}</h3><p>${esc(d.data().email||'')} · ${esc(d.data().role||'member')}</p></div>`).join('')}
async function loadMyPublications(){const s=await getDocs(query(collection(db,'publications'),where('createdBy','==',currentUser.uid)));const docs=s.docs.filter(d=>d.data().churchId===churchId()).sort((a,b)=>{const av=a.data().createdAt?.toMillis?.()||0,bv=b.data().createdAt?.toMillis?.()||0;return bv-av});$('adminList').innerHTML=!docs.length?'<div class="empty">Todavía no has creado publicaciones.</div>':docs.map(d=>{const x=d.data();return `<div class="list-item"><div class="row between"><h3>${esc(x.title)}</h3><span class="pill">${esc(x.status)}</span></div><p>${esc(x.type)} · ${ts(x.scheduledAt||x.publishedAt||x.createdAt)}</p><div class="row"><a class="btn secondary" href="publicar.html?id=${d.id}">Editar</a><button class="btn danger" data-del="${d.id}">Eliminar</button></div></div>`}).join('');$('adminList').querySelectorAll('[data-del]').forEach(b=>b.onclick=async()=>{if(confirm('¿Eliminar esta publicación?')){await deleteDoc(doc(db,'publications',b.dataset.del));loadMyPublications()}})}
async function publishPage(){if(!canPublish()||!churchId()){ $('publicationForm').innerHTML='<div class="empty">Necesitas pertenecer a una iglesia y tener permiso de publicación.</div>';return}const id=new URLSearchParams(location.search).get('id');if(id){const s=await getDoc(doc(db,'publications',id));if(s.exists()){const x=s.data();$('editorTitle').textContent='Editar publicación';$('pubType').value=x.type;$('pubTitle').value=x.title||'';$('pubVerse').value=x.verse||'';$('pubVerseText').value=x.verseText||'';$('pubBody').value=x.body||'';$('pubQuestion').value=x.question||'';$('pubActivity').value=x.activity||'';$('pubStatus').value=x.status||'draft';if(x.scheduledAt){$('scheduleField').classList.remove('hidden');$('pubSchedule').value=new Date(x.scheduledAt.toDate?x.scheduledAt.toDate():x.scheduledAt).toISOString().slice(0,16)}}}function sync(){const type=$('pubType').value;$('verseRefField').classList.toggle('hidden',type!=='reflection');$('verseTextField').classList.toggle('hidden',type!=='class');$('questionField').classList.toggle('hidden',type!=='reflection');$('activityField').classList.toggle('hidden',type!=='class');$('scheduleField').classList.toggle('hidden',$('pubStatus').value!=='scheduled')}$('pubType').onchange=sync;$('pubStatus').onchange=sync;sync();$('publicationForm').onsubmit=async e=>{e.preventDefault();const status=$('pubStatus').value;const scheduledAt=status==='scheduled'?new Date($('pubSchedule').value):null;if(status==='scheduled'&&(!scheduledAt||scheduledAt<=new Date()))return toast('Elige una fecha futura.');const data={churchId:churchId(),type:$('pubType').value,title:$('pubTitle').value.trim(),verse:$('pubVerse').value.trim(),verseText:$('pubVerseText').value.trim(),body:$('pubBody').value.trim(),question:$('pubQuestion').value.trim(),activity:$('pubActivity').value.trim(),status,scheduledAt,publishedAt:status==='published'?serverTimestamp():null,authorName:userData.displayName,createdBy:currentUser.uid,updatedAt:serverTimestamp()};if(id){await updateDoc(doc(db,'publications',id),data)}else{data.createdAt=serverTimestamp();await addDoc(collection(db,'publications'),data)}toast(status==='published'?'Publicación guardada y publicada.':status==='scheduled'?'Publicación programada.':'Borrador guardado.');setTimeout(()=>location.href='admin.html',700)}}
async function schoolPage(){if(!churchId())return $('classList').innerHTML='<div class="empty">Únete a una iglesia para ver sus clases.</div>';const q0=query(collection(db,'publications'),where('churchId','==',churchId()),where('type','==','class'),where('status','==','published'),orderBy('publishedAt','desc'));onSnapshot(q0,s=>{$('classList').innerHTML=s.empty?'<div class="empty">No hay clases publicadas todavía.</div>':s.docs.map(d=>`<a class="list-item" href="publicacion.html?id=${d.id}"><span class="pill">Escuela Dominical</span><h3>${esc(d.data().title)}</h3><p>${esc(d.data().verse||'')}</p><p class="small">${ts(d.data().publishedAt)}</p></a>`).join('')});if(canPublish()){const b=document.createElement('a');b.href='publicar.html';b.className='btn';b.style.marginTop='14px';b.textContent='Crear clase';$('classList').before(b)}}

const LUMINA_REACTIONS=[
 {id:'amen',emoji:'🙏',label:'Amén',color:'#16a34a'},
 {id:'love',emoji:'❤️',label:'Me importa',color:'#e11d48'},
 {id:'joy',emoji:'🥰',label:'Me alegra',color:'#db2777'},
 {id:'fun',emoji:'😂',label:'Me divierte',color:'#d97706'},
 {id:'moved',emoji:'😢',label:'Me conmueve',color:'#2563eb'},
 {id:'strength',emoji:'💪',label:'Fuerza',color:'#7c3aed'}
];
function reactionPickerHTML(actionsHTML=''){return `<div class="lumina-reaction-picker" role="group" aria-label="Elige una reacción">${LUMINA_REACTIONS.map(r=>`<button type="button" class="lumina-reaction-option" data-pick-reaction="${r.id}" title="${r.label}"><span>${r.emoji}</span></button>`).join('')}${actionsHTML}</div>`}
function attachReactionBar(host,path,legacy={}){
 const ref=collection(db,...path,'reacciones');let stop=onSnapshot(ref,snap=>{
  const counts=Object.fromEntries(LUMINA_REACTIONS.map(r=>[r.id,0]));let mine='';
  snap.forEach(d=>{const x=d.data();if(counts[x.reaction]!==undefined)counts[x.reaction]++;if(d.id===currentUser.uid)mine=x.reaction});
  if(legacy.amen)counts.amen+=Number(legacy.amen)||0;if(legacy.orando)counts.amen+=Number(legacy.orando)||0;
  const active=LUMINA_REACTIONS.filter(r=>counts[r.id]>0);
  const total=active.reduce((sum,r)=>sum+counts[r.id],0);
  if(legacy.amenOnly){host.innerHTML=`<button type="button" class="prayer-amen-button ${mine==='amen'?'is-active':''}" data-prayer-amen aria-pressed="${mine==='amen'}"><span class="prayer-amen-emoji">🙏</span><span>Amén</span>${total?`<b class="prayer-amen-count">${total}</b>`:''}</button>`;host.querySelector('[data-prayer-amen]')?.addEventListener('click',()=>saveReaction(path,'amen'));return;}
  host.innerHTML= (total?`<div class="lumina-reaction-summary" aria-label="${total} reacciones"><span class="reaction-stack">${active.map((r,i)=>`<button type="button" class="reaction-stack-item ${mine===r.id?'mine':''}" data-toggle-reaction="${r.id}" title="${r.label}: ${counts[r.id]}" aria-label="${r.label}: ${counts[r.id]}" style="--reaction-index:${i}">${r.emoji}</button>`).join('')}</span><b class="reaction-total">${total}</b></div>`:'');
  const target=host.closest('.comment-body,.chat-bubble,.prayer-card,.social-post')||host;
  // El selector es un overlay hermano del host, independiente del resumen de reacciones colocadas.
  target.querySelectorAll(':scope > .lumina-reaction-picker').forEach(old=>old.remove());
  const picker=document.createElement('div');
  picker.className='lumina-reaction-picker';
  picker.setAttribute('role','group');
  picker.setAttribute('aria-label','Elige una reacción');
  picker.innerHTML=LUMINA_REACTIONS.map(r=>`<button type="button" class="lumina-reaction-option" data-pick-reaction="${r.id}" title="${r.label}"><span>${r.emoji}</span></button>`).join('')+(legacy.actionsHTML||'');
  target.appendChild(picker);
  let hold=null,opened=false,startX=0,startY=0,moved=false;
  const clearHold=()=>{if(hold!==null){clearTimeout(hold);hold=null}};
  const close=()=>{clearHold();picker.classList.remove('visible');opened=false};
  const open=()=>{if(moved||opened||!picker.isConnected)return;opened=true;picker.classList.add('visible');if(typeof legacy.onLongPress==='function')legacy.onLongPress()};
  const begin=e=>{if(e.pointerType==='mouse'||e.target.closest('button,input,textarea,a'))return;startX=e.clientX;startY=e.clientY;moved=false;clearHold();hold=setTimeout(open,480)};
  const move=e=>{if(hold===null)return;if(Math.abs(e.clientX-startX)>12||Math.abs(e.clientY-startY)>12){moved=true;clearHold()}};
  const end=()=>clearHold();
  target.addEventListener('pointerdown',begin,{passive:true});
  target.addEventListener('pointermove',move,{passive:true});
  target.addEventListener('pointerup',end);target.addEventListener('pointercancel',end);
  let desktopTrigger=target.querySelector(':scope > .lumina-desktop-reaction-trigger');
  if(!desktopTrigger){desktopTrigger=document.createElement('button');desktopTrigger.type='button';desktopTrigger.className='lumina-desktop-reaction-trigger';desktopTrigger.setAttribute('aria-label','Mostrar reacciones');desktopTrigger.title='Reaccionar';desktopTrigger.textContent='☺';target.appendChild(desktopTrigger)}
  desktopTrigger.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();opened?close():open()});
  picker.addEventListener('click',async e=>{if(e.target.closest('[data-edit-comment],[data-delete-comment]'))return;const pick=e.target.closest('[data-pick-reaction]');if(pick){const id=pick.dataset.pickReaction;await saveReaction(path,id);close()}});
  host.addEventListener('click',async e=>{const pick=e.target.closest('[data-toggle-reaction]');if(pick){await saveReaction(path,pick.dataset.toggleReaction);close()}});
  const outside=e=>{if(!target.contains(e.target))close()};
  document.addEventListener('pointerdown',outside);
 });return stop;
}
async function saveReaction(path,reaction){const ref=doc(db,...path,'reacciones',currentUser.uid);try{const s=await getDoc(ref);let publicationId=path[0]==='publications'?path[1]:'';if(path[0]==='comments'){try{const parent=await getDoc(doc(db,'comments',path[1]));publicationId=parent.exists()?parent.data().publicationId||'':''}catch(_){}}if(s.exists()&&s.data().reaction===reaction){await deleteDoc(ref);await logSocialActivity('reaction_removed',{title:'Quitaste una reacción',description:'Eliminaste una reacción de una publicación o comentario.',targetType:path[0]||'social',targetId:path[path.length-1]||'',publicationId,reaction})}else{await setDoc(ref,{uid:currentUser.uid,reaction,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});await logSocialActivity('reaction',{title:'Reaccionaste',description:'Registraste una reacción en LUMINA.',targetType:path[0]||'social',targetId:path[path.length-1]||'',publicationId,reaction})}}catch(err){console.error(err);toast('No se pudo guardar tu reacción: '+err.message)}}

async function publicationPage(){
 const id=new URLSearchParams(location.search).get('id');if(!id)return;
 mountLuminaChat({mountId:'publicationChatMount',title:'Conversación',messagesId:'publicationComments',replyPreviewId:'commentReplyPreview',formId:'commentForm',inputId:'commentText',placeholder:'Escribe tu comentario...',showLatest:true});
 const ref=doc(db,'publications',id),info=$('publicationInfo'),comments=$('publicationComments');
 let publicationType='reflection',firstRender=true,scrollToLatest=true,knownIds=new Set();
 const nearBottom=()=>document.documentElement.scrollHeight-window.scrollY-window.innerHeight<180;
 const goLatest=()=>{window.scrollTo({top:document.documentElement.scrollHeight,behavior:'smooth'});scrollToLatest=true;const b=$('latestCommentsBtn');if(b){b.textContent='↓ Mensaje más reciente';b.classList.add('hidden')}};
 window.addEventListener('scroll',()=>{scrollToLatest=nearBottom();$('latestCommentsBtn')?.classList.toggle('hidden',scrollToLatest)},{passive:true});
 $('latestCommentsBtn')?.addEventListener('click',goLatest);
 onSnapshot(ref,s=>{
  if(!s.exists())return;
  const x=s.data();publicationType=x.type||'reflection';
  $('detailType').textContent=publicationType==='class'?'Escuela Dominical':'Reflexión diaria';
  $('detailTitle').textContent=x.title||'';
  $('detailVerse').textContent=x.verse||'';
  $('detailVerseText').textContent=x.verseText||'';
  $('detailBody').textContent=x.body||'';
  $('detailQuestion').textContent=x.question||'';
  $('detailQuestion').classList.toggle('hidden',!x.question);
  $('detailActivity').textContent=x.activity||'';
  $('detailActivity').classList.toggle('hidden',!x.activity);
  $('detailMeta').textContent=`${x.authorName||''} · ${ts(x.publishedAt)}`;
  const summary=$('publicationInfoSummary');
  if(summary)summary.textContent=publicationType==='class'?'Ver tema, explicación, preguntas y actividades':'Ver contenido de la reflexión';
 });
 const q0=query(collection(db,'comments'),where('churchId','==',churchId()),where('publicationId','==',id),orderBy('createdAt','asc'));
 onSnapshot(q0,snap=>{
  const docs=snap.docs,wasNear=nearBottom(),newIds=docs.map(d=>d.id);
  const dayLabel=value=>{const date=value?.toDate?value.toDate():value?.seconds?new Date(value.seconds*1000):value instanceof Date?value:null;if(!date)return '';const today=new Date();const yesterday=new Date();yesterday.setDate(today.getDate()-1);const key=d=>`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;if(key(date)===key(today))return 'Hoy';if(key(date)===key(yesterday))return 'Ayer';return date.toLocaleDateString('es-MX',{day:'numeric',month:'long',year:date.getFullYear()!==today.getFullYear()?'numeric':undefined})};
  let previousDay='';
  comments.innerHTML=docs.length?docs.map(d=>{
   const x=d.data(),mine=x.uid===currentUser.uid,long=String(x.text||'').length>260;
   const day=dayLabel(x.createdAt),divider=day&&day!==previousDay?`<div class="comment-date-divider"><span>${esc(day)}</span></div>`:'';previousDay=day||previousDay;
   const replyHTML=x.replyTo?`<div class="message-reply-preview" data-jump="${esc(x.replyTo)}" role="button" tabindex="0" aria-label="Ir al comentario citado"><b>${esc(x.replyToName||'Respuesta a')}</b><span>${esc(x.replyToText||'Comentario citado')}</span></div>`:'';
   return `${divider}${renderLuminaChatMessage({id:d.id,authorName:x.authorName||'Miembro',time:ts(x.createdAt),text:x.text||'',mine,reactionsId:`comment-reactions-${d.id}`,replyHTML,attributes:`data-comment="${d.id}"`,extraHTML:`${long?'<button type="button" class="comment-expand" data-comment-expand>Ver más</button>':''}${x.editedAt?'<small class="comment-edited">Mensaje editado</small>':''}`})}`;
  }).join(''):'<p class="muted">Sé el primero en comentar.</p>';
  docs.forEach(d=>{const host=$('comment-reactions-'+d.id);if(host){const mine=d.data().uid===currentUser.uid;const actionsHTML=mine?`<span class="comment-inline-actions"><button type="button" class="comment-icon-action edit" data-edit-comment="${d.id}" aria-label="Editar mensaje" title="Editar mensaje"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg></button><button type="button" class="comment-icon-action delete" data-delete-comment="${d.id}" aria-label="Eliminar mensaje" title="Eliminar mensaje"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6"/></svg></button></span>`:'';attachReactionBar(host,['comments',d.id],{...d.data(),actionsHTML})}});
  comments.onclick=async e=>{
   const edit=e.target.closest('[data-edit-comment]');
   const del=e.target.closest('[data-delete-comment]');
   if(edit){const d=docs.find(z=>z.id===edit.dataset.editComment);if(!d||d.data().uid!==currentUser.uid)return;const value=await luminaPrompt('Modifica el contenido de tu mensaje.',{value:d.data().text||'',placeholder:'Escribe tu mensaje…'});if(value===null)return;const text=value.trim();if(!text)return toast('El mensaje no puede quedar vacío.');try{await updateDoc(doc(db,'comments',d.id),{text,editedAt:serverTimestamp()});toast('Mensaje editado.')}catch(err){toast('No se pudo editar: '+err.message)}return}
   if(del){const d=docs.find(z=>z.id===del.dataset.deleteComment);if(!d||d.data().uid!==currentUser.uid)return;if(!await luminaConfirm('¿Eliminar este mensaje? Esta acción no se puede deshacer.',{title:'Eliminar mensaje',danger:true,confirmText:'Eliminar'}))return;try{await deleteDoc(doc(db,'comments',d.id));toast('Mensaje eliminado.')}catch(err){toast('No se pudo eliminar: '+err.message)}}
  };
  comments.querySelectorAll('.comment-row').forEach(el=>{
   let sx=0,sy=0,dx=0,dragging=false;const bubble=el.querySelector('.comment-body');
   const reset=()=>{el.classList.remove('comment-dragging','comment-reply-ready');if(bubble)bubble.style.transform='';dx=0;dragging=false};
   el.onpointerdown=e=>{if(e.target.closest('button,input,textarea,a'))return;sx=e.clientX;sy=e.clientY;dx=0;dragging=true};
   el.onpointermove=e=>{if(!dragging)return;const mx=e.clientX-sx,my=e.clientY-sy;if(Math.abs(my)>Math.abs(mx)+8){dragging=false;return}if(Math.abs(mx)<5)return;const mine=el.classList.contains('mine'),allowed=mine?mx<0:mx>0;if(!allowed)return;dx=Math.max(-92,Math.min(92,mx));el.classList.add('comment-dragging');if(bubble)bubble.style.transform=`translateX(${dx}px)`;el.classList.toggle('comment-reply-ready',Math.abs(dx)>48)};
   el.onpointerup=()=>{if(!dragging)return;const mine=el.classList.contains('mine'),trigger=Math.abs(dx)>=70&&(mine?dx<0:dx>0);if(trigger){const d=docs.find(z=>z.id===el.dataset.comment);if(d){const input=$('commentText');input.dataset.replyTo=d.id;input.dataset.replyName=d.data().authorName||'Miembro';input.dataset.replyText=(d.data().text||'').slice(0,160);input.placeholder='Respondiendo a '+input.dataset.replyName+'…';$('commentReplyPreview').innerHTML=`<b>${esc(input.dataset.replyName)}</b><span>${esc(input.dataset.replyText)}</span><button type="button" id="cancelCommentReply">×</button>`;$('commentReplyPreview').classList.remove('hidden');$('cancelCommentReply').onclick=()=>{clearCommentReply()};input.focus()}}reset()};
   el.onpointercancel=reset;
  });
  comments.querySelectorAll('[data-comment-expand]').forEach(btn=>btn.onclick=()=>{const text=btn.closest('.comment-body')?.querySelector('[data-comment-text]');if(!text)return;const expanded=text.classList.toggle('comment-text-expanded');text.classList.toggle('comment-text-collapsed',!expanded);btn.textContent=expanded?'Ver menos':'Ver más'});
  comments.querySelectorAll('[data-jump]').forEach(btn=>btn.onclick=()=>{const target=comments.querySelector(`[data-comment="${btn.dataset.jump}"]`);if(!target)return;target.scrollIntoView({behavior:'smooth',block:'center'});target.classList.remove('comment-reference-highlight');void target.offsetWidth;target.classList.add('comment-reference-highlight');setTimeout(()=>target.classList.remove('comment-reference-highlight'),1450)});
  const addedCount=newIds.filter(messageId=>!knownIds.has(messageId)).length;knownIds=new Set(newIds);
  const latestButton=$('latestCommentsBtn');
  if(firstRender){goLatest()}
  else if(addedCount>0&&!wasNear){if(latestButton){latestButton.textContent=`↓ ${addedCount} mensaje${addedCount===1?'':'s'} nuevo${addedCount===1?'':'s'}`;latestButton.classList.remove('hidden')}}
  else if(addedCount>0&&wasNear){goLatest()}
  firstRender=false;
 },err=>{console.error('Error al cargar comentarios:',err);comments.innerHTML='<p class="muted">No se pudieron cargar los comentarios. Revisa la conexión e inténtalo de nuevo.</p>'});
 window.addEventListener('message',async event=>{if(event.origin!==location.origin||event.source!==document.querySelector('#luminaBibleDialog iframe')?.contentWindow)return;const data=event.data;if(data?.type!=='LUMINA_SHARE_VERSE'||!data.reference||!data.text)return;const message=`📖 ${data.reference}\n${data.text}`;const input=$('commentText');input.value=message;input.focus();try{const sharedComment=await addDoc(collection(db,'comments'),{publicationId:id,churchId:churchId(),uid:currentUser.uid,authorName:userData.displayName,text:message,createdAt:serverTimestamp()});await logSocialActivity('comment',{title:'Compartiste un versículo en una publicación',description:message.slice(0,140),targetType:'comments',targetId:sharedComment.id,publicationId:id});input.value='';clearCommentReply();goLatest();toast('Versículo compartido en la conversación.');$('luminaBibleDialog')?.close()}catch(err){console.error(err);toast('No se pudo compartir el versículo: '+err.message)}});
 const replyPreview=$('commentReplyPreview'),commentForm=$('commentForm'),commentInput=$('commentText');
 if(replyPreview&&commentForm&&commentInput&&replyPreview.parentElement!==commentForm){
  commentForm.insertBefore(replyPreview,commentInput);
 }
 function clearCommentReply(){const input=$('commentText');delete input.dataset.replyTo;delete input.dataset.replyName;delete input.dataset.replyText;input.placeholder='Escribe tu comentario…';$('commentReplyPreview')?.classList.add('hidden')}
 $('commentForm').onsubmit=async e=>{
  e.preventDefault();const input=$('commentText'),text=input.value.trim();if(!text)return;
  try{const payload={publicationId:id,churchId:churchId(),uid:currentUser.uid,authorName:userData.displayName,text,createdAt:serverTimestamp()};
   if(input.dataset.replyTo){payload.replyTo=input.dataset.replyTo;payload.replyToName=input.dataset.replyName||'Miembro';payload.replyToText=input.dataset.replyText||'Comentario citado'}
   const createdComment=await addDoc(collection(db,'comments'),payload);await logSocialActivity('comment',{title:'Comentaste una publicación',description:(text.length>140?text.slice(0,137)+'…':text),targetType:'comments',targetId:createdComment.id,publicationId:id});input.value='';clearCommentReply();goLatest();
  }catch(err){console.error(err);toast('No se pudo publicar el comentario: '+err.message)}
 };
}
async function helpPage(){if(!churchId())return $('counselorList').innerHTML='<div class="empty">Únete a una iglesia para contactar a sus consejeros.</div>';const s=await getDocs(query(collection(db,'users'),where('churchId','==',churchId())));const people=s.docs.filter(d=>['counselor','churchAdmin'].includes(d.data().role)||d.data().approvedRoles?.includes('counselor'));$('counselorList').innerHTML=people.length?people.map(d=>`<div class="list-item"><div class="row between"><div><h3>${esc(d.data().displayName||'Consejero')}</h3><p>Consejero autorizado</p></div><button class="btn" data-contact="${d.id}">Contactar</button></div></div>`).join(''):'<div class="empty">Aún no hay consejeros registrados para esta iglesia.</div>'; $('counselorList').querySelectorAll('[data-contact]').forEach(b=>b.onclick=()=>openConversation(b.dataset.contact,'help'));$('generalHelpBtn').onclick=async()=>{const admin=people.find(d=>d.data().role==='churchAdmin');if(admin)openConversation(admin.id,'help');else toast('La iglesia aún no tiene un responsable de ayuda habilitado.')}}
function pairKey(a,b){return [a,b].sort().join('__')}
async function areFriends(uid){const s=await getDoc(doc(db,'friendships',pairKey(currentUser.uid,uid)));return s.exists()}
async function sendFriendRequest(uid){
 if(!uid||uid===currentUser.uid)return;
 const key=pairKey(currentUser.uid,uid),requestRef=doc(db,'friendRequests',key);
 try{
  if((await getDoc(doc(db,'friendships',key))).exists())return toast('Ya son contactos.');
  const old=await getDoc(requestRef);
  if(old.exists()&&old.data().status==='pending'){
   return toast(old.data().fromUid===currentUser.uid?'Ya enviaste una solicitud. Está pendiente.':'Esta persona ya te envió una solicitud. Revísala en Solicitudes recibidas.');
  }
  const requestData={fromUid:currentUser.uid,toUid:uid,fromName:userData.displayName||currentUser.displayName||'Usuario',status:'pending',createdAt:serverTimestamp()};
  if(old.exists())await updateDoc(requestRef,requestData);else await setDoc(requestRef,requestData);
  toast('Solicitud enviada.');
  try{await addDoc(collection(db,'notifications'),{uid,requestId:key,title:'Solicitud de amistad',body:(userData.displayName||currentUser.displayName||'Una persona')+' quiere agregarte a sus contactos.',type:'friend_request',requesterUid:currentUser.uid,createdAt:serverTimestamp(),read:false});}
  catch(noticeError){console.warn('Solicitud guardada, pero falló la notificación:',noticeError);toast('Solicitud enviada. La notificación no pudo generarse.');}
 }catch(e){console.error('Error al enviar solicitud:',e);toast('No se pudo guardar la solicitud: '+(e.code||e.message));}
}
async function openConversation(otherUid,type='private'){
 if(!otherUid||otherUid===currentUser.uid)return;
 if(type==='private'&&!(await areFriends(otherUid)))return toast('Primero deben aceptar la solicitud de amistad.');
 try{
  // Reutiliza cualquier conversación previa entre ambos, incluso si fue creada como ayuda.
  const existing=await getDocs(query(collection(db,'conversations'),where('members','array-contains',currentUser.uid)));
  const matches=existing.docs.filter(d=>d.data().type!=='group'&&Array.isArray(d.data().members)&&d.data().members.includes(otherUid))
   .sort((a,b)=>(b.data().updatedAt?.toMillis?.()||0)-(a.data().updatedAt?.toMillis?.()||0));
  if(matches.length){location.href='chat.html?id='+encodeURIComponent(matches[0].id);return;}
  // ID determinista: dos usuarios que abran el chat al mismo tiempo comparten el mismo documento.
  const conversationId=pairKey(currentUser.uid,otherUid);
  const conversationRef=doc(db,'conversations',conversationId);
  await runTransaction(db,async tx=>{
   const current=await tx.get(conversationRef);
   if(current.exists()){
    const members=current.data().members||[];
    if(!members.includes(currentUser.uid)||!members.includes(otherUid))throw new Error('El identificador de conversación ya está ocupado.');
    return;
   }
   const members=[currentUser.uid,otherUid];
   tx.set(conversationRef,{churchId:churchId()||null,type:type==='help'?'help':'private',members,unreadCount:{[currentUser.uid]:0,[otherUid]:0},createdAt:serverTimestamp(),updatedAt:serverTimestamp(),lastMessage:''});
  });
  location.href='chat.html?id='+encodeURIComponent(conversationId);
 }catch(err){console.error('No se pudo abrir la conversación única:',err);toast('No se pudo abrir el chat: '+(err.code||err.message))}
}
async function chatsPage(){
 const list=$('privateConversationList'),privateList=list,groupList=$('groupConversationList');if(!list||!groupList)return;list.innerHTML='<div class="empty">Cargando chats privados…</div>';
 const privateTab=$('showPrivateChats'),groupTab=$('showGroupChats'),privatePanel=$('privateChatsPanel'),groupPanel=$('groupChatsPanel');
 const contactsView=$('contactsSearchView'),contactsTrigger=$('openContactsView'),contactsClose=$('closeContactsView');
 const setChatMode=mode=>{const isGroup=mode==='groups';privatePanel?.classList.toggle('hidden',isGroup);groupPanel?.classList.toggle('hidden',!isGroup);privateTab?.classList.toggle('active',!isGroup);groupTab?.classList.toggle('active',isGroup);privateTab?.setAttribute('aria-selected',String(!isGroup));groupTab?.setAttribute('aria-selected',String(isGroup));};
 privateTab?.addEventListener('click',()=>setChatMode('private'));
 groupTab?.addEventListener('click',()=>setChatMode('groups'));
 contactsTrigger?.addEventListener('click',()=>{contactsView?.classList.remove('hidden');privatePanel?.classList.add('hidden');groupPanel?.classList.add('hidden');});
 contactsClose?.addEventListener('click',()=>{contactsView?.classList.add('hidden');setChatMode('private');});
 const conversationSearch=$('conversationSearch'),searchResults=$('conversationSearchResults');
 conversationSearch?.addEventListener('input',()=>{const term=conversationSearch.value.trim().toLocaleLowerCase('es-MX');if(!searchResults)return;if(!term){searchResults.classList.add('hidden');searchResults.innerHTML='';return;}const cards=[...document.querySelectorAll('#privateConversationList .conversation-item,#groupConversationList .conversation-item')].filter(a=>a.textContent.toLocaleLowerCase('es-MX').includes(term));searchResults.classList.remove('hidden');searchResults.innerHTML=cards.length?cards.map(a=>a.outerHTML).join(''):'<div class="empty">No encontramos conversaciones con ese texto.</div>';});

 const profileCache=new Map(),activityStops=new Map();
 async function safeProfile(uid){
  if(!uid)return null;
  if(profileCache.has(uid))return profileCache.get(uid);
  try{const snap=await getDoc(doc(db,'publicProfiles',uid));const value=snap.exists()?snap.data():null;profileCache.set(uid,value);return value}
  catch(err){console.warn('No se pudo consultar el perfil público '+uid,err);profileCache.set(uid,null);return null}
 }
 function activityLabel(profile){
  const date=profile?.lastActiveAt?.toDate?.();
  if(!date)return 'Actividad no disponible';
  const age=Date.now()-date.getTime();
  if(age<120000)return 'Activo ahora';
  if(age<86400000)return 'Últ. vez '+date.toLocaleTimeString('es-MX',{hour:'numeric',minute:'2-digit'});
  return 'Últ. vez '+date.toLocaleDateString('es-MX',{day:'numeric',month:'short'});
 }
 function updateActivityNode(uid,profile){
  const node=$('activity-'+uid);if(!node)return;
  const active=!!profile?.lastActiveAt?.toDate&&Date.now()-profile.lastActiveAt.toDate().getTime()<120000;
  node.textContent=activityLabel(profile);node.classList.toggle('is-active',active);
 }
 function watchMemberActivity(uid){
  if(!uid||activityStops.has(uid))return;
  const stop=onSnapshot(doc(db,'publicProfiles',uid),snap=>{
   const profile=snap.exists()?snap.data():null;profileCache.set(uid,profile);updateActivityNode(uid,profile);
  },err=>console.warn('No se pudo actualizar la actividad de un contacto:',err));
  activityStops.set(uid,stop);stopListeners.push(stop);
 }
 const activityRefresh=setInterval(()=>{for(const [uid,profile] of profileCache)updateActivityNode(uid,profile)},15000);
 stopListeners.push(()=>{clearInterval(activityRefresh);for(const stop of activityStops.values())stop();activityStops.clear()});
 const q0=query(collection(db,'conversations'),where('members','array-contains',currentUser.uid));
 const stopConversations=onSnapshot(q0,async snap=>{
  const rows=snap.docs.slice().sort((a,b)=>(b.data().updatedAt?.toMillis?.()||0)-(a.data().updatedAt?.toMillis?.()||0));
  const groups=[],oneChatPerMember=new Map();
  // Una sola tarjeta por persona: los hilos privados/ayuda antiguos se agrupan por el otro UID.
  for(const d of rows){
   const x=d.data(),members=Array.isArray(x.members)?x.members:[],other=members.find(m=>m!==currentUser.uid);
   if(x.type==='group'){groups.push(d);continue}
   if(!other)continue;
   const current=oneChatPerMember.get(other);
   if(!current||(x.updatedAt?.toMillis?.()||0)>(current.data().updatedAt?.toMillis?.()||0))oneChatPerMember.set(other,d);
  }
  const privateRows=[...oneChatPerMember.values()].sort((a,b)=>(b.data().updatedAt?.toMillis?.()||0)-(a.data().updatedAt?.toMillis?.()||0));
  const priv=[];
  for(const d of privateRows){
   const x=d.data(),other=(x.members||[]).find(m=>m!==currentUser.uid),profile=await safeProfile(other);
   const name=profile?.displayName||'Conversación',photo=profile?.photoURL||'',unread=Number(x.unreadCount?.[currentUser.uid]||0);
   const avatar=photo?`<img src="${esc(photo)}" alt="">`:esc((name||'U').slice(0,1).toUpperCase());
   const isHelp=x.type==='help';
   const card=`<a class="list-item conversation-item ${isHelp?'conversation-item-help':''}" href="chat.html?id=${encodeURIComponent(d.id)}">
    <span class="avatar-placeholder">${avatar}</span><div class="conversation-copy"><div class="conversation-title-row"><h3>${esc(name)}</h3>${unread?`<span class="unread-badge">${unread>99?'99+':unread}</span>`:''}</div><p>${esc(x.lastMessage||'Abrir conversación')}</p><small class="member-activity ${profile?.lastActiveAt?.toDate&&Date.now()-profile.lastActiveAt.toDate().getTime()<120000?'is-active':''}" id="activity-${esc(other)}">${esc(activityLabel(profile))}</small></div>
   </a>`;
   priv.push(card);watchMemberActivity(other);
  }
  const groupCards=[];
  for(const d of groups){
   const x=d.data(),name=x.title||'Grupo',unread=Number(x.unreadCount?.[currentUser.uid]||0);
   groupCards.push(`<a class="list-item conversation-item" href="chat.html?id=${encodeURIComponent(d.id)}"><span class="avatar-placeholder">${esc(name.slice(0,1).toUpperCase())}</span><div class="conversation-copy"><div class="conversation-title-row"><h3>${esc(name)}</h3>${unread?`<span class="unread-badge">${unread>99?'99+':unread}</span>`:''}</div><p>${esc(x.lastMessage||'Abrir conversación')}</p><small class="member-activity">${(x.members||[]).length} integrantes</small></div></a>`);
  }
  privateList.innerHTML=priv.join('')||'<div class="empty">Aún no tienes chats privados.</div>';
  groupList.innerHTML=groupCards.join('')||'<div class="empty">Aún no perteneces a grupos.</div>';
 },err=>{
  console.error('Error cargando conversaciones:',err);
  const msg=err.code==='permission-denied'?'Firebase bloqueó la lectura de conversations. Revisa las reglas de Firestore para miembros.':(err.message||'Error desconocido');
  privateList.innerHTML=`<div class="empty">No se pudieron cargar los chats: ${esc(msg)}</div>`;
  groupList.innerHTML=`<div class="empty">No se pudieron cargar los grupos: ${esc(msg)}</div>`;
 });
 stopListeners.push(stopConversations);

 const reqBox=$('friendRequestList');if(reqBox){onSnapshot(query(collection(db,'friendRequests'),where('toUid','==',currentUser.uid),where('status','==','pending')),snap=>{reqBox.innerHTML=snap.empty?'<p class="muted small">No tienes solicitudes pendientes.</p>':snap.docs.map(d=>`<div class="list-item row between"><strong>${esc(d.data().fromName||'Usuario')}</strong><div><button class="btn secondary" data-accept-friend="${d.id}">Aceptar</button><button class="btn ghost" data-reject-friend="${d.id}">Rechazar</button></div></div>`).join('');reqBox.querySelectorAll('[data-accept-friend]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{const r=doc(db,'friendRequests',b.dataset.acceptFriend),snap=await getDoc(r);if(!snap.exists())throw new Error('La solicitud ya no existe.');const x=snap.data();if(x.toUid!==currentUser.uid||x.status!=='pending')throw new Error('La solicitud ya fue respondida o no te pertenece.');await updateDoc(r,{status:'accepted',respondedAt:serverTimestamp()});await setDoc(doc(db,'friendships',pairKey(x.fromUid,x.toUid)),{members:[x.fromUid,x.toUid],createdAt:serverTimestamp()});try{await addDoc(collection(db,'notifications'),{uid:x.fromUid,title:'Solicitud aceptada',body:(userData.displayName||'Un usuario')+' aceptó tu solicitud.',type:'friend_accepted',createdAt:serverTimestamp(),read:false})}catch(noticeError){console.warn('Amistad creada, pero falló la notificación:',noticeError)}toast('Solicitud aceptada. Ya pueden conversar.')}catch(err){console.error('No se pudo aceptar la solicitud:',err);toast('No se pudo aceptar: '+(err.code||err.message))}finally{b.disabled=false}});reqBox.querySelectorAll('[data-reject-friend]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{await updateDoc(doc(db,'friendRequests',b.dataset.rejectFriend),{status:'rejected',respondedAt:serverTimestamp()});toast('Solicitud rechazada.')}catch(err){console.error('No se pudo rechazar la solicitud:',err);toast('No se pudo rechazar: '+(err.code||err.message))}finally{b.disabled=false}})})}
 const discover=$('discoverToggle');if(discover){const pr=doc(db,'publicProfiles',currentUser.uid);let ps=await getDoc(pr);if(!ps.exists()){const handle=(userData.displayName||'usuario').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'').slice(0,18)+'-'+currentUser.uid.slice(0,8);await setDoc(pr,{uid:currentUser.uid,displayName:userData.displayName||'Usuario',displayNameLower:(userData.displayName||'usuario').toLowerCase(),handle,churchId:churchId()||null,discoverable:false,createdAt:serverTimestamp()});ps=await getDoc(pr)}discover.checked=!!ps.data()?.discoverable;discover.onchange=()=>updateDoc(pr,{discoverable:discover.checked}).then(()=>toast(discover.checked?'Ahora apareces en Descubrir personas.':'Ya no apareces en Descubrir personas.')).catch(e=>{discover.checked=!discover.checked;toast('No se pudo actualizar: '+e.message)})}
 const randomBtn=$('discoverPeopleBtn');if(randomBtn)randomBtn.onclick=async()=>{const box=$('discoverPeopleResults');box.innerHTML='<p class="muted small">Buscando personas…</p>';try{const s=await getDocs(query(collection(db,'publicProfiles'),where('discoverable','==',true)));const pool=s.docs.filter(d=>d.id!==currentUser.uid).sort(()=>Math.random()-.5).slice(0,8);box.innerHTML=pool.length?await Promise.all(pool.map(async d=>{const x=d.data(),friend=await areFriends(d.id);return `<article class=\"friend-suggestion discover-person-card\"><div class=\"discover-person-main\"><a class=\"discover-person-avatar avatar-placeholder\" href=\"perfil-publico.html?uid=${encodeURIComponent(d.id)}\" aria-label=\"Ver perfil de ${esc(x.displayName||'Usuario')}\">${x.photoURL?`<img src=\"${esc(x.photoURL)}\" alt=\"Foto de ${esc(x.displayName||'Usuario')}\">`:esc((x.displayName||'U').slice(0,1).toUpperCase())}</a><div class=\"discover-person-info\"><strong>${esc(x.displayName||'Usuario')}</strong><small>@${esc(x.handle||'miembro')}</small><small class=\"discover-person-community\">${esc(x.churchName||'Miembro de LUMINA')}</small></div></div><div class=\"discover-person-actions\"><a class=\"btn ghost\" href=\"perfil-publico.html?uid=${encodeURIComponent(d.id)}\">Ver perfil</a>${friend?`<button class=\"btn secondary\" data-chat-user=\"${d.id}\">Mensaje</button>`:`<button class=\"btn secondary\" data-add-friend=\"${d.id}\">Enviar solicitud</button>`}</div></article>`})).then(a=>a.join('')):'<p class="muted small">No hay personas disponibles por ahora.</p>';box.querySelectorAll('[data-add-friend]').forEach(b=>b.onclick=()=>sendFriendRequest(b.dataset.addFriend));box.querySelectorAll('[data-chat-user]').forEach(b=>b.onclick=()=>openConversation(b.dataset.chatUser))}catch(e){box.textContent='No se pudo descubrir personas: '+e.message}};
 const search=$('userSearch'),results=$('userResults');let timer=null;if(search)search.oninput=()=>{clearTimeout(timer);timer=setTimeout(async()=>{const term=search.value.trim().toLowerCase();if(term.length<2){results.innerHTML='';return}try{let found=[];if(term.includes('@')){const key=encodeURIComponent(term);const e=await getDoc(doc(db,'emailDirectory',key));if(e.exists()&&e.data().uid!==currentUser.uid){const u=await getDoc(doc(db,'publicProfiles',e.data().uid));if(u.exists())found=[u]}}else{const s=await getDocs(query(collection(db,'publicProfiles'),where('discoverable','==',true)));found=s.docs.filter(d=>d.id!==currentUser.uid&&(d.data().displayNameLower||'').includes(term)).slice(0,15)}results.innerHTML=found.length?await Promise.all(found.map(async d=>{const x=d.data(),friend=await areFriends(d.id);return `<article class=\"friend-suggestion discover-person-card\"><div class=\"discover-person-main\"><a class=\"discover-person-avatar avatar-placeholder\" href=\"perfil-publico.html?uid=${encodeURIComponent(d.id)}\" aria-label=\"Ver perfil de ${esc(x.displayName||'Usuario')}\">${x.photoURL?`<img src=\"${esc(x.photoURL)}\" alt=\"Foto de ${esc(x.displayName||'Usuario')}\">`:esc((x.displayName||'U').slice(0,1).toUpperCase())}</a><div class=\"discover-person-info\"><strong>${esc(x.displayName||'Usuario')}</strong><small>@${esc(x.handle||'miembro')}</small><small class=\"discover-person-community\">${esc(x.churchName||'Miembro de LUMINA')}</small></div></div><div class=\"discover-person-actions\"><a class=\"btn ghost\" href=\"perfil-publico.html?uid=${encodeURIComponent(d.id)}\">Ver perfil</a>${friend?`<button class=\"btn secondary\" data-chat-user=\"${d.id}\">Mensaje</button>`:`<button class=\"btn secondary\" data-add-friend=\"${d.id}\">Enviar solicitud</button>`}</div></article>`})).then(a=>a.join('')):'<p class="muted">No encontramos personas. Para aparecer aquí, deben activar Descubrir personas.</p>';results.querySelectorAll('[data-add-friend]').forEach(b=>b.onclick=()=>sendFriendRequest(b.dataset.addFriend));results.querySelectorAll('[data-chat-user]').forEach(b=>b.onclick=()=>openConversation(b.dataset.chatUser))}catch(e){results.textContent='No se pudo buscar: '+e.message}},250)};
 const groupBtn=$('newGroupBtn');if(groupBtn)groupBtn.onclick=async()=>{const dlg=$('groupDialog'),box=$('groupMembers');box.innerHTML='<div class="empty">Cargando tus contactos…</div>';dlg.showModal();try{const fs=await getDocs(query(collection(db,'friendships'),where('members','array-contains',currentUser.uid)));const ids=fs.docs.map(d=>d.data().members.find(u=>u!==currentUser.uid));const users=await Promise.all(ids.map(uid=>getDoc(doc(db,'publicProfiles',uid))));box.innerHTML=users.map((d,i)=>d.exists()?`<label class="list-item row"><input type="checkbox" value="${ids[i]}"><span>${esc(d.data().displayName||'Contacto')}</span></label>`:'').join('')||'<p class="muted">Primero agrega contactos aceptando solicitudes.</p>'}catch(e){box.textContent='No se pudieron cargar los contactos: '+e.message}};
 const createGroup=$('createGroupBtn');if(createGroup)createGroup.onclick=async()=>{const title=$('groupName').value.trim(),chosen=[...$('groupMembers').querySelectorAll('input:checked')].map(x=>x.value);if(!title)return toast('Escribe el nombre del grupo.');if(chosen.length<1)return toast('Selecciona al menos a un contacto.');try{const members=[currentUser.uid,...chosen],unreadCount=Object.fromEntries(members.map(uid=>[uid,0]));const ref=await addDoc(collection(db,'conversations'),{type:'group',title,churchId:churchId()||null,members,unreadCount,createdBy:currentUser.uid,createdAt:serverTimestamp(),updatedAt:serverTimestamp(),lastMessage:'Grupo creado'});$('groupDialog').close();location.href='chat.html?id='+ref.id}catch(e){toast('No se pudo crear el grupo: '+e.message)}};
}
async function chatPage(){
 const id=new URLSearchParams(location.search).get('id');if(!id)return;
 mountPrivateLuminaChat({mountId:'privateChatMount',title:'',messagesId:'messages',replyPreviewId:'replyComposerPreview',formId:'messageForm',inputId:'messageText',placeholder:'Escribe un mensaje...',showHeading:false});
 const ref=doc(db,'conversations',id),s=await getDoc(ref);if(!s.exists()||!s.data().members?.includes(currentUser.uid))return $('messages').textContent='No tienes acceso a esta conversación.';
 try{await updateDoc(ref,{unreadCount:{...(s.data().unreadCount||{}),[currentUser.uid]:0}})}catch(e){console.warn(e)}
 const x=s.data(),members=x.members||[],others=members.filter(m=>m!==currentUser.uid);$('chatTitle').textContent=x.type==='help'?'Acompañamiento':x.type==='group'?(x.title||'Grupo'):'Chat privado';const names=await Promise.all(others.map(async uid=>{const u=await getDoc(doc(db,'publicProfiles',uid));return u.exists()?`${u.data().displayName||'Miembro'}${u.data().handle?' · @'+u.data().handle:''}`:'Miembro'}));$('chatSubtitle').textContent=names.join(', ');
 let privateFriendshipActive=x.type!=='private';
 let privateFriendshipStop=null;
 const messageForm=$('messageForm'),messageInput=$('messageText');
 const setPrivateChatAccess=active=>{
  privateFriendshipActive=active;
  if(messageInput){messageInput.disabled=!active;messageInput.placeholder=active?'Escribe un mensaje...':'Esta conversación está bloqueada. Deben volver a ser amigos para enviar mensajes.';}
  const sendButton=messageForm?.querySelector('button[type="submit"],button:not([type])');if(sendButton)sendButton.disabled=!active;
  let notice=$('privateChatBlockedNotice');
  if(!active){if(!notice){notice=document.createElement('div');notice.id='privateChatBlockedNotice';notice.className='empty';notice.textContent='Esta persona ya no está en tu lista de amigos. No pueden enviarse mensajes hasta que se acepte una nueva solicitud de amistad.';messageForm?.insertAdjacentElement('beforebegin',notice)}}else notice?.remove();
 };
 if(x.type==='private'&&others.length){setPrivateChatAccess(false);privateFriendshipStop=onSnapshot(doc(db,'friendships',pairKey(currentUser.uid,others[0])),snap=>setPrivateChatAccess(snap.exists()),err=>{console.warn('No se pudo verificar la amistad:',err);setPrivateChatAccess(false)});stopListeners.push(privateFriendshipStop)}
 const activityLine=document.createElement('small');activityLine.id='chatMemberActivity';activityLine.className='member-activity chat-member-activity';activityLine.textContent='Actividad no disponible';$('chatSubtitle').insertAdjacentElement('afterend',activityLine);
 const liveProfiles=new Map(),profileStops=[];
 const refreshChatActivity=()=>{
  const now=Date.now(),active=[...liveProfiles.values()].filter(p=>p?.lastActiveAt?.toDate&&now-p.lastActiveAt.toDate().getTime()<120000).length;
  if(x.type==='group')activityLine.textContent=active?`${active} ${active===1?'integrante activo':'integrantes activos'}`:'Nadie activo ahora';
  else{
   const profile=liveProfiles.get(others[0]),date=profile?.lastActiveAt?.toDate?.();
   const isActive=!!date&&now-date.getTime()<120000;
   activityLine.textContent=isActive?'Activo ahora':date?'Últ. vez '+date.toLocaleTimeString('es-MX',{hour:'numeric',minute:'2-digit'}):'Actividad no disponible';
   activityLine.classList.toggle('is-active',isActive);
  }
 };
 others.forEach(uid=>profileStops.push(onSnapshot(doc(db,'publicProfiles',uid),snap=>{liveProfiles.set(uid,snap.exists()?snap.data():null);refreshChatActivity()},err=>console.warn('No se pudo consultar la actividad del contacto:',err))));
 stopListeners.push(()=>profileStops.forEach(stop=>stop()));
 const activityClock=setInterval(refreshChatActivity,15000);stopListeners.push(()=>clearInterval(activityClock));
 if(others.length){const firstProfile=await getDoc(doc(db,'publicProfiles',others[0]));const avatar=$('chatAvatar');if(avatar){const p=firstProfile.exists()?firstProfile.data():{};const photoURL=p.photoURL||'';avatar.innerHTML=photoURL?`<img src="${esc(photoURL)}" alt="Foto de perfil de ${esc(p.displayName||'contacto')}">`:esc((p.displayName||'U').slice(0,1).toUpperCase());avatar.classList.add('chat-avatar-openable');avatar.setAttribute('role','button');avatar.setAttribute('tabindex','0');avatar.setAttribute('aria-label',photoURL?'Ver foto de perfil':'Foto de perfil');const openChatAvatar=()=>{if(!photoURL)return;document.getElementById('luminaChatAvatarViewer')?.remove();const dialog=document.createElement('dialog');dialog.id='luminaChatAvatarViewer';dialog.className='chat-avatar-viewer';dialog.innerHTML=`<button type="button" class="chat-avatar-viewer-close" aria-label="Cerrar">×</button><img alt="Foto de perfil ampliada">`;dialog.querySelector('img').src=photoURL;document.body.append(dialog);dialog.querySelector('button').onclick=()=>dialog.close();dialog.addEventListener('click',ev=>{if(ev.target===dialog)dialog.close()});dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal()};avatar.addEventListener('click',openChatAvatar);avatar.addEventListener('keydown',ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();openChatAvatar()}})}}
 if(messageForm&&!$('typingIndicator'))messageForm.insertAdjacentHTML('beforebegin','<div id="typingIndicator" class="typing-indicator hidden" aria-live="polite"><span class="typing-label"></span><span class="typing-dots"><i></i><i></i><i></i></span></div>');
 let typingTimer=null,lastTypingWrite=0,typingActive=false;
 const myTypingRef=doc(db,'conversations',id,'typing',currentUser.uid);
 async function setMyTyping(active){
  if(x.type==='private'&&!privateFriendshipActive)active=false;
  typingActive=active;
  try{await setDoc(myTypingRef,{uid:currentUser.uid,displayName:userData.displayName||currentUser.displayName||'Miembro',isTyping:active,updatedAt:serverTimestamp()},{merge:true})}
  catch(err){console.warn('No se pudo actualizar el indicador de escritura:',err)}
 }
 if(messageInput){
  messageInput.addEventListener('input',()=>{
   const hasText=!!messageInput.value.trim();
   if(!hasText){clearTimeout(typingTimer);if(typingActive)setMyTyping(false);return}
   if(!typingActive||Date.now()-lastTypingWrite>2200){lastTypingWrite=Date.now();setMyTyping(true)}
   clearTimeout(typingTimer);typingTimer=setTimeout(()=>setMyTyping(false),5200);
  });
  messageInput.addEventListener('blur',()=>{clearTimeout(typingTimer);if(typingActive)setMyTyping(false)});
 }
 const typingStop=onSnapshot(collection(db,'conversations',id,'typing'),snap=>{
  const now=Date.now();
  const typers=snap.docs.map(d=>d.data()).filter(t=>t.uid!==currentUser.uid&&t.isTyping&&t.updatedAt?.toMillis&&now-t.updatedAt.toMillis()<12000);
  const indicator=$('typingIndicator');
  if(!indicator)return;
  if(!typers.length){indicator.classList.add('hidden');return}
  const names=typers.map(t=>t.displayName||'Alguien');
  const label=x.type==='group'?(names.length===1?names[0]:names.length===2?`${names[0]} y ${names[1]}`:`${names[0]} y ${names.length-1} más`):'';
  indicator.querySelector('.typing-label').textContent=label;
  indicator.classList.toggle('typing-private',x.type!=='group');
  indicator.classList.remove('hidden');
 },err=>console.warn('No se pudo escuchar quién está escribiendo:',err));
 stopListeners.push(typingStop);
 // Igual que el chat de Reflexiones: el documento es el que desplaza,
 // no un panel interno que queda atrapado detrás del teclado móvil.
 const scrollChatToLatest=(behavior='auto')=>{
  const apply=()=>window.scrollTo({top:document.documentElement.scrollHeight,behavior});
  requestAnimationFrame(()=>{apply();requestAnimationFrame(apply)});
  setTimeout(apply,140);
 };
 messageInput?.addEventListener('focus',()=>{
  setTimeout(()=>{messageInput.scrollIntoView({block:'nearest',behavior:'smooth'});scrollChatToLatest('auto')},180);
 });
 let forceScrollAfterSend=false,knownMessageIds=new Set();
 const nearChatBottom=()=>document.documentElement.scrollHeight-window.scrollY-window.innerHeight<180;
 const mq=query(collection(db,'conversations',id,'messages'),orderBy('createdAt','asc'));
 onSnapshot(mq,async snap=>{
  const docs=snap.docs,messages=$('messages');
  const wasNearBottom=nearChatBottom();
  const firstMessageRender=messages.dataset.rendered!=='true';
  const newIncoming=docs.filter(d=>!knownMessageIds.has(d.id)&&d.data().uid!==currentUser.uid);
  const addedIncoming=newIncoming.length;
  knownMessageIds=new Set(docs.map(d=>d.id));
  const firstUnread=docs.findIndex(d=>d.data().uid!==currentUser.uid&&!(d.data().readBy||[]).includes(currentUser.uid));
  let previousDayKey='';
  const today=new Date();today.setHours(0,0,0,0);
  const yesterday=new Date(today);yesterday.setDate(yesterday.getDate()-1);
  messages.innerHTML=docs.map((d,i)=>{
   const m=d.data(),mine=m.uid===currentUser.uid,created=m.createdAt?.toDate?.();
   const dayKey=created?`${created.getFullYear()}-${created.getMonth()}-${created.getDate()}`:'';
   let dayDivider='';
   if(created&&dayKey!==previousDayKey){
    const day=new Date(created);day.setHours(0,0,0,0);
    const label=day.getTime()===today.getTime()?'Hoy':day.getTime()===yesterday.getTime()?'Ayer':created.toLocaleDateString('es-MX',{weekday:'long',day:'numeric',month:'long',year:created.getFullYear()===today.getFullYear()?undefined:'numeric'});
    dayDivider=renderLuminaChatDateDivider(label);previousDayKey=dayKey;
   }
   const read=Array.isArray(m.readBy)&&others.every(uid=>m.readBy.includes(uid));
   const delivered=Array.isArray(m.deliveredBy)&&others.every(uid=>m.deliveredBy.includes(uid));
   const replyHTML=m.replyTo?`<div class="message-reply-preview" data-jump-message="${esc(m.replyTo)}"><b>${esc(m.replyToName||'Mensaje')}</b><span>${esc(m.replyToText||'')}</span></div>`:'';
   return `${dayDivider}${i===firstUnread?'<div class="new-messages-divider"><span>Mensajes nuevos</span></div>':''}${renderPrivateLuminaChatMessage({id:d.id,authorName:m.authorName||'Miembro',showAuthor:x.type==='group',time:ts(m.createdAt),text:m.text||'',mine,reactionsId:`message-reactions-${d.id}`,replyHTML,receiptHTML:mine?`<small class="receipt ${read?'read':delivered?'delivered':''}">${read?'✓✓':delivered?'✓':'·'}</small>`:'',editedHTML:m.editedAt?'<small class="comment-edited">Mensaje editado</small>':''})}`;
  }).join('');
  messages.dataset.rendered='true';
  docs.forEach(d=>{
   const host=$('message-reactions-'+d.id);
   if(host){
    const mine=d.data().uid===currentUser.uid;
    const actionsHTML=mine?`<span class="comment-inline-actions"><button type="button" class="comment-icon-action edit" data-edit-message="${d.id}" aria-label="Editar mensaje" title="Editar mensaje"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg></button><button type="button" class="comment-icon-action delete" data-delete-message="${d.id}" aria-label="Eliminar mensaje" title="Eliminar mensaje"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6"/></svg></button></span>`:'';
    attachReactionBar(host,['conversations',id,'messages',d.id],{...d.data(),actionsHTML});
   }
  });
  const chatContainer=messages.closest('.lumina-chat-container');
  let latestJump=$('chatLatestJump');
  if(!latestJump){
   latestJump=document.createElement('button');latestJump.type='button';latestJump.id='chatLatestJump';latestJump.className='chat-latest-jump';latestJump.textContent='↓ Mensajes nuevos';latestJump.hidden=true;
   chatContainer?.appendChild(latestJump);
   latestJump.addEventListener('click',()=>scrollChatToLatest('smooth'));
  }
  const refreshLatestJump=()=>{latestJump.hidden=nearChatBottom();};
  if(messages.dataset.scrollBound!=='true'){
   window.addEventListener('scroll',refreshLatestJump,{passive:true});
   window.addEventListener('resize',refreshLatestJump,{passive:true});
   messages.dataset.scrollBound='true';
  }
  if(firstMessageRender||wasNearBottom||forceScrollAfterSend){
   scrollChatToLatest('auto');
   forceScrollAfterSend=false;
  }else if(addedIncoming>0){
   latestJump.textContent=`↓ ${addedIncoming} mensaje${addedIncoming===1?'':'s'} nuevo${addedIncoming===1?'':'s'}`;
   latestJump.hidden=false;
  }
  requestAnimationFrame(refreshLatestJump);
  messages.onclick=async e=>{
   const edit=e.target.closest('[data-edit-message]');
   const del=e.target.closest('[data-delete-message]');
   if(edit){
    const d=docs.find(z=>z.id===edit.dataset.editMessage);
    if(!d||d.data().uid!==currentUser.uid)return;
    const value=await luminaPrompt('Modifica el contenido de tu mensaje.',{value:d.data().text||'',placeholder:'Escribe tu mensaje…'});
    if(value===null)return;
    const text=value.trim();if(!text)return toast('El mensaje no puede quedar vacío.');
    try{await updateDoc(doc(db,'conversations',id,'messages',d.id),{text,editedAt:serverTimestamp()});toast('Mensaje editado.')}
    catch(err){toast('No se pudo editar: '+err.message)}
    return;
   }
   if(del){
    const d=docs.find(z=>z.id===del.dataset.deleteMessage);
    if(!d||d.data().uid!==currentUser.uid)return;
    if(!await luminaConfirm('¿Eliminar este mensaje? Esta acción no se puede deshacer.',{title:'Eliminar mensaje',danger:true,confirmText:'Eliminar'}))return;
    try{await deleteDoc(doc(db,'conversations',id,'messages',d.id));toast('Mensaje eliminado.')}
    catch(err){toast('No se pudo eliminar: '+err.message)}
    return;
   }
   const reference=e.target.closest('[data-jump-message]');
   if(reference){
    const target=messages.querySelector(`[data-message="${reference.dataset.jumpMessage}"]`);
    if(target){target.scrollIntoView({behavior:'smooth',block:'center'});target.classList.remove('comment-reference-highlight');void target.offsetWidth;target.classList.add('comment-reference-highlight');setTimeout(()=>target.classList.remove('comment-reference-highlight'),1450)}
   }
  };
  messages.querySelectorAll('.comment-row').forEach(el=>{
   let sx=0,sy=0,dx=0,dragging=false;
   const bubble=el.querySelector('.comment-body');
   const reset=()=>{el.classList.remove('comment-dragging','comment-reply-ready');if(bubble)bubble.style.transform='';dx=0;dragging=false};
   el.onpointerdown=e=>{if(e.target.closest('button,input,textarea,a,[data-jump-message]'))return;sx=e.clientX;sy=e.clientY;dx=0;dragging=true};
   el.onpointermove=e=>{
    if(!dragging)return;
    const mx=e.clientX-sx,my=e.clientY-sy;
    if(Math.abs(my)>Math.abs(mx)+8){dragging=false;return}
    if(Math.abs(mx)<5)return;
    const mine=el.classList.contains('mine'),allowed=mine?mx<0:mx>0;
    if(!allowed)return;
    dx=Math.max(-92,Math.min(92,mx));
    el.classList.add('comment-dragging');
    if(bubble)bubble.style.transform=`translateX(${dx}px)`;
    el.classList.toggle('comment-reply-ready',Math.abs(dx)>48);
   };
   el.onpointerup=()=>{
    if(!dragging)return;
    const mine=el.classList.contains('mine'),trigger=Math.abs(dx)>=70&&(mine?dx<0:dx>0);
    if(trigger){
     const d=docs.find(z=>z.id===el.dataset.message);
     if(d){
      const input=$('messageText'),m=d.data();
      input.dataset.replyTo=d.id;
      input.dataset.replyName=m.authorName||'Miembro';
      input.dataset.replyText=(m.text||'').slice(0,180);
      input.placeholder='Respondiendo a '+input.dataset.replyName+'…';
      $('replyComposerPreview').innerHTML=`<b>${esc(input.dataset.replyName)}</b><span>${esc(input.dataset.replyText)}</span><button type="button" id="cancelReply" aria-label="Cancelar respuesta">×</button>`;
      $('replyComposerPreview').classList.remove('hidden');
      $('cancelReply').onclick=clearReply;
      input.focus();
     }
    }
    reset();
   };
   el.onpointercancel=reset;
  });
  const batch=docs.filter(d=>d.data().uid!==currentUser.uid);
  for(const d of batch){
   try{
    const m=d.data(),deliveredBy=[...new Set([...(m.deliveredBy||[]),currentUser.uid])],readBy=[...new Set([...(m.readBy||[]),currentUser.uid])];
    if(deliveredBy.length!==(m.deliveredBy||[]).length||readBy.length!==(m.readBy||[]).length)await updateDoc(doc(db,'conversations',id,'messages',d.id),{deliveredBy,readBy});
   }catch(e){console.warn(e)}
  }
 });
 function clearReply(){const input=$('messageText');delete input.dataset.replyTo;delete input.dataset.replyName;delete input.dataset.replyText;input.placeholder='Escribe un mensaje…';$('replyComposerPreview')?.classList.add('hidden')}
 const replyPreview=$('replyComposerPreview'),composer=$('messageForm'),composerInput=$('messageText');if(replyPreview&&composer&&composerInput&&replyPreview.parentElement!==composer)composer.insertBefore(replyPreview,composerInput);
 $('messageForm').onsubmit=async e=>{e.preventDefault();if(x.type==='private'&&!privateFriendshipActive)return toast('No pueden enviarse mensajes porque ya no existe la amistad.');const input=$('messageText'),text=input.value.trim();if(!text)return;clearTimeout(typingTimer);if(typingActive)setMyTyping(false);input.disabled=true;forceScrollAfterSend=true;try{const unread={...(x.unreadCount||{})};others.forEach(uid=>unread[uid]=(Number(unread[uid])||0)+1);unread[currentUser.uid]=0;const payload={uid:currentUser.uid,authorName:userData.displayName,text,readBy:[currentUser.uid],deliveredBy:[currentUser.uid],createdAt:serverTimestamp()};if(input.dataset.replyTo){payload.replyTo=input.dataset.replyTo;payload.replyToName=input.dataset.replyName;payload.replyToText=input.dataset.replyText}const msgRef=await addDoc(collection(db,'conversations',id,'messages'),payload);input.value='';clearReply();input.disabled=false;scrollChatToLatest('auto');await updateDoc(ref,{lastMessage:text,updatedAt:serverTimestamp(),unreadCount:unread});x.unreadCount=unread;const results=await Promise.allSettled(others.map(uid=>addDoc(collection(db,'notifications'),{uid,title:'Nuevo mensaje',body:(userData.displayName||'Un miembro')+': '+text.slice(0,120),conversationId:id,messageId:msgRef.id,type:'message',createdAt:serverTimestamp(),read:false})));if(results.some(r=>r.status==='rejected'))toast('Mensaje enviado, pero alguna notificación no pudo guardarse. Revisa las reglas de notifications.')}catch(err){forceScrollAfterSend=false;toast('No se pudo enviar: '+err.message)}finally{input.disabled=false}};
}
async function prayerPage(){
 const list=$('prayerList'),form=$('prayerForm'),input=$('prayerText'),newBtn=$('newPrayerBtn');
 const helpBtn=$('openPrayerHelp'),helpPanel=$('prayerHelpPanel');if(helpBtn)helpBtn.onclick=async()=>{helpPanel.classList.toggle('hidden');if(helpPanel.classList.contains('hidden'))return;const box=$('prayerCounselors');box.innerHTML='<div class="empty">Cargando personas disponibles…</div>';try{const cs=await getDocs(query(collection(db,'users'),where('churchId','==',churchId())));const people=cs.docs.filter(d=>['counselor','churchAdmin'].includes(d.data().role)||d.data().approvedRoles?.includes('counselor'));box.innerHTML=people.length?people.map(d=>`<div class="list-item row between"><strong>${esc(d.data().displayName||'Consejero')}</strong><button class="btn secondary" data-prayer-contact="${d.id}">Contactar</button></div>`).join(''):'<div class="empty">Aún no hay consejeros habilitados.</div>';box.querySelectorAll('[data-prayer-contact]').forEach(b=>b.onclick=()=>openConversation(b.dataset.prayerContact,'help'))}catch(e){box.textContent='No se pudo cargar la lista: '+e.message}};
 if(!churchId()){list.innerHTML='<div class="empty">Únete a una iglesia para compartir y acompañar peticiones de oración.</div>';return}
 newBtn.onclick=()=>{form.classList.toggle('hidden');if(!form.classList.contains('hidden'))input.focus()};
 form.onsubmit=async e=>{e.preventDefault();const text=input.value.trim();if(!text)return toast('Escribe tu petición antes de publicarla.');try{await addDoc(collection(db,'peticiones_oracion'),{usuarioId:currentUser.uid,uid:currentUser.uid,nombre:userData.displayName||currentUser.displayName||'Miembro',peticion:text,fecha:Date.now(),orando:0,activa:true,churchId:churchId(),createdAt:serverTimestamp()});input.value='';form.classList.add('hidden');toast('Tu petición quedó compartida con tu comunidad.')}catch(err){console.error(err);toast('No se pudo publicar: '+err.message)}};
 const q0=query(collection(db,'peticiones_oracion'),where('churchId','==',churchId()));const stops=new Map();let currentRows=new Map();const profileCache=new Map();
 const drawPrayer=()=>{for(const stop of stops.values())stop();stops.clear();const rows=[...currentRows.values()].filter(d=>d.data().activa!==false).sort((a,b)=>(Number(b.data().fecha)||0)-(Number(a.data().fecha)||0));
 list.innerHTML=rows.length?rows.map(d=>{const x=d.data(),uid=x.uid||x.usuarioId,owner=uid===currentUser.uid;const label=x.nombre||'Miembro de la comunidad';return `<article class="card prayer-card"><div class="prayer-author"><a class="prayer-author-avatar" href="perfil-publico.html?uid=${encodeURIComponent(uid)}" aria-label="Ver perfil de ${esc(label)}" data-prayer-profile="${esc(uid)}"><span>${esc(label.trim().slice(0,1).toUpperCase()||'U')}</span></a><div class="prayer-author-meta"><a class="prayer-author-name" href="perfil-publico.html?uid=${encodeURIComponent(uid)}" data-prayer-profile="${esc(uid)}">${esc(label)}</a><div class="muted small">${x.fecha?new Date(x.fecha).toLocaleString('es-MX',{dateStyle:'medium',timeStyle:'short'}):ts(x.createdAt)}</div></div><span class="pill">Petición de oración</span></div><p class="prayer-text">${esc(x.peticion||'')}</p><div class="prayer-reactions" id="prayer-reactions-${d.id}"></div><div class="row between prayer-actions">${owner?`<button class="btn success" data-close="${d.id}">Marcar como respondida</button>`:''}</div></article>`}).join(''):'<div class="empty">Todavía no hay peticiones activas. Si necesitas oración, puedes compartir la tuya.</div>';
 rows.forEach(d=>{const host=$('prayer-reactions-'+d.id);if(host)stops.set(d.id,attachReactionBar(host,['peticiones_oracion',d.id],{orando:d.data().orando||0,amenOnly:true}))});
 rows.forEach(async d=>{const uid=d.data().uid||d.data().usuarioId,avatar=list.querySelector(`[data-prayer-profile="${CSS.escape(uid)}"].prayer-author-avatar`);if(!avatar)return;try{let x=profileCache.get(uid);if(!x){const snap=await getDoc(doc(db,'publicProfiles',uid));if(snap.exists())x=snap.data();else{const us=await getDoc(doc(db,'users',uid));if(us.exists())x=us.data()}profileCache.set(uid,x||{})}if(x?.photoURL&&avatar.isConnected)avatar.innerHTML=`<img src="${esc(x.photoURL)}" alt="">`}catch(err){console.warn('No se pudo cargar la foto del perfil de oración',err)}});
 list.querySelectorAll('[data-close]').forEach(b=>b.onclick=async()=>{if(!confirm('¿Confirmas que esta petición ya fue respondida? Solo tú, como autor, puedes cerrarla.'))return;try{await updateDoc(doc(db,'peticiones_oracion',b.dataset.close),{activa:false});toast('La petición se marcó como respondida.')}catch(err){toast('No se pudo cerrar: '+err.message)}});
 };
 onSnapshot(q0,snap=>{snap.docs.forEach(d=>currentRows.set(d.id,d));drawPrayer()},err=>{console.error(err);list.textContent='No se pudieron cargar las peticiones: '+err.message});
}

async function notificationsPage(){const q0=query(collection(db,'notifications'),where('uid','==',currentUser.uid),orderBy('createdAt','desc'));onSnapshot(q0,s=>{$('notificationList').innerHTML=s.empty?'<div class="empty">No tienes notificaciones.</div>':s.docs.map(d=>`<a class="list-item ${d.data().read?'':'notification-unread'}" href="${d.data().conversationId?'chat.html?id='+encodeURIComponent(d.data().conversationId):d.data().type==='friend_request'?'chats.html':'#'}" data-notification="${d.id}"><h3>${esc(d.data().title||'Aviso')}</h3><p>${esc(d.data().body||'')}</p><small class="muted">${ts(d.data().createdAt)}</small></a>`).join('');$('notificationList').querySelectorAll('[data-notification]').forEach(a=>a.onclick=async e=>{e.preventDefault();try{await updateDoc(doc(db,'notifications',a.dataset.notification),{read:true})}catch(err){console.warn(err)}if(a.href&&!a.href.endsWith('#'))location.href=a.href})},e=>{$('notificationList').innerHTML=`<div class="empty">No se pudieron cargar las notificaciones: ${esc(e.message)}</div>`})}

if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(console.error);
