import {auth,db} from './firebase.js';
import {onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {collection,query,where,orderBy,getDocs,addDoc,updateDoc,doc,serverTimestamp} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
let user=null,profile=null;
onAuthStateChanged(auth,async u=>{user=u;if(!u)return;try{const {getDoc}=await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js');const s=await getDoc(doc(db,'users',u.uid));profile=s.exists()?s.data():{displayName:u.displayName||'Miembro'};}catch(e){console.error(e)}});
window.addEventListener('message',async e=>{
 if(e.origin!==location.origin||e.data?.type!=='LUMINA_SHARE_VERSE')return;
 if(!user){await window.luminaAlert('Inicia sesión en LUMINA para compartir en un chat.');return;}
 try{
  const s=await getDocs(query(collection(db,'conversations'),where('members','array-contains',user.uid),orderBy('updatedAt','desc')));
  if(s.empty){await window.luminaAlert('Primero inicia una conversación o crea un grupo.');return;}
  const options=s.docs.map((d,i)=>`${i+1}. ${d.data().type==='group'?(d.data().name||'Chat grupal'):d.data().type==='help'?'Acompañamiento':'Chat privado'}`).join('\n');
  const answer=await window.luminaPrompt('Escribe el número del chat al que deseas enviar el versículo:\n'+options,{title:'Compartir versículo',placeholder:'Número del chat'});if(answer===null)return;const chosen=s.docs[Number(answer)-1];if(!chosen){await window.luminaAlert('El número de chat no es válido.');return;}
  const text=String(e.data.text||'');await addDoc(collection(db,'conversations',chosen.id,'messages'),{uid:user.uid,authorName:profile?.displayName||user.displayName||'Miembro',text,createdAt:serverTimestamp()});await updateDoc(doc(db,'conversations',chosen.id),{lastMessage:text,updatedAt:serverTimestamp()});await window.luminaAlert('Versículo compartido.','Listo');
 }catch(err){console.error(err);await window.luminaAlert('No se pudo compartir: '+err.message,'No se pudo compartir')}
});
