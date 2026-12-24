import './navigation-shell.js';
import {mountLuminaChat,renderLuminaChatMessage,renderLuminaChatDateDivider} from './lumina-chat.js';
import {mountLuminaChat as mountPrivateLuminaChat,renderLuminaChatMessage as renderPrivateLuminaChatMessage} from './lumina-private-chat.js';
import {auth,db,storage} from './firebase.js';
import {ref as storageRef,uploadBytes,getDownloadURL} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js';
import {onAuthStateChanged,createUserWithEmailAndPassword,signInWithEmailAndPassword,signOut,updateProfile} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {collection,doc,getDoc,getDocs,addDoc,setDoc,updateDoc,deleteDoc,query,where,orderBy,onSnapshot,serverTimestamp,limit} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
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
async function loadUser(u){const ref=doc(db,'users',u.uid);let snap=await getDoc(ref);if(!snap.exists()){await setDoc(ref,{uid:u.uid,email:u.email||'',displayName:u.displayName||'Usuario',role:'member',churchId:null,createdAt:serverTimestamp(),status:'active'});snap=await getDoc(ref)}userData=snap.data()||{uid:u.uid,email:u.email||'',role:'member',churchId:null};try{const handle=(userData.displayName||'usuario').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'').slice(0,18)+'-'+u.uid.slice(0,8);const profileRef=doc(db,'publicProfiles',u.uid);const profileSnap=await getDoc(profileRef);const profileData={uid:u.uid,displayName:userData.displayName||u.displayName||'Usuario',displayNameLower:(userData.displayName||u.displayName||'usuario').toLowerCase(),handle,churchId:userData.churchId||null,discoverable:profileSnap.exists()?!!profileSnap.data().discoverable:false,updatedAt:serverTimestamp()};if(profileSnap.exists())await updateDoc(profileRef,profileData);else await setDoc(profileRef,{...profileData,createdAt:serverTimestamp()});if(u.email)await setDoc(doc(db,'emailDirectory',encodeURIComponent(u.email.toLowerCase())),{uid:u.uid,emailLower:u.email.toLowerCase(),updatedAt:serverTimestamp()});}catch(profileError){console.warn('No se pudo sincronizar el directorio público; revisa las reglas nuevas de Firestore.',profileError)}}
function showSessionRecovery(error){
 const host=page==='auth'?(document.querySelector('.auth-wrap')||document.querySelector('main')):(document.querySelector('main.wrap')||document.body);
 if(!host)return;
 let panel=$('sessionRecoveryPanel');
 if(!panel){panel=document.createElement('section');panel.id='sessionRecoveryPanel';panel.className='card';panel.style.cssText='margin:16px auto;padding:18px;border:1px solid #d9a441;background:#fffaf0;max-width:620px';host.prepend(panel)}
 const detail=error?.code==='permission-denied'
  ?'Firebase Auth reconoce la cuenta, pero Firestore no permite leer el perfil. Puedes cerrar la sesión desde aquí.'
  :'Firebase Auth reconoce la cuenta, pero LUMINA no pudo cargar el perfil. Puedes reintentar o cerrar la sesión.';
 panel.innerHTML=`<h2 style="margin:0 0 8px">Sesión detectada, perfil sin cargar</h2><p id="sessionRecoveryMessage">${esc(detail)}</p><p class="muted small">Cuenta: ${esc(auth.currentUser?.email||'Correo no disponible')}</p><div class="row" style="gap:10px;flex-wrap:wrap"><button type="button" class="btn secondary" id="retrySessionLoad">Reintentar</button><button type="button" class="btn danger" id="closeBrokenSession">Cerrar sesión</button></div>`;
 $('retrySessionLoad').onclick=async()=>{const b=$('retrySessionLoad');b.disabled=true;b.textContent='Cargando…';try{await loadUser(auth.currentUser);panel.remove();if(page==='auth')location.replace('index.html');else await initPage()}catch(err){console.error('Reintento de perfil fallido:',err);$('sessionRecoveryMessage').textContent='No se pudo cargar el perfil: '+(err.message||'Error desconocido');}finally{if($('retrySessionLoad')){$('retrySessionLoad').disabled=false;$('retrySessionLoad').textContent='Reintentar'}}};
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
async function churchesPage(){const list=$('churchList');let all=[];const snap=await getDocs(query(collection(db,'churches'),where('status','==','active')));all=snap.docs.map(d=>({id:d.id,...d.data()}));function draw(term=''){const filtered=all.filter(c=>(c.name+' '+(c.city||'')).toLowerCase().includes(term.toLowerCase()));list.innerHTML=filtered.length?filtered.map(c=>`<div class="list-item"><div class="row between"><div><h3>${esc(c.name)}</h3><p>${esc(c.city||'')}</p><span class="pill">Comunidad activa</span></div><button class="btn" data-join="${c.id}">${churchId()===c.id?'Mi iglesia':churchId()?'Ya perteneces a otra iglesia':'Unirme'}</button></div></div>`).join(''):'<div class="empty">No encontramos iglesias con ese nombre.</div>';list.querySelectorAll('[data-join]').forEach(b=>{if(churchId()&&churchId()!==b.dataset.join){b.disabled=true;b.classList.add('secondary')}else b.onclick=()=>joinChurch(b.dataset.join)})}draw();$('churchSearch').oninput=e=>draw(e.target.value);$('requestChurchBtn').onclick=async()=>{const name=prompt('Nombre de la iglesia que deseas encontrar:');if(name?.trim()){await addDoc(collection(db,'churchRequests'),{name:name.trim(),uid:currentUser.uid,email:currentUser.email,status:'pending',createdAt:serverTimestamp()});toast('Solicitud enviada.')}}}
async function joinChurch(id){if(!confirm('¿Quieres vincular tu cuenta a esta iglesia? Tu contenido comunitario se mostrará desde esta congregación.'))return;await updateDoc(doc(db,'users',currentUser.uid),{churchId:id});userData={...userData,churchId:id};toast('Te has unido a la iglesia.');setTimeout(()=>location.href='index.html',600)}
async function profilePage(){const name=userData.displayName||currentUser.displayName||'Usuario';$('profileName').textContent=name;$('profileInitial').textContent=name[0].toUpperCase();$('profileEmail').textContent=currentUser.email;$('profileNameInput').value=name;const avatar=$('profileAvatar');if(userData.photoURL){avatar.innerHTML=`<img src="${esc(userData.photoURL)}" alt="Foto de perfil">`}const photoInput=$('profilePhotoInput');photoInput?.addEventListener('change',async()=>{const file=photoInput.files?.[0];if(!file)return;if(!file.type.startsWith('image/')||file.size>5*1024*1024){toast('Selecciona una imagen de máximo 5 MB.');photoInput.value='';return}const label=document.querySelector('.profile-photo-button');if(label){label.textContent='Subiendo…';label.style.pointerEvents='none'}try{const path=`users/${currentUser.uid}/profile/avatar_${Date.now()}`;const r=storageRef(storage,path);await uploadBytes(r,file,{contentType:file.type,customMetadata:{ownerUid:currentUser.uid}});const photoURL=await getDownloadURL(r);await updateDoc(doc(db,'users',currentUser.uid),{photoURL,photoPath:path,updatedAt:serverTimestamp()});await updateDoc(doc(db,'publicProfiles',currentUser.uid),{photoURL,updatedAt:serverTimestamp()});userData.photoURL=photoURL;avatar.innerHTML=`<img src="${esc(photoURL)}" alt="Foto de perfil">`;toast('Foto de perfil actualizada.')}catch(err){console.error(err);toast('No se pudo guardar la foto: '+err.message)}finally{photoInput.value='';if(label){label.textContent='Cambiar foto';label.style.pointerEvents=''}}});const discoverToggle=$('discoverToggle');if(discoverToggle){try{const publicProfile=await getDoc(doc(db,'publicProfiles',currentUser.uid));discoverToggle.checked=publicProfile.exists()&&publicProfile.data().discoverable===true}catch(e){discoverToggle.checked=false;console.warn('No se pudo leer la visibilidad',e)}discoverToggle.addEventListener('change',async()=>{const enabled=discoverToggle.checked;discoverToggle.disabled=true;try{await updateDoc(doc(db,'publicProfiles',currentUser.uid),{discoverable:enabled,updatedAt:serverTimestamp()});userData.discoverable=enabled;toast(enabled?'Ahora pueden encontrarte en Comunidad.':'Ya no aparecerás en sugerencias.')}catch(e){discoverToggle.checked=!enabled;toast('No se pudo actualizar la visibilidad: '+e.message)}finally{discoverToggle.disabled=false}})}
 $('profileRoles').textContent=({admin:'Administrador de plataforma',churchAdmin:'Administrador de iglesia',publisher:'Publicador',counselor:'Consejero',member:'Miembro'}[userData.role]||'Miembro');try{const church=await getChurch();$('profileChurch').textContent=church?.name||'Aún no perteneces a una iglesia.'}catch(e){console.warn('No se pudo cargar la iglesia del perfil',e);$('profileChurch').textContent='No se pudo cargar la iglesia.'}$('adminLink').style.display=(isPlatformAdmin()||['churchAdmin','publisher'].includes(userData.role))?'flex':'none';$('saveProfile').onclick=async()=>{const n=$('profileNameInput').value.trim();if(!n)return toast('Escribe tu nombre.');await updateDoc(doc(db,'users',currentUser.uid),{displayName:n});await updateProfile(currentUser,{displayName:n});userData.displayName=n;try{await updateDoc(doc(db,'publicProfiles',currentUser.uid),{displayName:n,displayNameLower:n.toLowerCase(),handle:n.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'').slice(0,18)+'-'+currentUser.uid.slice(0,8),updatedAt:serverTimestamp()})}catch(e){console.warn('No se pudo actualizar el perfil público',e)}toast('Perfil actualizado.')};$('logoutBtn').onclick=()=>signOut(auth);$('requestPublisher').onclick=()=>requestRole('publisher');$('requestCounselor').onclick=()=>requestRole('counselor');
 const requestBox=$('profileFriendRequests');
 if(requestBox){const stop=onSnapshot(query(collection(db,'friendRequests'),where('toUid','==',currentUser.uid),where('status','==','pending')),async snap=>{if(snap.empty){requestBox.innerHTML='<p class="muted small">No tienes solicitudes pendientes.</p>';return}const rows=await Promise.all(snap.docs.map(async d=>{const x=d.data();let p={displayName:x.fromName||'Usuario',photoURL:''};try{const ps=await getDoc(doc(db,'publicProfiles',x.fromUid));if(ps.exists())p={...p,...ps.data()}}catch(_){}return `<div class="profile-person-row"><a class="profile-person-main" href="perfil-publico.html?uid=${encodeURIComponent(x.fromUid)}"><span class="profile-mini-avatar">${p.photoURL?`<img src="${esc(p.photoURL)}" alt="">`:esc((p.displayName||'U').slice(0,1).toUpperCase())}</span><span><strong>${esc(p.displayName||x.fromName||'Usuario')}</strong><small>Quiere agregarte a sus amigos</small></span></a><div class="profile-person-actions"><button class="btn small" data-profile-accept="${d.id}">Aceptar</button><button class="btn ghost small" data-profile-reject="${d.id}">Rechazar</button></div></div>`}));requestBox.innerHTML=rows.join('');requestBox.querySelectorAll('[data-profile-accept]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{const r=doc(db,'friendRequests',b.dataset.profileAccept),x=(await getDoc(r)).data();await updateDoc(r,{status:'accepted',respondedAt:serverTimestamp()});await setDoc(doc(db,'friendships',pairKey(x.fromUid,x.toUid)),{members:[x.fromUid,x.toUid],createdAt:serverTimestamp()});await addDoc(collection(db,'notifications'),{uid:x.fromUid,title:'Solicitud aceptada',body:(userData.displayName||'Un usuario')+' aceptó tu solicitud.',type:'friend_accepted',createdAt:serverTimestamp(),read:false});toast('Ahora ya son amigos.')}catch(e){toast('No se pudo aceptar: '+e.message)}finally{b.disabled=false}});requestBox.querySelectorAll('[data-profile-reject]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{await updateDoc(doc(db,'friendRequests',b.dataset.profileReject),{status:'rejected',respondedAt:serverTimestamp()});toast('Solicitud rechazada.')}catch(e){toast('No se pudo rechazar: '+e.message)}finally{b.disabled=false}})},e=>{console.warn('Solicitudes de amistad:',e);requestBox.innerHTML='<p class="muted small">No se pudieron cargar las solicitudes. Revisa los permisos de friendRequests.</p>'});stopListeners.push(stop)}
 const friendsBox=$('profileFriends');
 if(friendsBox){const stop=onSnapshot(query(collection(db,'friendships'),where('members','array-contains',currentUser.uid)),async snap=>{const count=$('profileFriendsCount');if(count)count.textContent=String(snap.size);if(snap.empty){friendsBox.innerHTML='<p class="muted small">Todavía no tienes amigos agregados.</p>';return}const people=await Promise.all(snap.docs.map(async d=>{const uid=(d.data().members||[]).find(x=>x!==currentUser.uid);if(!uid)return '';try{const ps=await getDoc(doc(db,'publicProfiles',uid));const x=ps.exists()?ps.data():{};return `<div class="profile-person-row profile-friend-row"><a class="profile-person-main" href="perfil-publico.html?uid=${encodeURIComponent(uid)}"><span class="profile-mini-avatar">${x.photoURL?`<img src="${esc(x.photoURL)}" alt="">`:esc((x.displayName||'U').slice(0,1).toUpperCase())}</span><span class="profile-person-text"><strong>${esc(x.displayName||'Amigo')}</strong><small>${esc(x.handle?'@'+x.handle:'Amigo de LUMINA')}</small></span></a><button type="button" class="btn ghost small" data-remove-friend="${esc(d.id)}" aria-label="Eliminar a ${esc(x.displayName||'amigo')} de mis amigos">Eliminar</button></div>`}catch(_){return ''}}));friendsBox.innerHTML=people.filter(Boolean).join('')||'<p class="muted small">No se pudieron cargar los perfiles de tus amigos.</p>';friendsBox.querySelectorAll('[data-remove-friend]').forEach(b=>b.onclick=async()=>{if(!await luminaConfirm('¿Quieres eliminar a esta persona de tu lista de amigos? El historial del chat no se borrará.',{title:'Eliminar amigo',danger:true,confirmText:'Eliminar'}))return;b.disabled=true;try{await deleteDoc(doc(db,'friendships',b.dataset.removeFriend));toast('Amigo eliminado de tu lista.')}catch(err){b.disabled=false;toast('No se pudo eliminar: '+err.message)}})},e=>{console.warn('Amigos:',e);friendsBox.innerHTML='<p class="muted small">No se pudieron cargar tus amigos. Revisa los permisos de friendships.</p>'});stopListeners.push(stop)}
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
async function createChurchFromPanel(){
 const name=prompt('Nombre de la iglesia o grupo:');if(!name?.trim())return;
 const city=prompt('Ciudad o localidad:')||'';
 const churchRef=await addDoc(collection(db,'churches'),{name:name.trim(),city:city.trim(),status:'active',createdAt:serverTimestamp(),createdBy:currentUser.uid,ownerUid:currentUser.uid});
 if(!isPlatformAdmin()){
  await updateDoc(doc(db,'users',currentUser.uid),{churchId:churchRef.id,role:'churchAdmin',updatedAt:serverTimestamp()});
  userData={...userData,churchId:churchRef.id,role:'churchAdmin'};
 }
 toast('Iglesia o grupo creado. Ya puedes administrarlo.');
 setTimeout(()=>location.reload(),700);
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
async function saveReaction(path,reaction){const ref=doc(db,...path,'reacciones',currentUser.uid);try{const s=await getDoc(ref);if(s.exists()&&s.data().reaction===reaction)await deleteDoc(ref);else await setDoc(ref,{uid:currentUser.uid,reaction,createdAt:serverTimestamp(),updatedAt:serverTimestamp()})}catch(err){console.error(err);toast('No se pudo guardar tu reacción: '+err.message)}}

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
 window.addEventListener('message',async event=>{if(event.origin!==location.origin||event.source!==document.querySelector('#luminaBibleDialog iframe')?.contentWindow)return;const data=event.data;if(data?.type!=='LUMINA_SHARE_VERSE'||!data.reference||!data.text)return;const message=`📖 ${data.reference}\n${data.text}`;const input=$('commentText');input.value=message;input.focus();try{await addDoc(collection(db,'comments'),{publicationId:id,churchId:churchId(),uid:currentUser.uid,authorName:userData.displayName,text:message,createdAt:serverTimestamp()});input.value='';clearCommentReply();goLatest();toast('Versículo compartido en la conversación.');$('luminaBibleDialog')?.close()}catch(err){console.error(err);toast('No se pudo compartir el versículo: '+err.message)}});
 const replyPreview=$('commentReplyPreview'),commentForm=$('commentForm'),commentInput=$('commentText');
 if(replyPreview&&commentForm&&commentInput&&replyPreview.parentElement!==commentForm){
  commentForm.insertBefore(replyPreview,commentInput);
 }
 function clearCommentReply(){const input=$('commentText');delete input.dataset.replyTo;delete input.dataset.replyName;delete input.dataset.replyText;input.placeholder='Escribe tu comentario…';$('commentReplyPreview')?.classList.add('hidden')}
 $('commentForm').onsubmit=async e=>{
  e.preventDefault();const input=$('commentText'),text=input.value.trim();if(!text)return;
  try{const payload={publicationId:id,churchId:churchId(),uid:currentUser.uid,authorName:userData.displayName,text,createdAt:serverTimestamp()};
   if(input.dataset.replyTo){payload.replyTo=input.dataset.replyTo;payload.replyToName=input.dataset.replyName||'Miembro';payload.replyToText=input.dataset.replyText||'Comentario citado'}
   await addDoc(collection(db,'comments'),payload);input.value='';clearCommentReply();goLatest();
  }catch(err){console.error(err);toast('No se pudo publicar el comentario: '+err.message)}
 };
}
async function helpPage(){if(!churchId())return $('counselorList').innerHTML='<div class="empty">Únete a una iglesia para contactar a sus consejeros.</div>';const s=await getDocs(query(collection(db,'users'),where('churchId','==',churchId())));const people=s.docs.filter(d=>['counselor','churchAdmin'].includes(d.data().role)||d.data().approvedRoles?.includes('counselor'));$('counselorList').innerHTML=people.length?people.map(d=>`<div class="list-item"><div class="row between"><div><h3>${esc(d.data().displayName||'Consejero')}</h3><p>Consejero autorizado</p></div><button class="btn" data-contact="${d.id}">Contactar</button></div></div>`).join(''):'<div class="empty">Aún no hay consejeros registrados para esta iglesia.</div>'; $('counselorList').querySelectorAll('[data-contact]').forEach(b=>b.onclick=()=>openConversation(b.dataset.contact,'help'));$('generalHelpBtn').onclick=async()=>{const admin=people.find(d=>d.data().role==='churchAdmin');if(admin)openConversation(admin.id,'help');else toast('La iglesia aún no tiene un responsable de ayuda habilitado.')}}
function pairKey(a,b){return [a,b].sort().join('__')}
async function areFriends(uid){const s=await getDocs(query(collection(db,'friendships'),where('members','array-contains',currentUser.uid)));return s.docs.some(d=>d.id===pairKey(currentUser.uid,uid))}
async function sendFriendRequest(uid){if(uid===currentUser.uid)return;const key=pairKey(currentUser.uid,uid);try{if(await areFriends(uid))return toast('Ya son contactos.');const outgoing=await getDocs(query(collection(db,'friendRequests'),where('fromUid','==',currentUser.uid),where('toUid','==',uid)));if(outgoing.docs.some(d=>d.data().status==='pending'))return toast('Ya hay una solicitud pendiente.');const incoming=await getDocs(query(collection(db,'friendRequests'),where('fromUid','==',uid),where('toUid','==',currentUser.uid)));if(incoming.docs.some(d=>d.data().status==='pending'))return toast('Esta persona ya te envió una solicitud. Revísala en Solicitudes recibidas.');await setDoc(doc(db,'friendRequests',key),{fromUid:currentUser.uid,toUid:uid,fromName:userData.displayName||'Usuario',status:'pending',createdAt:serverTimestamp()});try{await addDoc(collection(db,'notifications'),{uid,requestId:key,title:'Solicitud de amistad',body:(userData.displayName||'Una persona')+' quiere agregarte a sus contactos.',type:'friend_request',requesterUid:currentUser.uid,createdAt:serverTimestamp(),read:false})}catch(notifyErr){console.warn('Solicitud guardada, pero no se pudo crear la notificación:',notifyErr)}toast('Solicitud enviada.')}catch(e){toast('No se pudo enviar la solicitud: '+e.message)}}
async function openConversation(otherUid,type='private'){if(type==='private'&&!(await areFriends(otherUid)))return toast('Primero deben aceptar la solicitud de amistad.');const q0=query(collection(db,'conversations'),where('members','array-contains',currentUser.uid));const s=await getDocs(q0);let found=s.docs.filter(d=>d.data().type!=='group'&&(d.data().members||[]).includes(otherUid)).sort((a,b)=>{const ah=a.data().type==='help'?1:0,bh=b.data().type==='help'?1:0;return bh-ah||(b.data().updatedAt?.toMillis?.()||0)-(a.data().updatedAt?.toMillis?.()||0)})[0];if(!found){const data={churchId:churchId()||null,type,members:[currentUser.uid,otherUid],unreadCount:{[currentUser.uid]:0,[otherUid]:0},createdAt:serverTimestamp(),updatedAt:serverTimestamp()};const ref=await addDoc(collection(db,'conversations'),data);location.href='chat.html?id='+ref.id}else location.href='chat.html?id='+found.id}
async function chatsPage(){
 const privateList=$('privateConversationList'),groupList=$('groupConversationList');
 if(!privateList||!groupList)return;
 const privatePanel=$('privateChatsPanel'),groupPanel=$('groupChatsPanel'),contactsPanel=$('contactsSearchView');
 const showMode=mode=>{
  const isGroups=mode==='groups';
  privatePanel?.classList.toggle('hidden',isGroups);
  groupPanel?.classList.toggle('hidden',!isGroups);
  $('showPrivateChats')?.classList.toggle('active',!isGroups);
  $('showGroupChats')?.classList.toggle('active',isGroups);
  $('showPrivateChats')?.setAttribute('aria-selected',String(!isGroups));
  $('showGroupChats')?.setAttribute('aria-selected',String(isGroups));
 };
 $('showPrivateChats')?.addEventListener('click',()=>showMode('private'));
 $('showGroupChats')?.addEventListener('click',()=>showMode('groups'));
 $('openContactsView')?.addEventListener('click',()=>{
  privatePanel?.classList.add('hidden');groupPanel?.classList.add('hidden');contactsPanel?.classList.remove('hidden');
  $('showPrivateChats')?.classList.remove('active');$('showGroupChats')?.classList.remove('active');
  $('showPrivateChats')?.setAttribute('aria-selected','false');$('showGroupChats')?.setAttribute('aria-selected','false');
  $('userSearch')?.focus();
 });
 $('closeContactsView')?.addEventListener('click',()=>{contactsPanel?.classList.add('hidden');showMode('private')});
 showMode('private');
 privateList.innerHTML='<div class="empty">Cargando chats privados…</div>';
 groupList.innerHTML='<div class="empty">Cargando grupos…</div>';

 const profileCache=new Map();
 async function safeProfile(uid){
  if(!uid)return null;
  if(profileCache.has(uid))return profileCache.get(uid);
  try{const snap=await getDoc(doc(db,'publicProfiles',uid));const value=snap.exists()?snap.data():null;profileCache.set(uid,value);return value}
  catch(err){console.warn('No se pudo consultar el perfil público '+uid,err);profileCache.set(uid,null);return null}
 }
 const activityStops=new Map();
 const activityRefresh=setInterval(()=>{
  for(const [uid,profile] of profileCache){
   const node=$('activity-'+uid);
   if(node){node.textContent=activityLabel(profile);node.classList.toggle('is-active',!!profile?.lastActiveAt?.toDate&&Date.now()-profile.lastActiveAt.toDate().getTime()<120000)}
  }
 },15000);
 function activityLabel(profile){
  const date=profile?.lastActiveAt?.toDate?.();
  if(!date)return 'Actividad no disponible';
  const age=Date.now()-date.getTime();
  if(age<120000)return 'Activo ahora';
  return 'Últ. vez '+date.toLocaleTimeString('es-MX',{hour:'numeric',minute:'2-digit'});
 }
 function watchMemberActivity(uid){
  if(!uid||activityStops.has(uid))return;
  const stop=onSnapshot(doc(db,'publicProfiles',uid),snap=>{
   const profile=snap.exists()?snap.data():null;
   profileCache.set(uid,profile);
   const node=$('activity-'+uid);
   if(node){node.textContent=activityLabel(profile);node.classList.toggle('is-active',!!profile?.lastActiveAt?.toDate&&Date.now()-profile.lastActiveAt.toDate().getTime()<120000)}
  },err=>console.warn('No se pudo actualizar la actividad de un contacto:',err));
  activityStops.set(uid,stop);
 }
 const q0=query(collection(db,'conversations'),where('members','array-contains',currentUser.uid));
 const stopConversations=onSnapshot(q0,async snap=>{
  const rows=snap.docs.slice().sort((a,b)=>(b.data().updatedAt?.toMillis?.()||0)-(a.data().updatedAt?.toMillis?.()||0));
  const priv=[],groups=[],oneChatPerMember=new Map();
  // Agrupar todas las conversaciones no grupales por el UID del otro integrante.
  // Si existían hilos privados duplicados o un hilo de ayuda y otro privado, mostrar solo uno.
  for(const d of rows){
   const x=d.data(),members=Array.isArray(x.members)?x.members:[],other=members.find(m=>m!==currentUser.uid);
   if(x.type==='group'){groups.push(d);continue}
   if(!other)continue;
   const current=oneChatPerMember.get(other);
   if(!current || (x.type==='help' && current.data().type!=='help'))oneChatPerMember.set(other,d);
  }
  const privateRows=[...oneChatPerMember.values()].sort((a,b)=>(b.data().updatedAt?.toMillis?.()||0)-(a.data().updatedAt?.toMillis?.()||0));
  for(const d of privateRows){
   const x=d.data(),members=Array.isArray(x.members)?x.members:[],other=members.find(m=>m!==currentUser.uid);
   const profile=other?await safeProfile(other):null;
   const name=profile?.displayName||'Conversación',photo=profile?.photoURL||'',unread=Number(x.unreadCount?.[currentUser.uid]||0);
   const avatar=photo?`<img src="${esc(photo)}" alt="">`:esc((name||'U').slice(0,1).toUpperCase());
   const isHelp=x.type==='help';
   const card=`<a class="list-item conversation-item ${isHelp?'conversation-item-help':''}" href="chat.html?id=${encodeURIComponent(d.id)}">
    <span class="avatar-placeholder conversation-avatar-button" role="button" tabindex="0" data-photo-url="${esc(photo)}" data-photo-name="${esc(name)}" aria-label="Ver foto de ${esc(name)}">${avatar}</span><div class="conversation-copy"><div class="row between"><h3>${esc(name)}</h3>${unread?`<span class="unread-badge">${unread>99?'99+':unread}</span>`:''}</div><p>${esc(x.lastMessage||'Abrir conversación')}</p><small class="member-activity ${profile?.lastActiveAt?.toDate&&Date.now()-profile.lastActiveAt.toDate().getTime()<120000?'is-active':''}" id="activity-${esc(other)}">${esc(activityLabel(profile))}</small></div>
   </a>`;
   priv.push(card);
   watchMemberActivity(other);
  }
  const groupCards=[];
  for(const d of groups){
   const x=d.data(),members=Array.isArray(x.members)?x.members:[],name=x.title||'Grupo',unread=Number(x.unreadCount?.[currentUser.uid]||0);
   const avatar=esc(name.slice(0,1).toUpperCase());
   groupCards.push(`<a class="list-item conversation-item" href="chat.html?id=${encodeURIComponent(d.id)}"><span class="avatar-placeholder">${avatar}</span><div class="conversation-copy"><div class="row between"><h3>${esc(name)}</h3>${unread?`<span class="unread-badge">${unread>99?'99+':unread}</span>`:''}</div><p>${esc(x.lastMessage||'Abrir conversación')}</p></div></a>`);
  }
  groups.length=0;groups.push(...groupCards);
  privateList.innerHTML=priv.join('')||'<div class="empty">Aún no tienes chats privados.</div>';privateList.querySelectorAll('[data-photo-url]').forEach(b=>{const open=e=>{e.preventDefault();e.stopPropagation();showProfilePhoto(b.dataset.photoUrl,b.dataset.photoName)};b.onclick=open;b.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){open(e)}}});
  groupList.innerHTML=groups.join('')||'<div class="empty">Aún no perteneces a grupos.</div>';
 },err=>{
  console.error('Error cargando conversaciones:',err);
  const msg=err.code==='permission-denied'?'Firebase bloqueó la lectura de conversations. Revisa las reglas de Firestore para miembros.':(err.message||'Error desconocido');
  privateList.innerHTML=`<div class="empty">No se pudieron cargar los chats: ${esc(msg)}</div>`;
  groupList.innerHTML=`<div class="empty">No se pudieron cargar los grupos: ${esc(msg)}</div>`;
 });
 stopListeners.push(stopConversations);

 const reqBox=$('friendRequestList');
 if(reqBox){
  const stopRequests=onSnapshot(query(collection(db,'friendRequests'),where('toUid','==',currentUser.uid),where('status','==','pending')),snap=>{
   reqBox.innerHTML=snap.empty?'<p class="muted small">No tienes solicitudes pendientes.</p>':snap.docs.map(d=>`<div class="list-item request-result"><div class="request-result-user"><strong>${esc(d.data().fromName||'Usuario')}</strong><small class="muted">Quiere agregarte a sus contactos</small></div><div class="request-result-actions"><button class="btn secondary" data-accept-friend="${d.id}">Aceptar</button><button class="btn ghost" data-reject-friend="${d.id}">Rechazar</button></div></div>`).join('');
   reqBox.querySelectorAll('[data-accept-friend]').forEach(b=>b.onclick=async()=>{
    b.disabled=true;try{const r=doc(db,'friendRequests',b.dataset.acceptFriend),snap=await getDoc(r);if(!snap.exists())return;const x=snap.data();await updateDoc(r,{status:'accepted',respondedAt:serverTimestamp()});await setDoc(doc(db,'friendships',pairKey(x.fromUid,x.toUid)),{members:[x.fromUid,x.toUid],createdAt:serverTimestamp()});try{await addDoc(collection(db,'notifications'),{uid:x.fromUid,title:'Solicitud aceptada',body:(userData.displayName||'Un usuario')+' aceptó tu solicitud.',type:'friend_accepted',createdAt:serverTimestamp(),read:false})}catch(notifyErr){console.warn('No se pudo crear la notificación de aceptación:',notifyErr)}toast('Ahora ya pueden conversar.')}catch(e){b.disabled=false;toast('No se pudo aceptar: '+e.message)}
   });
   reqBox.querySelectorAll('[data-reject-friend]').forEach(b=>b.onclick=async()=>{try{await updateDoc(doc(db,'friendRequests',b.dataset.rejectFriend),{status:'rejected',respondedAt:serverTimestamp()});toast('Solicitud rechazada.')}catch(e){toast('No se pudo rechazar: '+e.message)}});
  },err=>{console.error('Error cargando solicitudes:',err);reqBox.innerHTML=`<p class="muted small">No se pudieron cargar las solicitudes: ${esc(err.message)}</p>`});
  stopListeners.push(stopRequests);
 }

 async function renderPeople(target,docs,emptyText){
  if(!target)return;
  if(!docs.length){target.innerHTML=`<p class="muted small">${esc(emptyText)}</p>`;return}
  const cards=await Promise.all(docs.map(async d=>{
   const x=d.data(),uid=d.id,name=x.displayName||'Miembro de LUMINA',photo=x.photoURL||'';
   let friend=false,request=null;
   try{friend=await areFriends(uid)}catch(e){console.warn('No se pudo consultar amistad',e)}
   if(!friend){try{const [outgoing,incoming]=await Promise.all([getDocs(query(collection(db,'friendRequests'),where('fromUid','==',currentUser.uid),where('toUid','==',uid))),getDocs(query(collection(db,'friendRequests'),where('fromUid','==',uid),where('toUid','==',currentUser.uid)))]);request=outgoing.docs[0]?.data()||incoming.docs[0]?.data()||null}catch(e){console.warn('No se pudo consultar solicitud',e)}}
   const sameGroup=!!churchId()&&x.churchId===churchId();
   const relationship=friend?'Ya es tu contacto':request?.status==='pending'?(request.fromUid===currentUser.uid?'Solicitud enviada':'Te envió una solicitud'):'';
   const avatar=photo?`<img src="${esc(photo)}" alt="Foto de ${esc(name)}">`:esc(name.slice(0,1).toUpperCase());
   const addButton=friend?'<button type="button" class="btn secondary" disabled>Contacto</button>':request?.status==='pending'?'<button type="button" class="btn secondary" disabled>Pendiente</button>':`<button type="button" class="btn secondary" data-add-friend="${esc(uid)}">Enviar solicitud</button>`;
   return `<div class="list-item person-search-result"><span class="person-search-avatar">${avatar}</span><div class="person-search-info"><strong>${esc(name)}</strong>${sameGroup?'<small class="person-group-label">Pertenece a mi grupo</small>':relationship?`<small class="muted">${esc(relationship)}</small>`:''}</div><div class="person-search-actions"><a class="btn ghost" href="perfil-publico.html?uid=${encodeURIComponent(uid)}">Ver perfil</a>${addButton}</div></div>`;
  }));
  target.innerHTML=cards.join('');
  target.querySelectorAll('[data-add-friend]').forEach(b=>b.onclick=async()=>{b.disabled=true;await sendFriendRequest(b.dataset.addFriend);b.textContent='Solicitud enviada'});
 }
 const search=$('userSearch'),results=$('userResults');let searchTimer=null,searchSequence=0;
 async function runSearch(){
  const term=(search?.value||'').trim().toLowerCase();const seq=++searchSequence;
  if(!results)return;
  if(term.length<2){results.innerHTML='<p class="muted small">Escribe al menos dos caracteres para buscar.</p>';return}
  results.innerHTML='<p class="muted small">Buscando en LUMINA…</p>';
  try{
   let found=[];
   if(term.includes('@')){
    const emailSnap=await getDoc(doc(db,'emailDirectory',encodeURIComponent(term)));
    if(emailSnap.exists()&&emailSnap.data().uid!==currentUser.uid){const p=await safeProfile(emailSnap.data().uid);if(p&&(p.discoverable===true||p.churchId===churchId()))found=[{id:emailSnap.data().uid,data:()=>p}]}
   }else{
    const people=await getDocs(query(collection(db,'publicProfiles'),where('discoverable','==',true)));
    found=people.docs.filter(d=>d.id!==currentUser.uid&&(d.data().displayNameLower||d.data().displayName||'').toLowerCase().includes(term));
   }
   if(seq!==searchSequence)return;
   await renderPeople(results,found,'No encontramos personas con ese nombre o correo. Solo aparecen perfiles que permiten ser descubiertos.');
  }catch(e){if(seq!==searchSequence)return;console.error('Error buscando personas:',e);results.innerHTML=`<p class="muted small">No se pudo buscar: ${esc(e.message)}. Revisa las reglas de publicProfiles y emailDirectory.</p>`}
 }
 if(search)search.oninput=()=>{clearTimeout(searchTimer);searchTimer=setTimeout(runSearch,280)};
 const randomBtn=$('discoverPeopleBtn');
 if(randomBtn)randomBtn.onclick=async()=>{
  const box=$('discoverPeopleResults');if(!box)return;
  box.innerHTML='<p class="muted small">Descubriendo personas…</p>';
  try{
   const snap=await getDocs(query(collection(db,'publicProfiles'),where('discoverable','==',true)));
   const pool=snap.docs.filter(d=>d.id!==currentUser.uid).sort(()=>Math.random()-.5).slice(0,10);
   await renderPeople(box,pool,'Por ahora no hay personas disponibles para descubrir.');
  }catch(e){console.error('Error descubriendo personas:',e);box.innerHTML=`<p class="muted small">No se pudieron descubrir personas: ${esc(e.message)}. Revisa las reglas de publicProfiles.</p>`}
 };
 const groupBtn=$('newGroupBtn');
 if(groupBtn)groupBtn.onclick=async()=>{
  const dlg=$('groupDialog'),box=$('groupMembers');box.innerHTML='<div class="empty">Cargando tus contactos…</div>';dlg.showModal();
  try{
   const fs=await getDocs(query(collection(db,'friendships'),where('members','array-contains',currentUser.uid)));
   const ids=fs.docs.map(d=>d.data().members.find(u=>u!==currentUser.uid));
   const users=await Promise.all(ids.map(uid=>safeProfile(uid)));
   box.innerHTML=users.map((p,i)=>p?`<label class="list-item row"><input type="checkbox" value="${esc(ids[i])}"><span>${esc(p.displayName||'Contacto')}</span></label>`:'').join('')||'<p class="muted">Primero agrega contactos aceptando solicitudes.</p>';
  }catch(e){box.textContent='No se pudieron cargar los contactos: '+e.message}
 };
 const createGroup=$('createGroupBtn');
 if(createGroup)createGroup.onclick=async()=>{
  const title=$('groupName').value.trim(),chosen=[...$('groupMembers').querySelectorAll('input:checked')].map(x=>x.value);
  if(!title)return toast('Escribe el nombre del grupo.');
  if(chosen.length<1)return toast('Selecciona al menos a un contacto.');
  try{const members=[currentUser.uid,...chosen],unreadCount=Object.fromEntries(members.map(uid=>[uid,0]));const ref=await addDoc(collection(db,'conversations'),{type:'group',title,churchId:churchId()||null,members,unreadCount,createdBy:currentUser.uid,createdAt:serverTimestamp(),updatedAt:serverTimestamp(),lastMessage:'Grupo creado'});$('groupDialog').close();location.href='chat.html?id='+ref.id}
  catch(e){toast('No se pudo crear el grupo: '+e.message)}
 };
}
function showProfilePhoto(url,name='Foto de perfil'){if(!url)return toast('Esta persona todavía no tiene foto de perfil.');let dlg=$('profilePhotoViewer');if(dlg)dlg.remove();dlg=document.createElement('dialog');dlg.id='profilePhotoViewer';dlg.className='profile-photo-viewer';dlg.innerHTML=`<button type="button" class="profile-photo-close" aria-label="Cerrar">×</button><img src="${esc(url)}" alt="${esc(name)}"><p>${esc(name)}</p>`;document.body.append(dlg);dlg.querySelector('button').onclick=()=>dlg.close();dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close()});dlg.addEventListener('close',()=>dlg.remove(),{once:true});dlg.showModal()}
async function chatPage(){
 const id=new URLSearchParams(location.search).get('id');if(!id)return;
 mountPrivateLuminaChat({mountId:'privateChatMount',title:'',messagesId:'messages',replyPreviewId:'replyComposerPreview',formId:'messageForm',inputId:'messageText',placeholder:'Escribe un mensaje...',showHeading:false});
 const ref=doc(db,'conversations',id),s=await getDoc(ref);if(!s.exists()||!s.data().members?.includes(currentUser.uid))return $('messages').textContent='No tienes acceso a esta conversación.';
 try{await updateDoc(ref,{unreadCount:{...(s.data().unreadCount||{}),[currentUser.uid]:0}})}catch(e){console.warn(e)}
 const x=s.data(),members=x.members||[],others=members.filter(m=>m!==currentUser.uid);$('chatTitle').textContent=x.type==='help'?'Acompañamiento':x.type==='group'?(x.title||'Grupo'):'Chat privado';const names=await Promise.all(others.map(async uid=>{const u=await getDoc(doc(db,'publicProfiles',uid));return u.exists()?`${u.data().displayName||'Miembro'}${u.data().handle?' · @'+u.data().handle:''}`:'Miembro'}));$('chatSubtitle').textContent=names.join(', ');let chatProfile=null;let stopChatPresence=null;if(others.length){const firstProfile=await getDoc(doc(db,'publicProfiles',others[0]));const avatar=$('chatAvatar');chatProfile=firstProfile.exists()?firstProfile.data():{};if(avatar){avatar.innerHTML=chatProfile.photoURL?`<img src="${esc(chatProfile.photoURL)}" alt="Foto de perfil">`:esc((chatProfile.displayName||'U').slice(0,1).toUpperCase());avatar.classList.add('chat-avatar-clickable');avatar.setAttribute('role','button');avatar.setAttribute('tabindex','0');avatar.setAttribute('aria-label','Ver foto de perfil');const openPhoto=()=>showProfilePhoto(chatProfile.photoURL,chatProfile.displayName||'Foto de perfil');avatar.onclick=openPhoto;avatar.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openPhoto()}}}if(x.type!=='group'){let status=$('chatPresenceStatus');if(!status){status=document.createElement('small');status.id='chatPresenceStatus';status.className='chat-presence-status';$('chatSubtitle').after(status)}const drawStatus=p=>{const date=p?.lastActiveAt?.toDate?.();const active=!!date&&Date.now()-date.getTime()<120000;status.textContent=active?'Activo ahora':date?'Últ. vez '+date.toLocaleString('es-MX',{dateStyle:'medium',timeStyle:'short'}):'Actividad no disponible';status.classList.toggle('is-active',active)};drawStatus(chatProfile);const statusClock=setInterval(()=>drawStatus(chatProfile),15000);stopListeners.push(()=>clearInterval(statusClock));stopChatPresence=onSnapshot(doc(db,'publicProfiles',others[0]),snap=>{chatProfile=snap.exists()?snap.data():{};drawStatus(chatProfile);const avatar=$('chatAvatar');if(avatar){avatar.innerHTML=chatProfile.photoURL?`<img src="${esc(chatProfile.photoURL)}" alt="Foto de perfil">`:esc((chatProfile.displayName||'U').slice(0,1).toUpperCase())}},err=>console.warn('Presencia del contacto:',err));stopListeners.push(stopChatPresence)}}
 const messagesHost=$('messages');if(messagesHost&&!$('chatLatestBtn'))messagesHost.insertAdjacentHTML('afterend','<button type="button" id="chatLatestBtn" class="chat-latest-btn hidden" aria-label="Ir a mensajes nuevos">↓ Mensajes nuevos</button>');
 const messageForm=$('messageForm'),messageInput=$('messageText');
 if(messageForm&&!$('typingIndicator'))messageForm.insertAdjacentHTML('beforebegin','<div id="typingIndicator" class="typing-indicator hidden" aria-live="polite"><span class="typing-label"></span><span class="typing-dots"><i></i><i></i><i></i></span></div>');
 let typingTimer=null,lastTypingWrite=0,typingActive=false;
 const myTypingRef=doc(db,'conversations',id,'typing',currentUser.uid);
 async function setMyTyping(active){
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
 const mq=query(collection(db,'conversations',id,'messages'),orderBy('createdAt','asc'));let firstMessageRender=true,knownMessageIds=new Set(),chatWasNearBottom=true;const nearChatBottom=()=>document.documentElement.scrollHeight-window.scrollY-window.innerHeight<190;const goChatLatest=()=>{window.scrollTo({top:document.documentElement.scrollHeight,behavior:'smooth'});$('chatLatestBtn')?.classList.add('hidden')};$('chatLatestBtn')?.addEventListener('click',goChatLatest);window.addEventListener('scroll',()=>{if(nearChatBottom())$('chatLatestBtn')?.classList.add('hidden')},{passive:true});
 onSnapshot(mq,async snap=>{
  chatWasNearBottom=nearChatBottom();const docs=snap.docs;const newMessageIds=docs.map(d=>d.id);const addedMessageCount=newMessageIds.filter(mid=>!knownMessageIds.has(mid)).length;
  const firstUnread=docs.findIndex(d=>d.data().uid!==currentUser.uid&&!(d.data().readBy||[]).includes(currentUser.uid));
  $('messages').innerHTML=docs.map((d,i)=>{
   const m=d.data(),mine=m.uid===currentUser.uid;
   const read=Array.isArray(m.readBy)&&others.every(uid=>m.readBy.includes(uid));
   const delivered=Array.isArray(m.deliveredBy)&&others.every(uid=>m.deliveredBy.includes(uid));
   const replyHTML=m.replyTo?`<div class="message-reply-preview" data-jump-message="${esc(m.replyTo)}"><b>${esc(m.replyToName||'Mensaje')}</b><span>${esc(m.replyToText||'')}</span></div>`:'';
   return `${i===firstUnread?'<div class="new-messages-divider"><span>Mensajes nuevos</span></div>':''}${renderPrivateLuminaChatMessage({id:d.id,authorName:m.authorName||'Miembro',showAuthor:x.type==='group',time:ts(m.createdAt),text:m.text||'',mine,reactionsId:`message-reactions-${d.id}`,replyHTML,receiptHTML:mine?`<small class="receipt ${read?'read':delivered?'delivered':''}">${read?'✓✓':delivered?'✓':'·'}</small>`:'',editedHTML:m.editedAt?'<small class="comment-edited">Mensaje editado</small>':''})}`;
  }).join('');
  knownMessageIds=new Set(newMessageIds);if(firstMessageRender){requestAnimationFrame(goChatLatest);firstMessageRender=false}else if(addedMessageCount>0){if(chatWasNearBottom)requestAnimationFrame(goChatLatest);else{const latest=$('chatLatestBtn');if(latest){latest.textContent=`↓ ${addedMessageCount} mensaje${addedMessageCount===1?'':'s'} nuevo${addedMessageCount===1?'':'s'}`;latest.classList.remove('hidden')}}}
  docs.forEach(d=>{
   const host=$('message-reactions-'+d.id);
   if(host){
    const mine=d.data().uid===currentUser.uid;
    const actionsHTML=mine?`<span class="comment-inline-actions"><button type="button" class="comment-icon-action edit" data-edit-message="${d.id}" aria-label="Editar mensaje" title="Editar mensaje"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg></button><button type="button" class="comment-icon-action delete" data-delete-message="${d.id}" aria-label="Eliminar mensaje" title="Eliminar mensaje"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6"/></svg></button></span>`:'';
    attachReactionBar(host,['conversations',id,'messages',d.id],{...d.data(),actionsHTML});
   }
  });
  const messages=$('messages');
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
    if(target){const top=target.getBoundingClientRect().top+window.scrollY-105;window.scrollTo({top:Math.max(0,top),behavior:'smooth'});target.classList.remove('message-reference-highlight');void target.offsetWidth;target.classList.add('message-reference-highlight');setTimeout(()=>target.classList.remove('message-reference-highlight'),1450)}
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
 $('messageForm').onsubmit=async e=>{e.preventDefault();const input=$('messageText'),text=input.value.trim();if(!text)return;clearTimeout(typingTimer);if(typingActive)await setMyTyping(false);input.disabled=true;try{const unread={...(x.unreadCount||{})};others.forEach(uid=>unread[uid]=(Number(unread[uid])||0)+1);unread[currentUser.uid]=0;const payload={uid:currentUser.uid,authorName:userData.displayName,text,readBy:[currentUser.uid],deliveredBy:[currentUser.uid],createdAt:serverTimestamp()};if(input.dataset.replyTo){payload.replyTo=input.dataset.replyTo;payload.replyToName=input.dataset.replyName;payload.replyToText=input.dataset.replyText}const msgRef=await addDoc(collection(db,'conversations',id,'messages'),payload);await updateDoc(ref,{lastMessage:text,updatedAt:serverTimestamp(),unreadCount:unread});x.unreadCount=unread;const results=await Promise.allSettled(others.map(uid=>addDoc(collection(db,'notifications'),{uid,title:'Nuevo mensaje',body:(userData.displayName||'Un miembro')+': '+text.slice(0,120),conversationId:id,messageId:msgRef.id,type:'message',createdAt:serverTimestamp(),read:false})));if(results.some(r=>r.status==='rejected'))toast('Mensaje enviado, pero alguna notificación no pudo guardarse. Revisa las reglas de notifications.');input.value='';clearReply()}catch(err){toast('No se pudo enviar: '+err.message)}finally{input.disabled=false}};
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
