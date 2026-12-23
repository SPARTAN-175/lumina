// LUMINA Private/Group Chat — independent copy of the established conversation renderer.
// This module is exclusive to private and group chats; publication/reflection pages do not import it.
export function mountLuminaChat({mountId, title='Conversación', messagesId, replyPreviewId, formId, inputId, placeholder='Escribe un mensaje...', showLatest=false, showHeading=true}={}){
 const mount=document.getElementById(mountId);if(!mount)throw new Error(`No existe el punto de montaje ${mountId}`);
 mount.innerHTML=`<section class="card publication-conversation publication-chat-area lumina-chat-container private-group-conversation">
  ${showHeading?`<div class="row between lumina-chat-heading"><h2>${title}</h2>${showLatest?`<button type="button" class="btn secondary hidden" id="latestCommentsBtn">↓ Mensaje más reciente</button>`:''}</div>`:''}
  <div id="${messagesId}" class="list lumina-chat-messages"></div>
  <div id="${replyPreviewId}" class="message-reply-composer hidden"></div>
  <form id="${formId}" class="chat-compose"><textarea id="${inputId}" rows="1" data-lumina-autogrow="true" placeholder="${placeholder}"></textarea><button class="btn send-message-btn" aria-label="Enviar mensaje" title="Enviar mensaje">➤</button></form>
 </section>`;
 const input=document.getElementById(inputId);
 const resize=()=>{if(!input)return;input.style.height='auto';const styles=getComputedStyle(input);const line=parseFloat(styles.lineHeight)||22;const max=line*10+parseFloat(styles.paddingTop||0)+parseFloat(styles.paddingBottom||0)+2;const next=Math.min(input.scrollHeight,max);input.style.height=next+'px';input.style.overflowY=input.scrollHeight>max+1?'auto':'hidden';};
 if(input){input.addEventListener('input',resize);input.addEventListener('focus',resize);input.form?.addEventListener('submit',()=>requestAnimationFrame(resize));resize();}
 return {container:mount.querySelector('.lumina-chat-container'),messages:document.getElementById(messagesId),replyPreview:document.getElementById(replyPreviewId),form:document.getElementById(formId),input};
}
export function renderLuminaChatMessage({id,authorName='Miembro',showAuthor=true,time='',text='',mine=false,reactionsId='',replyHTML='',receiptHTML='',editedHTML='',extraHTML='',attributes='' }={}){
 return `<article class="comment-row ${mine?'mine':''}" data-message="${id}" data-mine="${mine}" ${attributes}><div class="comment-body">${replyHTML}<div class="comment-heading">${showAuthor?`<strong>${escapeLumina(authorName)}</strong>`:''}<time>${time}</time></div><p class="comment-text">${escapeLumina(text)}</p>${receiptHTML}${editedHTML}${extraHTML}<div class="comment-reactions message-reactions" id="${reactionsId}"></div></div></article>`;
}
export function renderLuminaChatDateDivider(label){return `<div class="comment-date-divider"><span>${escapeLumina(label)}</span></div>`}
function escapeLumina(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
