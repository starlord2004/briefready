import {calculate,totals} from './order.js';
// Share only a previewable list of scope decisions. No profile, notes or raw ledger.
function validText(value,limit=12000){
  return typeof value==='string' && value.trim().length>0 && value.length<=limit;
}
export function reviewLink(offer){
  const url=new URL('client.html',location.href);
  const data=new TextEncoder().encode(JSON.stringify(offer));
  if(data.length>12000)throw Error('This review is too large for a link. Split the reply into smaller requests.');
  url.hash='review='+btoa(String.fromCharCode(...data)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  return url.href;
}
export function decodeOffer(hash){
  hash=hash.split('&preview=')[0];
  if(!hash.startsWith('#review=')||hash.length>16100)throw Error();
  const bytes=Uint8Array.from(atob(hash.slice(8).replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
  const offer=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  if(offer.version!==1 || !/^[a-f0-9]{32}$/.test(offer.id) || !validText(offer.title) ||
    !Array.isArray(offer.scope) || !offer.scope.every(s=>validText(s)) ||
    !Array.isArray(offer.items)||!offer.items.length || !offer.items.every(item=>validText(item.label) &&
      typeof item.open==='boolean' && typeof item.completed==='boolean' && typeof item.before==='string'))throw Error();
  if(offer.order)calculate(offer.order,offer.items);
  return offer;
}
export function readResponse(text,offer){
  if(!offer || text.length>50000)throw Error('Open the original pending review and check the response size.');
  let data;
  try{data=JSON.parse(text);}catch{throw Error('Paste the complete response or choose the downloaded JSON file.');}
  if(JSON.stringify(data?.offer)!==JSON.stringify(offer))throw Error('This response belongs to a different or outdated review.');
  const {name,at,comment,votes}=data;
  if(!validText(name,60)||!validText(at,30)||!Number.isFinite(Date.parse(at))||
    typeof comment!=='string'||comment.length>1000||!Array.isArray(votes)||votes.length!==offer.items.length||
    !votes.every((v,i)=>['Approve','Decline','Request edits'].includes(v)&&!(offer.items[i].open&&v==='Approve'))||
    (votes.includes('Request edits')&&!comment.trim()))throw Error('Incomplete client response. Ask the reviewer to prepare it again.');
  return {name:name.trim(),at,comment:comment.trim(),votes};
}
const bytesOf=value=>new TextEncoder().encode(value);
// Only ciphertext goes to the temporary inbox. Never send a review URL or code.
export async function inbox(offer,packet,code){
  const sending=typeof packet==='string';
  if(!offer.codeHash)throw Error('Create a protected link first.');
  if(!sending)await backupKey(offer,code);
  if(sending && (!/^BR1\.[A-Za-z0-9+/]+=*$/.test(packet)||packet.length>4000))throw Error('Use the encrypted file for this reply. It exceeds the inbox limit.');
  const url='https://ntfy.sh/br-'+(await codeHash('inbox:'+offer.id)).slice(0,48);
  const options={credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',signal:AbortSignal.timeout(15000)};
  const res=await fetch(sending?url:url+'/json?poll=1&since=12h',sending?{...options,method:'POST',body:packet}:options);
  if(!res.ok)throw Error('Inbox unavailable. Retry or use the encrypted file.');
  if(sending){
    const receipt=await res.json();
    if(receipt.message!==packet || !receipt.id)throw Error('Delivery uncertain. Keep the encrypted file.');
    return;
  }
  const messages=(await res.text()).trim().split('\n').slice(-50).reverse();
  for(const row of messages){
    if(!row)continue;
    try{
      const entry=JSON.parse(row);
      if(entry.event==='message')return await openReply(offer,entry.message,code);
    }catch{ /* Ignore unreadable entries without applying anything. */ }
  }
  throw Error('No valid reply found in the last 12 hours. Retry later or ask for the encrypted file.');
}
// Local backup only. The proposal is associated data, not part of the file.
async function backupKey(offer,code){
  if(!offer.codeHash || await codeHash(code)!==offer.codeHash)throw Error('Enter the original review code first.');
  const raw=await crypto.subtle.digest('SHA-256',bytesOf('briefready-backup-v1:'+offer.id+':'+code.trim()));
  return crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']);
}
export async function sealReply(offer,response,code){
  const key=await backupKey(offer,code);
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:bytesOf(JSON.stringify(offer))},key,bytesOf(JSON.stringify(response)));
  return 'BR1.'+btoa(String.fromCharCode(...iv,...new Uint8Array(encrypted)));
}
export async function openReply(offer,packet,code){
  const key=await backupKey(offer,code);
  try{
    if(!packet.startsWith('BR1.')||packet.length>75000)throw Error();
    const bytes=Uint8Array.from(atob(packet.slice(4)),ch=>ch.charCodeAt(0));
    const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12),additionalData:bytesOf(JSON.stringify(offer))},key,bytes.slice(12));
    const data=JSON.parse(new TextDecoder().decode(plain));
    const text=JSON.stringify({offer,...data});
    await authenticate(offer,readResponse(text,offer),code,data.proof);
    return text;
  }catch{throw Error('This encrypted reply is damaged or belongs to another review.');}
}
// Both browsers derive a rendezvous address and a separate encryption key.
// The signaling service receives neither the review fragment nor the response.
export function liveReturn(offer,sendText,receive,update){
  let peer,closed=false,finished=false;
  const sending=typeof sendText==='string';
  let timer=setTimeout(()=>finish('Connection timed out. Retry or use the response file.'),20000);
  function stop(){
    if(closed)return;
    closed=true;clearTimeout(timer);peer?.destroy();
  }
  function finish(message,delay=0){
    if(closed||finished)return;
    finished=true;clearTimeout(timer);
    timer=setTimeout(stop,delay);
    update(message,true);
  }
  const fail=()=>finish('Live connection unavailable. Check that the workspace is listening, or use the response file.');
  async function start(){
    const moduleURL=new URL('vendor/peer.js',location.href).href;
    const {Peer}=await import(moduleURL);
    const id='br-'+await codeHash('address:'+offer.id);
    const key=await crypto.subtle.importKey('raw',await crypto.subtle.digest('SHA-256',bytesOf('return:'+offer.id)),'AES-GCM',false,['encrypt','decrypt']);
    const nonce=freshCode();
    if(closed||finished)return;
    peer=new Peer(sending?'br-'+freshCode():id,{secure:true,debug:0});
    async function transmit(conn,data){
      const iv=crypto.getRandomValues(new Uint8Array(12));
      const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,bytesOf(JSON.stringify(data)));
      if(!closed && !finished && conn.open)conn.send(new Blob([iv,encrypted]));
    }
    function bind(conn){
      conn.on('error',()=>{if(sending)fail();});
      conn.on('data',async packet=>{
        try{
          if(closed||finished)return;
          if(packet instanceof Blob)packet=await packet.arrayBuffer();
          if(!(packet instanceof ArrayBuffer)||packet.byteLength>180000)return;
          const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:packet.slice(0,12)},key,packet.slice(12));
          const data=JSON.parse(new TextDecoder().decode(plain));
          if(closed||finished)return;
          if(sending){
            if(data.ack===nonce)finish('Delivered to the workspace. The owner still needs to check and apply your decisions.');
          }else if(typeof data.text==='string' && typeof data.nonce==='string' && receive(data.text)){
            await transmit(conn,{ack:data.nonce});
            finish('Response received. Select Check response below.',1500);
          }
        }catch{conn.close();if(sending)fail();}
      });
    }
    peer.on('error',fail);
    peer.on('disconnected',fail);
    peer.on('connection',conn=>sending?conn.close():bind(conn));
    peer.on('open',()=>{
      if(sending){
        const conn=peer.connect(id,{reliable:true});
        if(!conn)return fail();
        bind(conn);
        conn.on('open',()=>transmit(conn,{text:sendText,nonce}).catch(fail));
      }else{
        clearTimeout(timer);
        timer=setTimeout(()=>finish('Listening expired. Start again to accept a response.'),900000);
        update('Listening for 15 minutes. Share the review link and keep this tab open.',false);
      }
    });
  }
  start().catch(fail);
  return stop;
}
const hexOf=buffer=>Array.from(new Uint8Array(buffer),v=>v.toString(16).padStart(2,'0')).join('');
export function freshCode(){return hexOf(crypto.getRandomValues(new Uint8Array(16)));}
export async function codeHash(code){
  if(!crypto.subtle)throw Error('Code verification requires HTTPS or localhost.');
  return hexOf(await crypto.subtle.digest('SHA-256',bytesOf(code.trim())));
}
export async function authenticate(offer,response,code,proof){
  if(await codeHash(code)!==offer.codeHash)throw Error('Incorrect review code. Use the code sent separately for this review.');
  const key=await crypto.subtle.importKey('raw',bytesOf(code.trim()),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
  const {name,at,comment,votes}=response;
  const payload=bytesOf(JSON.stringify([offer,name,at,comment,votes]));
  if(arguments.length===3)return hexOf(await crypto.subtle.sign('HMAC',key,payload));
  if(typeof proof!=='string'||!/^[a-f0-9]{64}$/.test(proof)||
    !await crypto.subtle.verify('HMAC',key,Uint8Array.from(proof.match(/../g),x=>parseInt(x,16)),payload))
    throw Error('Response verification failed. Ask the client for the original response.');
}
export function summaryText(offer,response){
  return [response.name+' · '+new Date(response.at).toLocaleString(),
    response.verified?'Review code verified':'',
    ...(offer.order?['Client selection · '+totals(offer.order,offer.items,response.votes)]:[]),
    ...offer.items.map((item,i)=>response.votes[i]+' · '+item.label),response.comment].filter(Boolean).join('\n');
}
