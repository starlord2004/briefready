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
    ...offer.items.map((item,i)=>response.votes[i]+' · '+item.label),response.comment].filter(Boolean).join('\n');
}
