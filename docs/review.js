const $=id=>document.getElementById(id);
const part=new URLSearchParams(location.search).get('part') || 'all';
const key='briefready.blind.v1.'+part;
async function run(){
  if(!['A','B','all'].includes(part)) throw Error('Unknown review group. Check your link.');
  const response=await fetch('review-v1.json');
  if(!response.ok) throw Error('Cases unavailable. Reload to try again.');
  const {requests,events,blockers}=await response.json();
  const cases=[...requests.map((text,i)=>({id:'R'+i,text})),...events.map(([text,reply],i)=>({id:'E'+i,text,reply}))]
    .filter(row=>part==='all'||Number(row.id.slice(1))%2===(part==='A'?0:1));
  for(const name of blockers) $('blocker').add(new Option(name,name));
  const size=cases.length;
  $('size').textContent=(part==='all'?'Full review':'Group '+part)+' · '+size+' cases. Finish in one sitting or return to this link in the same browser.';
  $('start').hidden=false;
  $('status').textContent='';
  let state={version:1,part,answers:{}};
  try {state=JSON.parse(localStorage.getItem(key))||state;} catch { $('status').textContent='Local saving unavailable. Keep this tab open.'; }
  let index=state.index || 0, selected='';
  const hint=$('selection').textContent;
  document.addEventListener('selectionchange',()=>{
    const range=window.getSelection();
    if(range && !range.isCollapsed && $('prompt').contains(range.anchorNode) && $('prompt').contains(range.focusNode)){
      selected=range.toString().trim().replace(/[.,!?;:]+$/,'').trim();
      $('selection').textContent=selected?'Selected “'+selected+'”':hint;
    }
  });
  $('capture').onclick=()=>{
    if(!selected || selected.includes(',') || !$('prompt').textContent.includes(selected)){
      $('selection').textContent='Select one phrase in the message first. Add separate items one at a time.';
      return;
    }
    const items=$('empty').checked?[]:$('titles').value.split(',').map(t=>t.trim()).filter(Boolean);
    if(!items.some(t=>t.toLowerCase()===selected.toLowerCase())) items.push(selected);
    $('empty').checked=false;
    $('titles').disabled=false;
    $('titles').value=items.join(', ');
    $('selection').textContent='Added “'+selected+'”. Select another phrase if needed.';
    selected='';
    window.getSelection()?.removeAllRanges();
  };
  if(state.code){$('code').value=state.code;$('begin').textContent='Resume review';}
  function save(){
    state.index=index;
    try {localStorage.setItem(key,JSON.stringify(state));} catch { $('status').textContent='Unable to save locally. Keep this tab open.'; }
  }
  function show(){
    selected='';$('selection').textContent=hint;
    $('done').hidden=index!==size;
    $('review').hidden=index===size;
    if(index===size){$('download').focus();return;}
    const row=cases[index], answer=state.answers[row.id]||{};
    $('count').textContent=(index+1)+' / '+size+' · '+(row.reply?'Revision':'Request');
    $('progress').max=size;$('progress').value=index;
    $('prompt').textContent=row.text;
    $('reply').hidden=$('event').hidden=!row.reply;
    $('reply').textContent='Client reply — '+(row.reply||'');
    $('request').hidden=!!row.reply;
    $('titles').value=answer.labels?.join(', ')||'';
    $('empty').checked=answer.labels?.length===0;
    $('titles').disabled=$('empty').checked;
    $('blocker').value=answer.blocker||'';
    $('other').value=answer.other||'';
    $('otherWrap').hidden=answer.blocker!=='Other';
    $('operation').value=answer.operation||'';
    $('back').disabled=index===0;
    $('next').textContent=index===size-1?'Finish review':'Save and continue';
    $('count').focus();
  }
  $('intro').onsubmit=e=>{
    e.preventDefault();
    if(/^qa-/i.test($('code').value) && !confirm('QA- files are excluded from scoring. Continue as a test only?')) return;
    if(state.code && state.code!==$('code').value){$('status').textContent='Another code has saved work. Use your own browser profile.';return;}
    state.code=$('code').value;state.attested=true;state.startedAt??=new Date().toISOString();
    $('start').hidden=true;save();show();
  };
  $('empty').onchange=()=>{$('titles').disabled=$('empty').checked;};
  $('blocker').onchange=()=>{$('otherWrap').hidden=$('blocker').value!=='Other';};
  $('back').onclick=$('edit').onclick=()=>{if(index>0){index--;save();show();}};
  $('entry').onsubmit=e=>{
    e.preventDefault();
    const row=cases[index];
    const labels=$('empty').checked?[]:$('titles').value.toLowerCase().split(',').map(t=>t.trim());
    const blocker=$('blocker').value, other=blocker==='Other'?$('other').value.trim():'',operation=$('operation').value;
    if(!row.reply && labels.some(t=>!t||!row.text.toLowerCase().includes(t))) return $('titles').setCustomValidity('Copy exact phrases from the request or check no confirmed work.'),$('titles').reportValidity(),$('titles').setCustomValidity('');
    if(row.reply?!operation:(!blocker||(blocker==='Other'&&!other))){
      const field=$(row.reply?'operation':blocker?'other':'blocker');
      field.setCustomValidity('Please answer this question.');field.reportValidity();field.setCustomValidity('');return;
    }
    state.answers[row.id]=row.reply?{operation}:{labels:[...new Set(labels)],blocker,other};
    index++;save();show();
  };
  $('download').onclick=()=>{
    const file=new Blob([JSON.stringify({...state,completedAt:new Date().toISOString()},null,2)],{type:'application/json'});
    const link=document.createElement('a');link.href=URL.createObjectURL(file);
    link.download='BriefReady-review-'+part+'-'+state.code+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  };
}
run().catch(error=>{$('status').textContent=error.message;});
