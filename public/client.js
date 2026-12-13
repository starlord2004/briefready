import {decodeOffer,summaryText,readResponse,authenticate,liveReturn} from './handoff.js';
const $=id=>document.getElementById(id);
const node=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;return el;};
const status=text=>{$('client-status').textContent=text;};
function open(offer){
  $('client-form').hidden=false;
  status('Choose a response for each change. The project owner will review your decisions before updating the brief.');
  const project=$('client-project');
  project.append(node('h2',offer.title));
  if(offer.scope.length)project.append(node('p','Current deliverables · '+offer.scope.join(', ')));
  const fields=offer.items.map((item,index)=>{
    const row=node('fieldset','');
    row.append(node('legend',(index+1)+'. '+item.label));
    if(item.before)row.append(node('p','Previously agreed · '+item.before));
    if(item.completed)row.append(node('strong','This work is already complete.'));
    if(item.open)row.append(node('p','This point needs clarification. Describe your decision below or decline it.'));
    const options=item.open?['Request edits','Decline']:['Approve','Decline','Request edits'];
    const list=node('div','');list.className='actions';
    for(const option of options){
      const label=node('label',''),box=node('input','');
      box.type='radio';box.name='vote'+index;box.value=option;box.required=true;
      label.append(box,option);list.append(label);
    }
    row.append(list);$('client-items').append(row);
    return row;
  });
  const form=$('client-form');
  const code=node('input','');
  if(offer.codeHash){
    const label=node('label','Review code sent separately by the project owner');
    code.type='password';code.autocomplete='off';code.required=true;
    label.append(code);$('finish-review').before(label);
    code.oninput=()=>code.setCustomValidity('');
  }
  const token=location.hash.split('&preview=')[1];
  let cancelLive;
  if(location.protocol!=='file:' && window.isSecureContext && window.RTCPeerConnection){
    const send=node('button','Send live');
    send.type='button';
    const hint=node('p','Ask the owner to select Receive live first. PeerJS connects the browsers and may expose network addresses to each other.');
    hint.setAttribute('aria-live','polite');
    $('client-summary').after(hint);
    $('copy-response').before(send);
    send.onclick=()=>{
      if(cancelLive){cancelLive();return;}
      hint.textContent='Connecting to the workspace…';send.textContent='Cancel transfer';
      const stop=liveReturn(offer,$('return-text').value,null,(message,done)=>{
        hint.textContent=message;
        if(done){cancelLive=null;send.textContent='Send live';}
      });
      cancelLive=()=>{stop();send.textContent='Send live';hint.textContent='Transfer stopped. Check with the owner before retrying.';cancelLive=null;};
    };
    window.addEventListener('pagehide',()=>cancelLive?.());
    $('edit-response').addEventListener('click',()=>{cancelLive?.();hint.textContent='Ask the owner to select Receive live before sending.';});
  }
  if(token && /^[a-f0-9-]{36}$/.test(token) && typeof BroadcastChannel==='function'){
    const bus=new BroadcastChannel('briefready:'+offer.id+':'+token);
    const send=node('button','Return to workspace tab');
    send.className='primary';
    send.type='button';
    const hint=$('client-result').querySelector('p');
    hint.textContent='Send the response to the original tab in this browser, or copy it for another device.';
    $('copy-response').before(send);
    let timer;
    send.onclick=()=>{
      clearTimeout(timer);
      send.disabled=true;
      hint.textContent='Waiting for the workspace tab…';
      bus.postMessage($('return-text').value);
      timer=setTimeout(()=>{
        hint.textContent='The original tab did not respond. Copy the response or use the file instead.';
        send.disabled=false;
      },3500);
    };
    bus.onmessage=({data})=>{
      if(!data?.received)return;
      clearTimeout(timer);
      hint.textContent='Response received. Switch to the workspace tab and select Check response. The scope has not changed yet.';
      send.disabled=false;
    };
  }
  const storageKey='briefready.client.v1.'+offer.id;
  function remember(data){
    try{sessionStorage.setItem(storageKey,JSON.stringify({offer,...data}));}
    catch{status('Tab storage unavailable. Keep this page open until you return the response.');}
  }
  const votes=()=>fields.map(row=>row.querySelector(':checked')?.value||'');
  function present(response){
    $('return-text').value=JSON.stringify({offer,...response});
    $('client-summary').textContent=summaryText(offer,response);
    form.hidden=true;$('client-result').hidden=false;status('');
    $('client-result').querySelector('h2').focus();
  }
  let editVersion=0;
  form.oninput=event=>{
    editVersion++;
    if(event && event.target!==code && event.target!==$('confirm-decisions'))$('confirm-decisions').checked=false;
    $('reviewer').setCustomValidity('');$('feedback').setCustomValidity('');
    $('feedback').required=fields.some(row=>row.querySelector(':checked')?.value==='Request edits');
    remember({name:$('reviewer').value,comment:$('feedback').value,votes:votes()});
  };
  try{
    const saved=sessionStorage.getItem(storageKey);
    const draft=JSON.parse(saved);
    if(draft && JSON.stringify(draft.offer)===JSON.stringify(offer)){
      if(!Array.isArray(draft.votes) || draft.votes.length!==fields.length || typeof draft.name!=='string' || typeof draft.comment!=='string')throw Error();
      $('reviewer').value=draft.name;$('feedback').value=draft.comment;
      fields.forEach((row,i)=>{
        for(const input of row.querySelectorAll('input'))input.checked=input.value===draft.votes[i];
      });
      $('feedback').required=draft.votes.includes('Request edits');
      if(draft.at)present({...readResponse(saved,offer),proof:draft.proof});
    }
  }catch{status('Could not restore the response. Please check all choices.');}
  form.onsubmit=async event=>{
    event.preventDefault();
    if(form.hidden || $('finish-review').disabled)return;
    const name=$('reviewer').value.trim(),comment=$('feedback').value.trim();
    if(!name || ($('feedback').required&&!comment)){
      const field=$(name?'feedback':'reviewer');
      field.setCustomValidity(name?'Describe the edits you want.':'Enter your name or initials.');field.reportValidity();return;
    }
    const response={name,at:new Date().toISOString(),comment,votes:votes()};
    if(offer.codeHash){
      const version=editVersion;
      $('finish-review').disabled=true;
      try{response.proof=await authenticate(offer,response,code.value);}
      catch(error){if(version===editVersion){code.setCustomValidity(error.message);code.reportValidity();}return;}
      finally{$('finish-review').disabled=false;}
      if(version!==editVersion){status('Your answers changed. Check them and prepare the response again.');return;}
      code.value='';
    }
    present(response);remember(response);
  };
  $('edit-response').onclick=()=>{form.hidden=false;$('client-result').hidden=true;$('confirm-decisions').checked=false;status('Review your choices and confirm again.');form.oninput();window.scrollTo(0,0);};
  $('copy-response').onclick=async()=>{
    try{await navigator.clipboard.writeText($('return-text').value);status('Copied. Send the response back to the project owner.');}
    catch{$('return-text').closest('details').open=true;$('return-text').select();status('Copy the selected text or download the file.');}
  };
  $('download-response').onclick=()=>{
    const a=node('a','');a.href=URL.createObjectURL(new Blob([$('return-text').value],{type:'application/json'}));
    a.download='BriefReady-response-'+offer.id.slice(0,8)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  };
}
try{open(decodeOffer(location.hash));}catch{status('This review link is incomplete. Ask the project owner for the entire link, including the part after #.');}
window.addEventListener('hashchange',()=>location.reload());
