import './navigation-shell.js';
import {auth,db} from './firebase.js';
import {onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {doc,getDoc,setDoc,updateDoc,addDoc,collection,query,where,getDocs,serverTimestamp} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
const box=document.getElementById('publicProfileContent');
const toast=msg=>{const el=document.getElementById('toast');if(!el)return;el.textContent=msg;el.classList.remove('hidden');setTimeout(()=>el.classList.add('hidden'),3000)};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pair=(a,b)=>[a,b].sort().join('__');
onAuthStateChanged(auth,async user=>{
 if(!user){location.href='auth.html';return}
 const uid=new URLSearchParams(location.search).get('uid');
 if(!uid){box.textContent='No se indicó qué perfil deseas ver.';return}
 if(uid===user.uid){location.replace('perfil.html');return}
 box.innerHTML='<p class="muted">Cargando perfil…</p>';
 try{
  const snap=await getDoc(doc(db,'publicProfiles',uid));
  if(!snap.exists()){box.innerHTML='<div class="empty">Este perfil no está disponible. Puede que la persona aún no haya creado su perfil o que no tengas permiso para verlo.</div>';return}
  const p=snap.data();
  const key=pair(user.uid,uid);
  const [friendSnap,requestSnap,ownUserSnap]=await Promise.all([getDoc(doc(db,'friendships',key)),getDoc(doc(db,'friendRequests',key)),getDoc(doc(db,'users',user.uid))]);
  const isFriend=friendSnap.exists();
  const req=requestSnap.exists()?requestSnap.data():null;
  const ownChurch=ownUserSnap.exists()?ownUserSnap.data().churchId:null;
  const sameChurch=!!ownChurch&&ownChurch===p.churchId;
  const canSee=!p.discoverable&&!isFriend&&!sameChurch;
  if(canSee){box.innerHTML='<div class="empty">Este perfil no está disponible para ti.</div>';return}
  let action='';
  if(isFriend){
   action='<button class="btn full" id="openPrivateChat">Chatear</button>';
  }else if(req?.status==='pending'&&req.fromUid===user.uid){action='<button class="btn secondary full" disabled>Solicitud enviada · Pendiente</button>'}
  else if(req?.status==='pending'&&req.toUid===user.uid){action='<p class="muted small">Esta persona te envió una solicitud. Puedes responderla desde tu perfil.</p><a class="btn full" href="perfil.html">Ver solicitudes</a>'}
  else{action='<button class="btn full" id="publicSendRequest">Enviar solicitud de amistad</button>'}
  const name=p.displayName||'Miembro de LUMINA';
  box.innerHTML=`<div class="public-profile-avatar">${p.photoURL?`<img src="${esc(p.photoURL)}" alt="Foto de ${esc(name)}">`:esc(name.slice(0,1).toUpperCase())}</div><h1 class="public-profile-name">${esc(name)}</h1>${p.handle?`<p class="muted">@${esc(p.handle)}</p>`:''}<div class="public-profile-details">${p.bio?`<p>${esc(p.bio)}</p>`:'<p class="muted">Miembro de la comunidad LUMINA.</p>'}${p.churchName?`<p><strong>Iglesia:</strong> ${esc(p.churchName)}</p>`:''}<p class="muted small">${isFriend?'Ya son amigos':sameChurch?'Miembro de tu iglesia':'Perfil de LUMINA'}</p></div><div class="public-profile-actions">${action}<a class="btn ghost full" href="perfil.html">Volver a mi perfil</a></div>`;
  document.getElementById('openPrivateChat')?.addEventListener('click',async e=>{
   const button=e.currentTarget;button.disabled=true;button.textContent='Abriendo chat…';
   try{
    const qs=await getDocs(query(collection(db,'conversations'),where('members','array-contains',user.uid)));
    const existing=qs.docs.filter(d=>d.data().type!=='group'&&(d.data().members||[]).includes(uid)).sort((a,b)=>{
     const ah=a.data().type==='help'?1:0,bh=b.data().type==='help'?1:0;
     return bh-ah||(b.data().updatedAt?.toMillis?.()||0)-(a.data().updatedAt?.toMillis?.()||0);
    })[0];
    let conversationId=existing?.id;
    if(!conversationId){
     const created=await addDoc(collection(db,'conversations'),{
      type:'private',members:[user.uid,uid],churchId:ownChurch||p.churchId||null,
      unreadCount:{[user.uid]:0,[uid]:0},createdAt:serverTimestamp(),updatedAt:serverTimestamp()
     });
     conversationId=created.id;
    }
    location.href='chat.html?id='+encodeURIComponent(conversationId);
   }catch(err){
    console.error('No se pudo abrir el chat privado:',err);
    toast('No se pudo abrir el chat. Verifica las reglas de conversations y que la amistad esté aceptada.');
    button.disabled=false;button.textContent='Chatear';
   }
  });
  document.getElementById('publicSendRequest')?.addEventListener('click',async e=>{
   const b=e.currentTarget;b.disabled=true;b.textContent='Enviando…';
   try{
    const requestRef=doc(db,'friendRequests',key);
    const currentRequest=await getDoc(requestRef);
    const requestData={fromUid:user.uid,toUid:uid,fromName:user.displayName||'Usuario',status:'pending',createdAt:serverTimestamp()};
    if(currentRequest.exists()){
     const old=currentRequest.data();
     if(old.status==='pending'&&old.fromUid===user.uid){b.textContent='Solicitud enviada · Pendiente';return}
     if(old.status==='pending'&&old.toUid===user.uid){toast('Esta persona ya te envió una solicitud. Revísala desde tu perfil.');b.disabled=false;b.textContent='Responder solicitud';return}
     if(old.status==='rejected'&&old.fromUid===user.uid){
      await updateDoc(requestRef,{status:'pending',createdAt:serverTimestamp(),fromName:requestData.fromName});
     }else{
      toast('Ya existe una solicitud entre ustedes.');b.disabled=false;b.textContent='Enviar solicitud de amistad';return;
     }
    }else{
     await setDoc(requestRef,requestData);
    }
    b.textContent='Solicitud enviada · Pendiente';
    toast('Solicitud enviada.');
    try{
     await addDoc(collection(db,'notifications'),{uid,title:'Solicitud de amistad',body:(user.displayName||'Una persona')+' quiere agregarte a sus amigos.',type:'friend_request',requestId:key,requesterUid:user.uid,createdAt:serverTimestamp(),read:false});
    }catch(notificationError){
     console.warn('La solicitud se guardó, pero no se pudo crear la notificación:',notificationError);
     toast('Solicitud enviada. La notificación no pudo generarse.');
    }
   }catch(err){
    console.error('Error al enviar solicitud de amistad:',err);
    toast(err?.code==='permission-denied'?'Firebase rechazó la escritura de friendRequests. Revisa la regla publicada para esta colección.':'No se pudo enviar la solicitud: '+(err?.message||'Error desconocido'));
    b.disabled=false;b.textContent='Enviar solicitud de amistad';
   }
  });
 }catch(err){console.error('Error al cargar perfil público:',err);box.innerHTML='<div class="empty">No se pudo cargar el perfil. Verifica las reglas de publicProfiles y que la persona tenga acceso de descubrimiento o pertenezca a tu iglesia.</div>'}
});
