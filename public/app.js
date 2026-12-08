const $ = id => document.getElementById(id);
const requestService = window.briefReadyRequest ?? window.fetch.bind(window);
const samples = {
  web: 'Build a modern five-page website with a contact form. Maybe add online payments. Need it ASAP. No user accounts.',
  vague: 'Build a modern website for my business. Keep it simple and deliver it ASAP.',
  store: 'We need an online store with customer login and online payments. It should look modern and work on mobile. We have not decided which payment provider to use.',
  specific: 'Build a five-page website containing Home, About, Services, Portfolio and Contact. We will provide all text and images. The website must be mobile responsive and delivered by 20 December 2026.',
  conditional: 'Build a portfolio website. Maybe include a chatbot if the budget allows. We do not need user registration.',
  conflict: 'We need the complete application by 15 January, but final delivery should be on 28 February. The website should include online payments, although payments are also listed as outside the scope.',
  app: 'Create a simple mobile app for managing appointments. Staff should be able to view bookings and customers should be able to request an appointment. We have not finalized notifications or the delivery schedule.'
};
const historyKey = 'briefready.projects.v1';
let result, savedId, timer, busy = false, maxLength = 12000;
let reviewBaseline = '';
function reviewState() {
  if (!result) return '';
  return JSON.stringify([$('brief').value, $('notes').value,
    result.questions.map(q => [q.question, q.status]),result.checklist.map(c => c.completed)]);
}
function confirmReplace() {
  return reviewState() === reviewBaseline || confirm('Discard unsaved changes to the brief, questions, checklist or notes?');
}
function confirmOpenProject() {
  if (!confirmReplace()) return false;
  if ($('source').value && $('source').value !== result?.originalRequest)
    return confirm('Replace your unanalyzed request with the saved project?');
  return true;
}
function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function button(text, action) {
  const node = el('button', text);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}
function notice(message) {
  clearTimeout(timer);
  $('status').textContent = message;
  timer = setTimeout(() => $('status').textContent = '', 6500);
}
function count() {
  $('count').textContent = $('source').value.length.toLocaleString() + ' / ' + maxLength.toLocaleString();
}
function updateSource() {
  count();
  const changed = result && $('source').value !== result.originalRequest;
  $('analyze').textContent = result ? 'Reanalyze request →' : 'Analyze request →';
  $('analyze').disabled = busy;
  if (changed) $('evidence-wrap').hidden = true;
  $('stale-note').hidden = !changed;
  $('mode').textContent = changed ? 'Showing previous analysis' : result?.analysisMode === 'AI_ASSISTED' ? 'Method · AI-assisted extraction' : 'Method · Rules';
}
$('source').addEventListener('input', updateSource);
$('sample').addEventListener('change', () => {
  if (!samples[$('sample').value]) return;
  $('source').value = samples[$('sample').value];
  updateSource();
});
requestService('/api/config').then(r => r.json()).then(config => {
  if (Number.isInteger(config.maxLength)) maxLength = config.maxLength;
  $('provider').hidden = !config.providerAvailable;
  count();
}).catch(() => notice('Configuration unavailable. Try analyzing your request again.'));
function highlight(ev, status) {
  const source = result.originalRequest;
  $('evidence-caption').textContent = source !== $('source').value
    ? 'Evidence from the last analyzed request' : 'Source evidence';
  const mark = el('mark', source.slice(ev.start, ev.end));
  mark.className = status?.toLowerCase() ?? 'confirmed';
  $('evidence').replaceChildren(source.slice(0, ev.start), mark, source.slice(ev.end));
  $('evidence-wrap').hidden = false;
  $('evidence').focus({preventScroll:true});
  mark.scrollIntoView({block:'nearest'});
}
function displayName(name) {
  return String(name).replaceAll('_',' ').toLowerCase().replace(/^./, c => c.toUpperCase());
}
function renderRequirements() {
  const filtered = result.requirements.filter(r =>
    ($('filter').selectedIndex === 0 || r.status === $('filter').value.toUpperCase()) &&
    (!$('category').value || $('category').value === r.category));
  const cards = filtered.map(r => {
    const article = el('article');
    article.append(el('b', displayName(r.status), r.status.toLowerCase()), el('small', '  ' + displayName(r.category)),
      el('h3', (r.modality === 'NEGATED' ? 'Exclusion · ' : '') + r.title), el('p', r.explanation));
    for (const ev of r.evidence) {
      if (ev.verificationStatus === 'VERIFIED') article.append(button('“' + ev.quote + '” ↗', () => highlight(ev,r.status)));
    }
    if (r.status === 'MISSING') article.append(el('small','Not specified in the original request.'));
    if (r.status !== 'CONFIRMED' && r.impact) article.append(el('small',displayName(r.impact) + ' impact','impact'));
    return article;
  });
  $('requirements').replaceChildren(...(cards.length ? cards : [el('p','No matching requirements.','hint')]));
}
function checklistText() {
  return result.checklist.map(x => (x.completed ? '[x] ' : '[ ] ') + x.title).join('\n');
}
function questionsText() {
  return result.questions.map((x,i) => (i+1) + '. ' + x.question).join('\n');
}
function draftQuestions() {
  return 'Client questions\n' + result.questions.map(q=>'- '+q.question).join('\n');
}
function refreshBrief() {
  const changed = $('brief').value !== result.generatedBrief;
  $('edit-state').textContent = changed ? 'Contains manual edits' : 'Generated draft';
  const sections = $('brief').value.split(/\n\s*\n/).map(s=>s.trim()).filter(Boolean);
  $('sections').replaceChildren(...sections.map(s=>button(s.split('\n')[0].slice(0,65),()=>copy(s))));
}
$('brief').oninput = refreshBrief;
$('reset-brief').onclick = () => {
  if ($('brief').value === result.generatedBrief || confirm('Replace your edits with the generated brief?')) {
    const start=result.generatedBrief.lastIndexOf('\n\nClient questions\n');
    $('brief').value=start>=0 && result.questions.length
      ? result.generatedBrief.slice(0,start+2)+draftQuestions()
      : result.generatedBrief;
    refreshBrief();
  }
};
function render(editedBrief,notes='') {
  for (const id of ['studio','controls','summary']) $(id).hidden = false;
  $('studio-empty').hidden = true;
  $('evidence-wrap').hidden = true;
  $('category').replaceChildren(new Option('All categories',''), ...Array.from(new Set(result.requirements.map(r=>r.category)), c=>new Option(displayName(c),c)));
  $('filter').selectedIndex = 0;
  const breakdown = el('details');
  breakdown.append(el('summary','Scoring details and limitations'));
  for (const [category,score] of Object.entries(result.readiness.categoryScores)) breakdown.append(el('p',displayName(category) + ' · ' + score + '/100'));
  for (const limitation of result.limitations) breakdown.append(el('p',limitation));
  if (result.modeReason) breakdown.append(el('p',result.modeReason));
  const counts = ['CONFIRMED','UNCLEAR','MISSING'].map(s => result.requirements.filter(r=>r.status===s).length + ' ' + s.toLowerCase()).join(' · ');
  $('summary').replaceChildren(el('strong',result.readiness.score + '% decision coverage'),el('p',result.readiness.explanation),el('p',counts),breakdown);
  renderRequirements();
  $('brief').value = editedBrief ?? result.generatedBrief;
  $('notes').value = notes;
  refreshBrief();
  $('checklist').replaceChildren(...result.checklist.map(item => {
    const label = el('label',undefined,'check');
    const box = el('input'); box.type = 'checkbox'; box.checked = item.completed;
    box.addEventListener('change', () => item.completed = box.checked);
    label.append(box,item.title);
    const wrap = el('div');
    wrap.append(label);
    const req = result.requirements.find(r=>r.id === item.requirementId);
    const ev = req?.evidence.find(e=>e.verificationStatus === 'VERIFIED');
    if(ev) wrap.append(button('View source',()=>highlight(ev,req.status)));
    return wrap;
  }));
  if (!result.checklist.length) $('checklist').append(el('p','No confirmed deliverables yet.','hint'));
  $('questions').replaceChildren(...result.questions.map(q => {
    const li = el('li');
    const field = el('textarea');
    field.rows = 2;
    field.setAttribute('aria-label','Client question ' + (result.questions.indexOf(q)+1));
    field.value = q.question;
    field.oninput = () => {
      const previous=draftQuestions();
      q.question=field.value;
      const draft=$('brief');
      if(draft.value.endsWith('\n\n'+previous)) {
        draft.value=draft.value.slice(0,-previous.length)+draftQuestions();
        refreshBrief();
      } else {
        notice('Question list updated. Your custom draft was preserved. Use Copy questions to include the edits.');
      }
    };
    const label = el('label',undefined,'check');
    const check = el('input'); check.type = 'checkbox'; check.checked = q.status === 'REVIEWED';
    check.onchange = () => q.status = check.checked ? 'REVIEWED' : 'OPEN';
    label.append(check,'Reviewed');
    li.append(el('small',displayName(q.category) + ' · Priority score ' + q.priority,'question-score'),
      field,el('small',q.reason),label); return li;
  }));
  $('copy-checklist').disabled = !result.checklist.length;
  $('copy-questions').disabled = !result.questions.length;
  updateSource();
  reviewBaseline = reviewState();
}
$('filter').onchange = $('category').onchange = renderRequirements;
$('input-form').onsubmit = async event => {
  event.preventDefault();
  if (busy) return;
  const originalRequest = $('source').value;
  if (!originalRequest.trim() || originalRequest.length > maxLength) return notice('Enter a request between 1 and ' + maxLength + ' characters.');
  if (!confirmReplace()) return;
  busy = true;
  for (const id of ['analyze','source','sample','history','new']) $(id).disabled = true;
  $('studio').inert = true;
  $('analyze').textContent = 'Analyzing…';
  try {
    const res = await requestService('/api/analyze',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({originalRequest,consent:$('consent').checked})});
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Analysis failed. Please retry.');
    result = data; savedId = null; render(); notice('Analysis ready for review.');
  } catch (err) { notice(err.message || 'Analysis failed. Please retry.'); }
  finally {
    busy = false;
    $('studio').inert = false;
    for (const id of ['analyze','source','sample','history','new']) $(id).disabled = false;
    updateSource();
  }
};
async function copy(value) {
  try { await navigator.clipboard.writeText(value); notice('Copied to clipboard.'); }
  catch {
    const field = el('textarea'); field.value = value; document.body.append(field); field.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { /* Manual selection below. */ }
    field.remove();
    if (ok) return notice('Copied to clipboard.');
    const dialog = el('dialog');
    field.setAttribute('aria-label','Text to copy manually');
    dialog.append(el('h2','Copy manually'),el('p','Use your browser’s Copy command on the selected text.'),field,button('Close',()=>dialog.close()));
    dialog.addEventListener('close',()=>dialog.remove());
    document.body.append(dialog);
    dialog.showModal(); field.focus(); field.select();
  }
}
$('copy-brief').onclick = () => copy($('brief').value);
$('copy-checklist').onclick = () => copy(checklistText());
$('copy-questions').onclick = () => copy(questionsText());
$('export').onclick = () => {
  const url = URL.createObjectURL(new Blob([$('brief').value],{type:'text/markdown;charset=utf-8'}));
  const a = el('a'); a.href = url; a.download = 'BriefReady-draft.md'; a.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
};
function readHistory() { return identity ? structuredClone(identity.value.projects) : JSON.parse(localStorage.getItem(historyKey) || '[]'); }
async function historyAction(fn) {
  try { await fn(readHistory()); } catch (e) { notice(e.message || 'Local storage is unavailable. Export your brief to keep a copy.'); }
}
async function saveList(list) { if(identity) return storeProfile(identity,{...identity.value,projects:list}); localStorage.setItem(historyKey,JSON.stringify(list)); }
$('save').onclick = () => historyAction(async list => {
  const id = savedId || result.analysisId;
  const project = list.find(p => p.id === id);
  await saveList([{id,title:project?.title || result.projectTitle,result,editedBrief:$('brief').value,notes:$('notes').value,savedAt:new Date().toISOString()},...list.filter(p=>p.id!==id)]);
  savedId = id; reviewBaseline = reviewState(); notice('Project saved on this device.');
});
function showHistory() {
  historyAction(list => {
    const rows = list.map(p => {
      const row = el('div',undefined,'saved-row');
      const actions = el('div',undefined,'actions');
      actions.append(button('Open',()=>{
        if (!confirmOpenProject()) return;
        result=p.result; savedId=p.id; $('source').value=result.originalRequest; $('sample').value='';
        render(p.editedBrief,p.notes); $('history-dialog').close();
      }),
        button('Rename',async ()=>{const title=prompt('Project name',p.title)?.trim(); if(title){p.title=title;try{await saveList(list);showHistory();}catch(e){notice(e.message);}}}),
        button('Delete',async ()=>{if(confirm('Delete this saved project from this device?')){try{await saveList(list.filter(x=>x.id!==p.id));}catch(e){notice(e.message);return;}if(savedId===p.id)savedId=null;showHistory();}}));
      row.append(el('strong',p.title),actions); return row;
    });
    $('saved-list').replaceChildren(...(rows.length?rows:[el('p','No saved projects yet.','hint')]));
    if (!$('history-dialog').open) $('history-dialog').showModal();
  });
}
$('history').onclick = showHistory;
$('clear-history').onclick = async () => {
  if (!confirm('Permanently delete all BriefReady projects saved in this browser?')) return;
  try { if(identity) await saveList([]); else localStorage.removeItem(historyKey); savedId = null; showHistory(); }
  catch { notice('Browser storage is unavailable.'); }
};
$('close').onclick = () => $('history-dialog').close();
const reviewExample = $('requirements').cloneNode(true);
$('new').onclick = () => {
  if ($('source').value && !confirm('Start a new request? Unsaved edits will be cleared.')) return;
  result=null; savedId=null; reviewBaseline='';
  $('input-form').reset();
  for(const id of ['brief','notes']) $(id).value='';
  for(const id of ['summary','controls','studio','evidence-wrap','stale-note']) $(id).hidden=true;
  $('studio-empty').hidden=false;
  $('requirements').replaceChildren(...reviewExample.cloneNode(true).childNodes);
  for(const id of ['checklist','questions','sections','evidence']) $(id).replaceChildren();
  if(location.protocol!=='file:') history.replaceState(null,'',location.pathname);
  updateSource();
  $('source').focus();
};
updateSource();

if (new URLSearchParams(location.search).get('sample') === 'web') {
  $('sample').value = 'web';
  $('sample').dispatchEvent(new Event('change'));
  $('input-form').requestSubmit();
}



const accountPrefix='briefready.profile.v1.';
let identity=null;
function b64(bytes){
  let text='';
  for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(text);
}
const bytes=text=>Uint8Array.from(atob(text),c=>c.charCodeAt(0));
async function derive(password,salt){
  const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function storeProfile(active,value){
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},active.key,new TextEncoder().encode(JSON.stringify(value)));
  const record=JSON.stringify({salt:active.salt,iv:b64(iv),data:b64(new Uint8Array(cipher))});
  if(localStorage.getItem(active.slot)!==active.version)throw Error('Profile changed in another tab. Sign in again before saving.');
  localStorage.setItem(active.slot,record);
  active.version=record;
  active.value=value;
}
function accountScreen(){
  const mode=location.hash.slice(1);
  const visible=['login','register','profile'].includes(mode);
  $('account-page').hidden=!visible;
  $('workspace-main').hidden=visible;
  $('workspace-nav').hidden=visible;
  if(!visible)return;
  const create=mode==='register' && !identity;
  $('auth-form').hidden=Boolean(identity);
  $('profile-form').hidden=!identity;
  $('name-wrap').hidden=!create;
  $('auth-name').required=create;
  $('auth-password').minLength=create?12:1;
  $('auth-password').autocomplete=create?'new-password':'current-password';
  $('auth-title').textContent=identity?'Your profile':create?'Create your profile':'Sign in';
  $('auth-submit').textContent=create?'Create profile':'Sign in';
  $('auth-switch').textContent=create?'Already registered? Sign in':'Create a local profile';
  $('auth-error').textContent='';
  if(identity){
    $('profile-name').value=identity.value.name;
    $('profile-handle').textContent=identity.handle;
    $('profile-count').textContent=identity.value.projects.length+' saved projects';
  }
  $('auth-title').focus();
}
$('account-open').onclick=()=>{location.hash=identity?'profile':'login';};
$('auth-switch').onclick=()=>{location.hash=location.hash==='#register'?'login':'register';};
$('guest-return').onclick=()=>{location.hash='workspace';};
$('auth-form').onsubmit=async event=>{
  event.preventDefault();
  const create=location.hash==='#register';
  const handle=$('auth-handle').value.trim().toLowerCase();
  const slot=accountPrefix+handle;
  $('auth-submit').disabled=true;
  try{
    const version=localStorage.getItem(slot);
    if(create && version)throw Error('Username already exists on this device.');
    if(!create && !version)throw Error('Check your username and password.');
    const record=version?JSON.parse(version):null;
    const salt=record?bytes(record.salt):crypto.getRandomValues(new Uint8Array(16));
    const key=await derive($('auth-password').value,salt);
    const active={key,salt:b64(salt),handle,slot,version,value:null};
    if(create){
      const name=$('auth-name').value.trim();
      if(!name)throw Error('Enter a display name.');
      await storeProfile(active,{name,projects:[]});
    }else{
      const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(record.iv)},key,bytes(record.data));
      active.value=JSON.parse(new TextDecoder().decode(data));
    }
    identity=active;
    savedId=null;
    $('auth-password').value='';
    $('account-open').textContent='Profile';
    $('history-notice').textContent='Your saved projects are encrypted in this browser profile.';
    location.hash='profile';accountScreen();
  }catch(e){$('auth-error').textContent=e.name==='OperationError'?'Check your username and password.':e.message;}
  finally{$('auth-submit').disabled=false;}
};
$('profile-form').onsubmit=async event=>{
  event.preventDefault();
  const name=$('profile-name').value.trim();
  if(!name)return;
  try{await storeProfile(identity,{...identity.value,name});$('auth-error').textContent='Profile updated.';}
  catch(e){$('auth-error').textContent=e.message;}
};
$('sign-out').onclick=()=>{
  if(!confirmReplace())return;
  identity=null;
  location.replace(location.pathname+'#login');
  location.reload();
};
window.addEventListener('hashchange',accountScreen);
accountScreen();


