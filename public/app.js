import {createLedger, downstreamTitles, propose, decide, currentAnalysis} from './revision.js';
import {money,budgetPlan,units,calculate,totals,orderText,downloadOrder,linePrice} from './order.js';
import {reviewLink,readResponse,summaryText,authenticate,codeHash,freshCode,liveReturn,openReply,inbox} from './handoff.js';
let stopLive;
window.addEventListener('pagehide',()=>stopLive?.());
const launch = new URLSearchParams(location.search);
const approvalDemo=launch.get('demo')==='approval' && location.hash==='#login';
const launchSample = !history.state?.blankRequest && ['bakery','web'].includes(launch.get('sample')) ? launch.get('sample') : null;
let walkthrough = launchSample === 'bakery' && /^[01]{2}$/.test(launch.get('review')) ? launch.get('review') : null;
const guestKey = 'briefready.guest-revision.v1';
let draftKey = launchSample ? guestKey + '.' + launchSample : guestKey;
const intakeId = launch.get('intake');
let intakeKey = !history.state?.blankRequest && !launchSample && /^[0-9a-f-]{36}$/.test(intakeId)
  ? 'briefready.intake.' + intakeId : null;
if (intakeKey) draftKey = intakeKey + '.review';

function draftStorage() {
  return intakeKey ? sessionStorage : localStorage;
}
let ledger, questionId, revisionBusy = false;
const $ = id => document.getElementById(id);
const requestService = window.briefReadyRequest ?? ((url,options)=>window.fetch(url,{...options,signal:AbortSignal.timeout?.(20000)}));
const samples = {
  bakery: 'Build a bakery website. Include online payments.',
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
    ledger?.pending?.pricing,
    ledger?.history.length, ledger?.pending?.text, ledger?.pending?.offer?.id, ledger?.pending?.response, ledger?.pending?.changes.map(change => !!change.declined), $('reply').value, result.questions.map(q => [q.question, q.status]),result.checklist.map(c => c.completed)]);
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
function showStudioSection(section) {
  const panel = section.closest('.panel > .pad');
  if (panel && getComputedStyle(panel).overflowY === 'auto' && panel.scrollHeight > panel.clientHeight) {
    panel.scrollTop += section.getBoundingClientRect().top - panel.getBoundingClientRect().top - 14;
    panel.scrollIntoView({block:'nearest'});
  } else section.scrollIntoView({block:'start'});
}
function showWorkspaceStart() {
  document.querySelectorAll('.panel > .pad').forEach(panel=>{panel.scrollTop=0;});
  document.querySelector('.intro h1').focus({preventScroll:true});
  window.scrollTo({top:0,left:0,behavior:'instant'});
}
function revealReview() {
  const section = ledger?.pending ? $('revision-review') : $('clarifications');
  section.focus({preventScroll:true});
  showStudioSection(section);
}
$('review-shortcut').onclick = revealReview;
$('mobile-changes').onclick = event => {
  event.preventDefault();
  revealReview();
};
function updateSource() {
  $('review-shortcut').hidden = $('mobile-changes').hidden = !result;
  const bakeryDemo = ledger?.pending && identity?.demo && result.analysisId===identity.sampleId && !ledger.history.length;
  document.querySelector('.intro h1').textContent=bakeryDemo?'Bakery website':'Scope desk';
  document.querySelector('.intro .sub').textContent=bakeryDemo
    ? 'Payments are built. The client wants a newsletter instead. Review both changes or try the client’s side.'
    : 'Check the evidence, refine the brief and review client changes.';
  $('review-shortcut').textContent = bakeryDemo ? 'Review 2 changes →' : ledger?.pending ? 'Resume review' : 'Review client changes';
  const clientLaunch=$('client-launch');
  if(clientLaunch)clientLaunch.hidden=!bakeryDemo || Boolean(ledger.pending.response) || $('source').value!==result.originalRequest;
  if(clientLaunch)remoteLaunch.hidden=clientLaunch.hidden || location.protocol==='file:' || !window.isSecureContext || !window.RTCPeerConnection;
  count();
  const changed = result && $('source').value !== result.originalRequest;
  $('analyze').textContent = ledger?.pending && !changed ? 'Review pending changes →' : result ? 'Reanalyze request →' : 'Analyze request →';
  $('analyze').disabled = busy;
  if (changed) $('evidence-wrap').hidden = true;
  $('stale-note').hidden = !changed;
  if (ledger?.pending && $('client-tools').hidden !== Boolean(changed)) renderImpact();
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
  const source = ev.sourceText ?? result.originalRequest;
  $('evidence-caption').textContent = source !== $('source').value
    ? (source === result.originalRequest ? 'Evidence from the last analyzed request' : 'Evidence from client clarification') : 'Source evidence';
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
function draftWithQuestions() {
  const start = result.generatedBrief.lastIndexOf('\n\nClient questions\n');
  return start >= 0 && result.questions.length
    ? result.generatedBrief.slice(0,start+2)+draftQuestions()
    : result.generatedBrief;
}
function hasCustomDraft() {
  return $('brief').value !== result.generatedBrief && $('brief').value !== draftWithQuestions();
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
    $('brief').value=draftWithQuestions();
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
  breakdown.append(el('summary','Coverage details and limitations'),el('p',result.readiness.explanation));
  for (const [category,score] of Object.entries(result.readiness.categoryScores)) breakdown.append(el('p',displayName(category) + ' · ' + score + '/100'));
  for (const limitation of result.limitations) breakdown.append(el('p',limitation));
  if (result.modeReason) breakdown.append(el('p',result.modeReason));
  const coverage = el('progress');
  coverage.max = 100;
  coverage.value = result.readiness.score;
  coverage.setAttribute('aria-label','Decision coverage');
  const counts = ['CONFIRMED','UNCLEAR','MISSING'].map(s => result.requirements.filter(r=>r.status===s).length + ' ' + s.toLowerCase()).join(' · ');
  const open=result.requirements.filter(r=>r.status!=='CONFIRMED').length;
  $('summary').replaceChildren(el('strong',open ? open+' open decision'+(open===1?'':'s') : 'All detected decisions settled'),
    el('p',counts),coverage,el('small',result.readiness.score+'% decision coverage · How much of the brief is settled, averaged across categories.'),breakdown);
  if(result.questions.length) $('summary').append(button('Review priority questions',()=>{
    $('client-questions').focus({preventScroll:true});
    showStudioSection($('client-questions'));
  }));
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
      field,el('small',q.reason),label);
    const impacts = downstreamTitles(result.requirements.find(r => 'q-'+r.id === q.id),result.requirements);
    li.append(el('small',impacts.length ? 'Downstream decisions · ' + impacts.join(' · ') : 'No downstream decisions recorded.', 'question-impact'));
    const answer = button('Answer this question', () => {
      if (ledger.pending) return notice('Review the pending clarification first.');
      questionId=q.id;
      renderRevision();
      persistDraft();
      $('reply').focus();
    });
    answer.className='answer-question';
    li.append(answer); return li;
  }));
  $('copy-checklist').disabled = !result.checklist.length;
  $('copy-questions').disabled = !result.questions.length;
  updateSource();
  renderRevision(); reviewBaseline = reviewState();
}
$('filter').onchange = $('category').onchange = renderRequirements;
$('input-form').onsubmit = async event => {
  event.preventDefault();
  if (busy) return;
  let showReview = false;
  const originalRequest = $('source').value;
  if(ledger?.pending && originalRequest===result.originalRequest)return revealReview();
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
    ledger = createLedger(data); result = data; savedId = null; questionId=null; $('reply').value=''; clearDraft(); render(); notice('Analysis ready for review.');
    if (intakeKey && !identity) persistDraft();
    if (walkthrough && originalRequest === samples.bakery) {
      const choices = walkthrough;
      walkthrough = null;
      if(launch.get('built')==='1'){
        const task=result.checklist.find(item=>/^online payments$/i.test(item.title));
        if(task){task.completed=true;render();}
      }
      $('example-reply').click();
      await previewReply();
      if (ledger?.pending) {
        for (const change of ledger.pending.changes) {
          change.declined = choices[change.kind === 'removal' ? 0 : 1] === '0';
        }
        if(launch.get('estimate')==='1' && choices!=='00')startPricing(true);
        else {renderRevision();persistDraft();}
        showReview = true;
      }
    } else if (window.matchMedia('(max-width:1000px)').matches) {
      $('review-panel').scrollIntoView({block:'start'});
    }
  } catch (err) { notice(err.name==='TimeoutError'?'Analysis timed out. Your request is still here. Try again.':err.message || 'Analysis failed. Please retry.'); }
  finally {
    busy = false;
    $('studio').inert = false;
    if (showReview) revealReview();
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
  await saveList([{id,title:project?.title || result.projectTitle,result,ledger,questionId,reply:$('reply').value,editedBrief:$('brief').value,notes:$('notes').value,savedAt:new Date().toISOString()},...list.filter(p=>p.id!==id)]);
  savedId = id; reviewBaseline = reviewState(); notice(identity?.demo?'Saved for this demo session.':'Project saved on this device.');
});
function showHistory() {
  historyAction(list => {
    const rows = list.map(p => {
      const row = el('div',undefined,'saved-row');
      const actions = el('div',undefined,'actions');
      actions.append(button('Open',()=>{
        if (!confirmOpenProject()) return;
        result=p.result; ledger=p.ledger ?? createLedger(result); questionId=p.questionId; $('reply').value=p.reply ?? ''; savedId=p.id; $('source').value=result.originalRequest; $('sample').value='';
        render(p.editedBrief,p.notes); clearDraft(); persistDraft(); $('history-dialog').close(); showWorkspaceStart();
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
$('history').disabled=false;
$('clear-history').onclick = async () => {
  if (!confirm(identity?.demo?'Clear this demo session’s saved projects?':'Clear saved projects for the current profile or guest workspace?')) return;
  try { if(identity) await saveList([]); else localStorage.removeItem(historyKey); savedId = null; showHistory(); }
  catch { notice('Browser storage is unavailable.'); }
};
$('close').onclick = () => $('history-dialog').close();
const reviewExample = $('requirements').cloneNode(true);
$('new').onclick = () => {
  if ($('source').value && !confirm('Start a new request? Unsaved edits will be cleared.')) return;
  stopLive?.();channel?.close();
  clearDraft(); ledger=null; questionId=null; $('reply').value=''; result=null; savedId=null; reviewBaseline='';
  $('input-form').reset();
  for(const id of ['brief','notes']) $(id).value='';
  for(const id of ['summary','controls','studio','evidence-wrap','stale-note']) $(id).hidden=true;
  $('studio-empty').hidden=false;
  $('requirements').replaceChildren(...reviewExample.cloneNode(true).childNodes);
  for(const id of ['checklist','questions','sections','evidence']) $(id).replaceChildren();
  walkthrough = null;
  if (intakeKey) {
    if(!identity) try { sessionStorage.removeItem(intakeKey); } catch { notice('Tab storage is unavailable.'); }
    intakeKey = null;
  }
  draftKey = guestKey;
  if (location.protocol === 'file:') history.replaceState({blankRequest:true},'',location.href.split('#')[0]);
  else history.replaceState(null,'',location.pathname);
  document.querySelectorAll('.panel .pad').forEach(panel => { panel.scrollTop = 0; });
  updateSource();
  $('source').focus({preventScroll:true});
  window.scrollTo({top:0,behavior:'instant'});
};
for (const link of document.querySelectorAll('.jump a, .studio-jump a')) {
  link.addEventListener('click', () => {
    const target = document.querySelector(link.hash);
    if (!target || target.closest('[hidden]')) return;
    if (target.tabIndex < 0) target.tabIndex = -1;
    target.focus({preventScroll:true});
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      target.animate([{boxShadow:'inset 0 0 0 3px #cd6539'}, {boxShadow:'inset 0 0 0 3px transparent'}],{duration:850});
    }
  });
}
updateSource();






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
  if(active.demo){active.value=structuredClone(value);return;}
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
  $('account-open').hidden=visible;
  $('workspace-main').hidden=visible;
  $('workspace-nav').hidden=visible;
  if(visible)stopLive?.();
  if(!visible)return;
  const create=mode==='register' && !identity;
  $('demo-card').hidden=create || Boolean(identity);
  $('account-description').textContent=identity?.demo?'This demo resets on sign-out or refresh.':'Personal profiles stay encrypted in this browser. Reloading locks your profile.';
  $('auth-handle').pattern=create?'[a-zA-Z0-9_]{3,32}':'[a-zA-Z0-9_]{3,32}|demo[.]review';
  $('auth-handle').title=create?'Use 3–32 letters, digits or underscores.':'Enter your local username or demo.review.';
  $('auth-form').hidden=Boolean(identity);
  $('profile-form').hidden=!identity;
  $('register-advice').hidden = !create;
  $('name-wrap').hidden=!create;
  $('auth-name').required=create;
  $('auth-password').minLength=create?12:1;
  $('auth-password').autocomplete=create?'new-password':'current-password';
  $('auth-title').textContent=identity?'Your profile':create?'Create your profile':'Sign in';
  $('auth-submit').textContent=create?'Create profile':'Sign in';
  $('auth-switch').textContent=create?'Already registered? Sign in':'Create a local profile';
  $('auth-error').textContent='';
  if(identity){
    $('profile-name').textContent=identity.value.name;
    $('profile-handle').textContent=identity.handle;
    $('profile-count').textContent=identity.value.projects.length + (identity.value.projects.length === 1 ? ' saved project' : ' saved projects');
  }
  $('auth-title').focus({preventScroll:true});
  window.scrollTo({top:0,behavior:'instant'});
}
$('account-open').onclick=()=>{location.hash=identity?'profile':'login';accountScreen();};
$('auth-switch').onclick=()=>{$('auth-password').value='';location.hash=location.hash==='#register'?'login':'register';};
$('guest-return').onclick=()=>{
  location.hash='workspace';
  accountScreen();
  showWorkspaceStart();
};
const [demoHandle,demoPassword]=Array.from($('demo-card').querySelectorAll('code'),node=>node.textContent);
async function openDemo(){
  if(busy || revisionBusy) throw Error('Wait for the current review to finish.');
  if(!confirmOpenProject())return;
  async function analyzeSample(originalRequest){
    const response=await requestService('/api/analyze',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({originalRequest,consent:false})});
    if(!response.ok)throw Error('The sample could not load. Please try again.');
    return response.json();
  }
  const reply='Please drop online payments. Add a newsletter signup.';
  const [sample,change]=await Promise.all([analyzeSample(samples.bakery),analyzeSample(reply)]);
  const proposed=propose(createLedger(sample),change);
  if(!proposed.pending || !['#login','#profile'].includes(location.hash))return;
  const payment=sample.checklist.find(task=>/^online payments$/i.test(task.title));
  if(payment)payment.completed=true;
  const project={id:sample.analysisId,title:'Bakery website · change request',result:sample,ledger:proposed,reply,notes:'',editedBrief:sample.generatedBrief};
  identity={demo:true,sampleId:sample.analysisId,handle:demoHandle,value:{name:'Demo reviewer',projects:[structuredClone(project)]}};
  result=sample; ledger=proposed; savedId=project.id; questionId=null;
  $('auth-form').reset();
  $('input-form').reset();
  $('sample').value='bakery';
  $('source').value=sample.originalRequest;
  $('reply').value=reply;
  $('save').textContent='Save in demo session';
  $('privacy-notice').textContent='Demo saves clear on refresh or sign-out. Use sample information only.';
  $('history').textContent='Demo projects';
  $('history-dialog').querySelector('h2').textContent='Demo projects';
  $('history-notice').textContent='Demo projects disappear when you refresh or sign out.';
  $('account-open').textContent='Demo profile';
  location.hash='workspace';
  accountScreen();
  render();
  showWorkspaceStart();
  if(launch.get('estimate')==='1'){
    startPricing(true);
    showStudioSection(pricePanel);
  }
}
$('demo-open').onclick=()=>signIn(true);
$('auth-form').onsubmit=event=>{
  event.preventDefault();
  return signIn(false);
};
async function signIn(shortcut){
  if(identity || $('auth-submit').disabled)return;
  const create=location.hash==='#register';
  const handle=shortcut?demoHandle:$('auth-handle').value.trim().toLowerCase();
  const slot=accountPrefix+handle;
  const controls=[$('auth-submit'),$('demo-open'),$('auth-switch'),$('guest-return')];
  controls.forEach(control=>control.disabled=true);
  $('auth-error').textContent='';
  try{
    if(handle===demoHandle){
      if(create || (!shortcut && $('auth-password').value!==demoPassword))throw Error('Check your username and password.');
      await openDemo();
      return;
    }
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
    identity=active; if(result) renderRevision();
    savedId=null;
    $('auth-password').value='';
    $('account-open').textContent='Profile';
    $('history-notice').textContent='Your saved projects are encrypted in this browser profile.';
    location.hash='profile';accountScreen();
  }catch(e){$('auth-error').textContent=e.name==='OperationError'?'Check your username and password.':e.message;}
  finally{controls.forEach(control=>control.disabled=false);}
}
$('sign-out').onclick=()=>{
  if(!confirmReplace())return;
  identity=null;
  location.replace(location.pathname+'#login');
  location.reload();
};
window.addEventListener('hashchange',accountScreen);
accountScreen();



function clearDraft() {
  if (!identity) try { draftStorage().removeItem(draftKey); } catch { notice('Browser storage unavailable.'); }
}
function persistDraft() {
  if (identity || !ledger) return;
  if (!(intakeKey || ledger.pending || ledger.history.length || $('reply').value || questionId)) return clearDraft();
  try {
    draftStorage().setItem(draftKey, JSON.stringify({ledger,result,savedId,questionId,reply:$('reply').value,brief:$('brief').value,notes:$('notes').value}));
  } catch { notice('Browser storage is full or unavailable. Keep this tab open and export the brief.'); }
}
function showChanges(changes) {
  return changes.map(change => {
    const article=el('article');
    article.append(el('small',displayName(change.kind)),el('h4',change.title),el('p',change.reason));
    if(change.affected?.length) article.append(el('p','Affected decisions · ' + change.affected.join(' · ')));
    if(change.before) article.append(el('p','Previous scope · '+change.before.title));
    for(const ev of change.after.evidence.filter(e=>e.verificationStatus==='VERIFIED'))
      article.append(button('“'+ev.quote+'” ↗',()=>highlight(ev,change.after.status)));
    return article;
  });
}
function projectedScope(approvedLedger) {
  const next = currentAnalysis(approvedLedger);
  for (const task of next.checklist) {
    task.completed = result.checklist.find(old => old.id === task.id)?.completed ?? false;
  }
  for (const question of next.questions) {
    const old = result.questions.find(item => item.id === question.id);
    if (old) {
      question.question = old.question;
      question.status = old.status;
    }
  }
  return next;
}

function describeChange(change) {
  if (change.after.status !== 'CONFIRMED') return 'Clarify · '+change.title;
  if (change.kind === 'removal' && change.before?.modality === 'REQUIRED') return 'Remove ' + change.before.title;
  if (change.before?.modality === 'NEGATED' && change.after.modality === 'REQUIRED') return 'Reinstate ' + change.title;
  if (change.kind === 'addition' && change.after.status === 'CONFIRMED') return 'Add ' + change.title;
  return change.title;
}

function calculateImpact(next, entry) {
  const lines = [];
  const removed = [];
  const line = (label, text) => lines.push({label,text});
  for (const change of entry.changes) {
    if (change.affected?.length) line('Affected decisions',change.affected.join(' · '));
    if (change.after.deferredSubject) line('Outside this release',change.title);
    if (change.after.protectedSubject) line('Scope unchanged',change.after.question);
  }
  for (const task of result.checklist) {
    const replacement = next.checklist.find(item => item.id === task.id);
    if (!replacement) {
      removed.push({id:task.id,title:task.title,completed:task.completed});
      line(task.completed ? 'Remove completed work' : 'Remove', task.title);
    } else if (task.title !== replacement.title) line('Revise', task.title + ' → ' + replacement.title);
  }
  for (const task of next.checklist) {
    if (result.checklist.some(item => item.id === task.id)) continue;
    const prior = ledger.history.findLast(row => row.receipt?.removed.some(old => old.id === task.id));
    const completed = prior?.receipt.removed.find(old => old.id === task.id)?.completed;
    line(completed ? 'Previously completed · verify before reuse' : 'Add', task.title);
  }
  for (const question of result.questions) {
    if (!next.questions.some(item => item.id === question.id)) {
      const stillOpen = next.requirements.some(r => 'q-' + r.id === question.id && r.status !== 'CONFIRMED');
      line(stillOpen ? 'Outside the top five' : 'Close question', question.question);
    }
  }
  next.questions.forEach((question, index) => {
    const previous = result.questions.findIndex(item => item.id === question.id);
    if (previous < 0) {
      const alreadyOpen = result.requirements.some(r => 'q-' + r.id === question.id && r.status !== 'CONFIRMED');
      line(alreadyOpen ? 'Now in the top five' : 'New question', question.question);
    }
    else if (index !== previous) line('Priority ' + (previous + 1) + ' → ' + (index + 1), question.question);
  });
  for (const change of entry.declined) {
    if (change.kind === 'removal' && change.before?.modality === 'REQUIRED' &&
        next.checklist.some(task => task.requirementId === change.before.id)) line('Keep in scope',change.before.title);
  }
  const count = (key,label) => {
    const from = result[key].length, to = next[key].length;
    return (from === to ? '' : from + ' → ') + to + ' ' + label + (to === 1 ? '' : 's');
  };
  const totals = count('checklist','deliverable') + ' in scope · ' + count('questions','priority question');
  return {totals,lines,removed};
}

function impactList(receipt) {
  if (!receipt.lines.length) return el('p','The checklist and question order stay the same.');
  const list = el('ul',undefined,'impact-list');
  for (const {label,text} of receipt.lines) {
    const item = el('li');
    if (label === 'Remove completed work') item.className = 'work-warning';
    item.append(el('strong',label),el('span',text));
    list.append(item);
  }
  return list;
}

const pricePanel=el('section');
pricePanel.id='scope-price';
$('scope-options').after(pricePanel);
const orderNumber=()=>'CO-'+freshCode().slice(0,12).toUpperCase();
function startPricing(sample=false){
  const p=ledger.pending;
  if(!p||p.offer)return;
  p.pricing={sample,budget:sample?'7000':'',number:orderNumber(),project:sample?'Bakery website':result.projectTitle.slice(0,100),currency:'INR',rate:sample?'1000':'',capacity:'8',date:'',qa:sample?'2':'0',
    hours:p.changes.map((_,i)=>sample?(i?'4':'3'):'')};
  renderRevision();persistDraft();
}
function reviewExceptions(p){
  if(!p?.response || !p.offer?.order || !p.pricing?.rules)return [];
  const {requires=[],priority=[]}=p.pricing.rules;
  const accepted=new Set(p.offer.items.filter((_,i)=>p.response.votes[i]==='Approve').map(item=>item.index));
  if(!accepted.size)return [];
  const warnings=[];
  for(const item of p.offer.items){
    const i=item.index,dep=requires[i];
    if(!accepted.has(i)){
      if(priority[i]==='required')warnings.push('Required work was not approved: '+item.label+'.');
    }else if(dep!=null && dep!=='' && !accepted.has(Number(dep))){
      const prerequisite=p.changes[Number(dep)];
      warnings.push(item.label+' requires '+(prerequisite?describeChange(prerequisite):'a missing change')+'. That prerequisite was not approved.');
    }
  }
  return warnings;
}
function renderPrices(){
  const editing=$('price-editor')?.open;
  pricePanel.replaceChildren();
  const p=ledger?.pending;
  if(!p)return;
  const draft=p.pricing;
  if(!draft){
    if(!p.offer && p.changes.some(c=>c.after.status==='CONFIRMED')){
      pricePanel.append(button('Estimate cost & delivery',()=>startPricing(Boolean(identity?.demo && result.analysisId===identity.sampleId && !ledger.history.length))));
    }
    return;
  }
  const guided=identity?.demo && draft.sample && launch.get('estimate')==='1';
  pricePanel.append(el('h4',guided?(p.response?'3 / 3 · Confirm the order':draft.restore?'2 / 3 · Review the quote':'1 / 3 · Fit the budget'):'Scope impact calculator'));
  const output=el('div');output.id='order-total';output.setAttribute('aria-live','polite');
  pricePanel.append(output);
  if(identity?.demo && draft.sample && !p.offer && result.analysisId===identity.sampleId){
    const preview=button('Review as client ↗',()=>clientLaunch.click());
    preview.id='priced-preview';
    pricePanel.append(preview,el('small',location.protocol==='file:'?'Decline payment removal and approve signup. Prepare the response, download JSON and load that file here.':'In the new tab, decline payment removal and approve signup. Return here to check the total.'));
  }
  if(p.offer){
    if(p.response){
      const approved=p.response.votes.includes('Approve');
      if(guided){
        for(const [i,item] of p.offer.items.entries()){
          if(p.response.votes[i]!=='Approve')pricePanel.append(el('small',p.response.votes[i]+' · '+item.label));
        }
        if(p.response.comment)pricePanel.append(el('p',p.response.name+' · '+p.response.comment,'response-summary'));
      }
      const warnings=reviewExceptions(p);
      if(warnings.length){
        pricePanel.append(el('p',warnings.join(' '),'conflict-warning'));
        const label=el('label'),check=el('input');
        check.type='checkbox';check.id='accept-exception';
        check.onchange=renderImpact;
        label.append(check,' I reviewed the exceptions and can deliver the approved items separately.');
        pricePanel.append(label);
      }
      if(guided && approved){
        const confirm=button('Apply reviewed choices',()=>$('approve-reply').click());
        confirm.id='tour-apply';
        pricePanel.append(confirm);
      }
      if(guided && (!approved||warnings.length)){
        if(!approved)pricePanel.append(el('p','No work approved. Keep the current brief and save the response in history.'));
        const record=button('Save response only',()=>$('reject-reply').click());
        record.id='tour-record';pricePanel.append(record);
      }
    }
    pricePanel.append(el('small',p.response?'Totals reflect client approvals.':'Prices locked for this review. Replace the link to edit.'));
  }else{
    const editor=guided?el('details'):pricePanel;
    if(guided){
      editor.id='price-editor';
      editor.open=Boolean(editing);
      editor.append(el('summary','Edit rates, hours & delivery date'));
      pricePanel.append(editor);
    }
    editor.append(el('small',draft.sample?'Example figures only. Edit any value.':'Enter the hourly rate and extra hours per change. Use 0 for included work.'));
    const grid=el('div',undefined,'price-grid');
    const field=(parent,title,key,index)=>{
      const label=el('label',title);
      const control=el(key==='currency'?'select':'input');
      if(key==='currency')for(const c of ['INR','USD','EUR','GBP'])control.add(new Option(c,c));
      else if(key==='project'){control.maxLength=100;control.placeholder='Project name';}
      else if(key==='date'){control.type='date';control.min='1900-01-01';control.max='2199-12-31';}
      else {control.inputMode='decimal';control.placeholder='0.00';control.maxLength=10;}
      control.id='price-'+key+(index??'');
      control.value=index===undefined?draft[key]:draft.hours[index];
      control.oninput=()=>{
        if(index===undefined)draft[key]=control.value;else draft.hours[index]=control.value;
        if(key==='currency'){draft.budget='';$('price-budget').value='';}
        renderImpact();persistDraft();
      };
      label.append(control);parent.append(label);
    };
    const budget=el('div');budget.id='budget-panel';
    field(budget,'Remaining budget (optional)','budget');
    $('order-total').after(budget);
    $('price-budget').value=draft.budget??'';
    $('price-budget').placeholder='No limit set';
    const feedback=el('div');feedback.id='budget-feedback';feedback.setAttribute('role','status');budget.append(feedback);
    const rules=el('details');rules.id='plan-rules';
    rules.append(el('summary','Priorities, dependencies & time limit'));
    const prefs=draft.rules??={priority:[],requires:[],days:''};
    const update=()=>{renderImpact();persistDraft();};
    const days=el('input');days.id='plan-days';days.inputMode='numeric';days.maxLength=4;days.placeholder='No limit';days.value=prefs.days;
    days.oninput=()=>{prefs.days=days.value;update();};
    const time=el('label','Maximum extra calendar days');time.append(days);rules.append(time);
    rules.append(el('small','Required items must fit together. Then maximize high priorities, changes that preserve finished work and total items. Ties favor lower cost. These preferences guide suggestions only.'));
    p.changes.forEach((change,i)=>{
      if(change.after.status!=='CONFIRMED'||change.declined)return;
      const row=el('div',undefined,'price-grid');
      const pick=(key,title,options)=>{
        const label=el('label',title),select=el('select');
        select.id='plan-'+key+i;
        for(const [value,name] of options)select.add(new Option(name,value));
        select.value=prefs[key][i]??'';
        select.onchange=()=>{prefs[key][i]=select.value;update();};
        label.append(select);row.append(label);
      };
      pick('priority','Priority',[['','Normal'],['high','High'],['required','Required']]);
      pick('requires','Requires',[['','None'],...p.changes.flatMap((c,j)=>j!==i&&c.after.status==='CONFIRMED'?[[String(j),describeChange(c)]]:[])]);
      rules.append(el('strong',describeChange(change)),row);
    });
    budget.append(rules);
    field(editor,'Project on the order','project');
    field(grid,'Currency','currency');field(grid,'Hourly rate','rate');
    editor.append(grid);
    const schedule=el('details');
    schedule.id='price-schedule';
    schedule.append(el('summary','Testing hours & delivery schedule'));
    const timing=el('div',undefined,'price-grid');
    field(timing,'Hours per day','capacity');field(timing,'Testing hours','qa');
    schedule.append(timing);
    field(schedule,'Original delivery date (optional)','date');
    p.changes.forEach((change,i)=>{
      if(!change.declined && change.after.status==='CONFIRMED')field(editor,describeChange(change)+' · hours','hours',i);
    });
    editor.append(schedule);
    schedule.append(el('small','Testing is added once. Extra time rounds up to whole calendar days. Estimates do not edit deadlines in the brief.'));
  }
  const actions=el('div',undefined,'actions');actions.id='order-actions';
  pricePanel.append(actions);
  if(!p.offer)pricePanel.append(button('Remove estimate',()=>{delete p.pricing;renderRevision();persistDraft();}));
}
function showBudget(p,offer){
  const draft=p.pricing, feedback=$('budget-feedback');
  if(!feedback || p.offer)return;
  const {order,items}=offer;
  const fmt=value=>money(order.currency,value);
  $('price-budget').parentElement.firstChild.textContent='Remaining budget · '+order.currency+' (optional)';
  const capped=Boolean(draft.budget?.trim());
  if(capped||draft.rules.days!==''||draft.rules.requires.some(v=>v)){
    const limit=capped?units(draft.budget,9999999):Number.MAX_SAFE_INTEGER;
    if(limit===null){
      feedback.append(el('small','Use 0 to 9,999,999 with up to two decimal places. Budget comparison paused.'));
    }else{
      const {included,plan,balance,over,late,issue}=budgetPlan(order,items,limit,draft.rules);
      if(issue)feedback.append(el('strong',issue));
      else if(!over&&!late)feedback.append(el('strong',capped?fmt(balance)+' remaining':'Within selected limits'));
      else{
        feedback.append(el('strong',[over?fmt(over)+' over budget':'',late?'Exceeds delivery limit':''].filter(Boolean).join(' · ')));
        if(!included.length)feedback.append(el('small','No selected change fits with testing. Adjust the scope or budget before sending.'));
        else{
          const labels=items.filter(i=>included.includes(i.index)).map(i=>i.label).join(', ');
          const deferred=items.filter(i=>!included.includes(i.index)).map(i=>i.completed && i.label.startsWith('Remove ')?'Keep '+i.label.slice(7):'Defer “'+i.label+'”').join('; ');
          feedback.append(el('div',labels+' · '+fmt(plan.amount)+' · +'+plan.days+' day'+(plan.days===1?'':'s')+(capped?' · '+fmt(balance)+' left':'')),
            el('small',deferred+'.'));
          const use=button('Use this selection',()=>{
            if(ledger.pending!==p||p.offer||$('source').value!==result.originalRequest)return;
            draft.restore=items.map(i=>i.index);
            p.changes.forEach((c,i)=>{c.declined=!included.includes(i);});
            renderRevision();persistDraft();showStudioSection(pricePanel);
          });
          use.id='use-budget';feedback.append(use);
        }
      }
    }
  }
  if(Array.isArray(draft.restore))feedback.append(button('Restore previous selection',()=>{
    if(p.offer||ledger.pending!==p)return;
    p.changes.forEach((c,i)=>{c.declined=!draft.restore.includes(i);});
    delete draft.restore;renderRevision();persistDraft();showStudioSection(pricePanel);
  }));
  const guide=$('priced-preview')?.nextElementSibling;
  if(guide && items.length>1 && $('use-budget'))guide.textContent='Use the suggested selection above, or review both changes at the full price.';
  if(guide && items.length===1)guide.textContent=location.protocol==='file:'?'Review the selected change, download the response JSON and load it here.':'Review the selected change in the new tab, then return the response here.';
}
function priceSelection(){
  const p=ledger.pending;
  const output=$('order-total');
  if(!p.pricing||!output)return true;
  const actions=$('order-actions');
  actions.replaceChildren();
  $('budget-feedback')?.replaceChildren();
  output.replaceChildren();
  try{
    const offer=p.offer??offerContents();
    const votes=p.response?.votes;
    const t=calculate(offer.order,offer.items,votes);
    output.append(el('small',offer.order.number+' · '+(votes?'Client selection':'Proposed change order')),
      el('strong',totals(offer.order,offer.items,votes)));
    offer.items.forEach((item,i)=>{
      if(!votes||votes[i]==='Approve')output.append(el('div',item.label+' · '+linePrice(offer.order,item.hours)));
    });
    if(t.qa)output.append(el('div','Testing · '+linePrice(offer.order,t.qa)));
    showBudget(p,offer);
    const status=votes?'Client response · pending owner review':'Proposed · pending approval';
    actions.append(button('Download change order',()=>downloadOrder(offer,votes,status,p.response)),
      button('Copy change order',()=>copy(orderText(offer,votes,status,p.response))));
    if(!p.offer)actions.append(button('Request client approval',()=>{toolsPanel.open=true;showStudioSection(toolsPanel);}));
    actions.append(el('small','Open the downloaded HTML file and print or save as PDF.'));
    return true;
  }catch(error){
    if($('price-editor'))$('price-editor').open=true;
    const schedule=$('price-schedule');
    const {capacity,qa,date}=p.pricing;
    if(schedule && (units(capacity,24)<100 || units(qa,1000)===null || (date && !$('price-date').checkValidity())))schedule.open=true;
    output.append(el('p',error.message,'conflict-warning'));return false;
  }
}
function renderImpact() {
  const panel = $('impact-preview');
  const expanded = panel.querySelector('details')?.open;
  panel.replaceChildren();
  if (!ledger?.pending) return;
  const stale = $('source').value !== result.originalRequest;
  $('scope-options').disabled = stale || Boolean(ledger.pending.response || ledger.pending.offer?.order);
  pricePanel.hidden=stale;
  $('client-tools').hidden=stale;
  if (stale) {
    $('approve-reply').disabled = true;
    const restore = button('Restore analyzed message', () => {
      if (!confirm('Replace the edited source with the message used for this analysis?')) return;
      $('source').value = result.originalRequest;
      updateSource();
    });
    panel.append(el('p','Your source changed. Restore the analyzed message or reanalyze before approving.'),restore);
    return;
  }
  const selected = ledger.pending.changes.filter(change => !change.declined);
  const skipped = ledger.pending.changes.length - selected.length;
  const waiting=(ledger.pending.offer?.codeHash && !ledger.pending.response?.verified)||(ledger.pending.offer?.order&&!ledger.pending.response);
  const priced=priceSelection();
  if($('priced-preview'))$('priced-preview').disabled=!priced || stale;
  $('approve-reply').disabled = !selected.length || Boolean(waiting) || !priced || Boolean(reviewExceptions(ledger.pending).length && !$('accept-exception')?.checked);
  if($('tour-apply'))$('tour-apply').disabled=$('approve-reply').disabled;
  const questionsOnly=selected.length>0 && selected.every(change=>change.after.status!=='CONFIRMED');
  $('approve-reply').textContent = ledger.pending.response ? 'Apply client approvals ('+selected.length+')' : questionsOnly ? 'Save for clarification' : skipped ? 'Approve selected (' + selected.length + ')' : 'Approve revision';
  $('reject-reply').textContent=ledger.pending.response?'Record without changing scope':'Reject revision';
  if(waiting)$('approve-reply').textContent=ledger.pending.offer.codeHash?'Awaiting verified response':'Awaiting client response';
  if(!priced)$('approve-reply').textContent='Finish or remove the estimate';
  if (!selected.length) {
    panel.append(el('p',ledger.pending.response?'No approvals. Record the response below to keep the current scope.':'Select a change to preview it, or reject the entire reply.'));
    return;
  }
  const preview = decide(ledger, true);
  const next = projectedScope(preview);
  const receipt = calculateImpact(next,preview.history.at(-1));
  panel.append(el('h4',questionsOnly?'Keep the current scope':'If you approve'), el('p',receipt.totals),impactList(receipt));
  if(selected.some(change=>change.after.protectedSubject))panel.prepend(el('p','Conflicting instructions. The disputed work stays as agreed. Ask the client to clarify before changing it.','conflict-warning'));
  const message = [
    questionsOnly?'Could you clarify the following before we change the brief?':'Could you confirm the following proposed scope changes?',
    ...ledger.pending.changes.map(change => {
      if (change.declined) {
        if (change.kind === 'removal' && next.checklist.some(task => task.requirementId === change.before?.id))
          return '- Keep ' + change.before.title + ' in scope for now. Deferred for discussion: its removal.';
        return '- Deferred for discussion: ' + describeChange(change);
      }
      if (change.after.protectedSubject) return '- '+change.after.question+' You wrote '+change.after.evidence.filter(ev=>ev.sourceText===ledger.pending.text).map(ev=>'“'+ev.quote+'”').join(' and ')+'.';
      if (change.after.status !== 'CONFIRMED') return '- Still to clarify: ' + change.title;
      if (change.after.deferredSubject) return '- Outside this release: ' + change.title;
      if (change.kind === 'removal') return '- Outside scope: ' + (change.before?.title || change.title);
      if (change.before?.modality === 'NEGATED') return '- Bring back into scope: ' + change.title;
      if (change.before?.id === change.after.id) return '- Keep in scope: '+change.title;
      if (change.before?.status === 'CONFIRMED') return '- Replace “' + change.before.title + '” with “' + change.title + '”.';
      return '- Include: ' + change.title;
    })
  ];
  const removed = receipt.removed.filter(task => task.completed);
  if(priced && ledger.pending.pricing){
    const offered=offerContents();
    message.push('Estimated change · '+totals(offered.order,offered.items,ledger.pending.response?.votes));
  }
  if (removed.length) message.push('', 'We have already completed ' + removed.map(task => task.title).join(', ') +
    '. How should we handle that work?');
  message.push('', questionsOnly?'We’ll keep the current scope until we hear from you.':'Please confirm before we update the brief.');
  const draft = el('details');
  draft.open = Boolean(expanded);
  const body = el('p', message.join('\n'), 'confirmation-text');
  draft.append(el('summary', 'Client confirmation draft'), body, button('Copy confirmation', () => copy(body.textContent)));
  panel.append(draft);
  if (hasCustomDraft()) panel.append(el('p','Your edited draft will be preserved. Review it against the approved scope before sharing.'));
}

function decisionStatus(entry,changes=entry.changes) {
  return entry.status==='approved' && changes.every(c=>c.after.status!=='CONFIRMED')?'Saved for clarification':displayName(entry.status);
}
function decisionRecord(entry, number) {
  const record = el('section',undefined,'decision-record');
  const {receipt} = entry;
  const heading = 'Revision ' + number + ' · ' + decisionStatus(entry);
  const time = new Date(entry.decidedAt).toLocaleString();
  const decisions = [
    ...entry.changes.map(change => decisionStatus(entry,[change]) + ' · ' + describeChange(change)),
    ...(entry.declined ?? []).map(change => 'Deferred · ' + describeChange(change))
  ];
  const summary = [heading,time,...decisions];
  if(entry.exceptions?.length){
    const warning='Owner accepted exceptions · '+entry.exceptions.join(' ');
    record.append(el('p',warning,'conflict-warning'));summary.push(warning);
  }
  if(entry.orderSnapshot){
    const snapshot=entry.orderSnapshot;
    const votes=entry.response?.votes;
    const state=entry.status==='approved'?(entry.response?'Applied after client review':'Owner approved · no client confirmation'):'Not applied';
    const label=state+' · '+time;
    const amount=totals(snapshot.order,snapshot.items,votes);
    record.append(el('h4',snapshot.order.number+' · '+state),el('p',(entry.status==='approved'?'Applied estimate · ':'Proposed only · ')+amount),
      button('Download recorded order',()=>downloadOrder(snapshot,votes,label,entry.response)));
    summary.push(orderText(snapshot,votes,label,entry.response));
  }
  record.append(el('small',time),...decisions.map(text => el('p',text)));
  if (receipt) {
    if (receipt.preservedDraft) record.append(el('p','Manual draft kept at approval. Check the wording before sharing.'));
    record.append(el('p',receipt.totals),impactList(receipt));
    summary.push(receipt.totals,...receipt.lines.map(row => row.label + ' · ' + row.text));
  }
  if(entry.response){
    const note=summaryText(entry.offer,entry.response);
    record.append(el('h4','Client response'),el('p',note,'response-summary'));
    summary.push('Client response',note);
    if(entry.response.comment && !ledger.pending)record.append(button('Review client comments',()=>{
      if(busy || revisionBusy || ledger.pending)return;
      if($('reply').value.trim()&&!confirm('Replace the current clarification with the client comments?'))return;
      questionId=null;
      $('reply').value=entry.response.comment;
      renderRevision();persistDraft();$('reply').focus();
    }));
  }
  record.append(button('Copy decision summary',()=>copy(summary.join('\n'))));
  return record;
}

// The sample operates on the real checklist. It never marks delivery on the user's behalf.
const sampleWork = el('label',undefined,'check sample-work');
const sampleBox = el('input');
sampleBox.type = 'checkbox';
sampleWork.append(sampleBox,'Sample scenario · Payments already built');
$('scope-options').before(sampleWork);
const paymentIndex = () => result.checklist.findIndex(task => /^online payments$/i.test(task.title));
sampleBox.onchange = () => {
  const box = $('checklist').querySelectorAll('input')[paymentIndex()];
  if (box && box.checked !== sampleBox.checked) box.click();
};
function syncSampleWork() {
  const index = paymentIndex();
  sampleWork.hidden = !ledger.pending || result.originalRequest !== samples.bakery || index < 0 ||
    !ledger.pending.changes.some(change => change.before?.id === result.checklist[index].requirementId && change.after.modality === 'NEGATED');
  sampleBox.checked = Boolean(result.checklist[index]?.completed);
}

function updateExample() {
  $('example-reply').hidden = result.originalRequest !== samples.bakery || Boolean(questionId || ledger.pending || ledger.history.length || revisionBusy || $('reply').value);
}
const toolsPanel=el('details');
toolsPanel.id='client-tools';
$('scope-options').before(toolsPanel);
const clientLaunch=el('a','Review as client ↗');
clientLaunch.id='client-launch';
clientLaunch.href='#clarifications';
clientLaunch.hidden=true;
clientLaunch.target='_blank';
clientLaunch.rel='noopener noreferrer';
const demoActions=el('div',undefined,'demo-actions');
$('review-shortcut').before(demoActions);
const remoteLaunch=button('Review on another device',()=>{
  const pending=ledger?.pending;
  if(!pending || pending.response || !identity?.demo)return;
  try{if(!pending.offer)prepareOffer(pending);}catch(e){notice(e.message);return;}
  toolsPanel.open=true;
  showStudioSection(toolsPanel);
  toolsPanel.querySelector('#listen-live')?.focus({preventScroll:true});
});
remoteLaunch.hidden=true;
demoActions.append($('review-shortcut'),clientLaunch,remoteLaunch);
let channel;
let previewToken;
function prepareOffer(pending,digest){
  const id=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
  const offer={version:1,id,...offerContents()};
  if(digest)offer.codeHash=digest;
  reviewLink(offer);
  pending.offer=offer;
  renderPrices();
  renderImpact();
  persistDraft();
  showClientTools();
}
clientLaunch.onclick=event=>{
  const pending=ledger?.pending;
  if(!pending || pending.response || !identity?.demo || $('source').value!==result.originalRequest){event.preventDefault();return;}
  try{
    if(!pending.offer)prepareOffer(pending);
    const target=new URL(toolsPanel.querySelector('a').href);
    if(pending.pricing?.sample && launch.get('estimate')==='1' && location.protocol!=='file:')target.searchParams.set('tour','1');
    clientLaunch.href=target.href;
    toolsPanel.open=true;
    revealReview();
  }catch(e){event.preventDefault();notice(e.message);}
};
function offerContents(){
  const contents={title:result.projectTitle,scope:result.checklist.map(t=>t.title),
    items:ledger.pending.changes.map(change=>({
      label:describeChange(change),
      before:change.before?.status==='CONFIRMED'?change.before.title:'',
      open:change.after.status!=='CONFIRMED',
      completed:result.checklist.some(t=>t.requirementId===change.before?.id && t.completed)
    }))};
  const p=ledger.pending;
  if(p.pricing){
    const d=p.pricing;
    contents.title=(d.project??result.projectTitle).trim();
    if(!contents.title)throw Error('Enter a project name for the change order.');
    const indices=p.offer?.order?p.offer.items.map(item=>item.index):p.changes.flatMap((c,i)=>c.declined?[]:[i]);
    if(!indices.length)throw Error('Select at least one change to estimate.');
    if(indices.some(i=>contents.items[i].open))throw Error('Deselect unclear changes before pricing them.');
    contents.items=indices.map(i=>{
      const change=p.changes[i];
      const quote=change.after.evidence.filter(e=>e.sourceText===p.text).map(e=>e.quote).join(' / ');
      return {...contents.items[i],index:i,hours:units(d.hours[i],1000),quote};
    });
    contents.order={number:d.number,currency:d.currency,rate:units(d.rate,1000000),capacity:units(d.capacity,24),qa:units(d.qa,1000),date:d.date};
    if(contents.order.rate===null)throw Error('Enter an hourly rate from 0 to 1,000,000 with up to two decimals.');
    if(contents.order.capacity<100)throw Error('Enter 1 to 24 hours per day.');
    if(contents.order.qa===null)throw Error('Enter 0 to 1,000 testing hours with up to two decimals.');
    if(contents.items.some(item=>item.hours===null))throw Error('Enter 0 to 1,000 hours for each line, including testing. Use up to two decimals.');
    calculate(contents.order,contents.items);
  }
  if(p.offer?.codeHash)contents.codeHash=p.offer.codeHash;
  return contents;
}
function showClientTools(){
  stopLive?.();
  const pending=ledger?.pending;
  channel?.close();
  channel=null;
  toolsPanel.replaceChildren();
  if(!pending){toolsPanel.open=false;return;}
  toolsPanel.append(el('summary',pending.response?'Client decisions received':pending.offer?'Review link & client response':'Get client approval'));
  const error=el('p');error.setAttribute('role','status');
  if(pending.response){
    toolsPanel.open=true;
    toolsPanel.append(el('p',summaryText(pending.offer,pending.response),'response-summary'),
      el('small',pending.response.verified?'The sender used the separate review code. Name and time are self-reported.':'Self-reported name and time. Verify with your client before applying. Declined items and requested edits stay out of the update.'));
    return;
  }
  const local=location.protocol==='file:' || ['localhost','127.0.0.1'].includes(location.hostname);
  toolsPanel.append(el('p',pending.pricing?'The link shares selected changes, quotes, rates, dates and current deliverables. Anyone with it can read them.':'The link includes all proposed changes and current deliverables, even unchecked items. Anyone with the link can read them. Check the preview before sharing.'));
  if(!pending.offer){
    const protect=button('Require a review code',()=>{
      const generated=el('input');generated.readOnly=true;generated.value=freshCode();
      generated.setAttribute('aria-label','New review code');
      const create=button('Create protected link',async()=>{
        try{
          const digest=await codeHash(generated.value);
          if(ledger?.pending===pending && !pending.offer && create.isConnected)prepareOffer(pending,digest);
        }catch(e){error.textContent=e.message;}
      });
      protect.replaceWith(el('p','Save this code before continuing. Send it through a separate trusted channel. You will need it again to verify the response. Lost codes require a new link.'),generated,button('Copy code',()=>copy(generated.value)),create,button('Cancel',showClientTools));
      basic.hidden=true;generated.select();
    });
    const basic=button('Create review link',()=>{
      try{prepareOffer(pending);}catch(e){error.textContent=e.message;}
    });
    toolsPanel.append(protect,basic,el('small','Standard links accept unverified replies. Codes protect responses, not the contents of the link.'),error);
    return;
  }
  const link=reviewLink(pending.offer);
  const preview=el('a','Preview as client ↗');
  preview.href=link;preview.target='_blank';preview.rel='noopener noreferrer';
  const actions=el('div',undefined,'actions');
  actions.append(button('Copy review link',()=>copy(link)),preview);
  if(location.protocol!=='file:' && window.isSecureContext && window.RTCPeerConnection){
    const status=el('p','Select Receive live, then copy the link to the other device. After preparing a reply there, choose Send live. PeerJS connects the browsers and may expose network addresses to each other.');
    status.setAttribute('aria-live','polite');
    let cancel;
    const start=button('Receive live',()=>{
      if(cancel){stopLive();return;}
      if(input.value.trim() && !confirm('Replace the current response when a live reply arrives?'))return;
      const prior=input.value;
      status.textContent='Connecting…';start.textContent='Stop listening';
      cancel=liveReturn(pending.offer,null,text=>{
        if(ledger?.pending!==pending || pending.response || !start.isConnected || input.value!==prior ||
          $('workspace-main').hidden || $('source').value!==result.originalRequest)return false;
        readResponse(text,pending.offer);
        importVersion++;input.value=text;toolsPanel.open=true;
        error.textContent='A live reply arrived. Check the response before applying any change.';
        notice('Client reply received. Open the review to check it.');
        return true;
      },(message,done)=>{
        status.textContent=message;
        if(done){cancel=null;start.textContent='Receive live';}
      });
    });
    stopLive=()=>{
      if(!cancel)return;
      cancel();cancel=null;start.textContent='Receive live';status.textContent='Listening stopped.';
    };
    start.id='listen-live';
    actions.append(start,status);
  }
  const input=el('textarea');input.rows=3;input.maxLength=50000;input.placeholder='Paste the client’s response here';input.setAttribute('aria-label','Client response');
  const file=el('input');file.type='file';file.accept='.json,.brreply,application/json';file.setAttribute('aria-label','Load client response file');
  let importVersion=0;
  input.oninput=()=>{importVersion++;file.value='';error.textContent='';};
  file.onchange=async()=>{
    const selected=file.files[0];if(!selected)return;
    const version=++importVersion;
    file.value='';
    if(selected.size>100000){error.textContent='Response file too large.';return;}
    try{
      let text=await selected.text();
      if(text.startsWith('BR1.'))text=await openReply(pending.offer,text,code.value);
      if(version!==importVersion || !file.isConnected)return;
      readResponse(text,pending.offer);
      input.value=text;error.textContent='File loaded. Check the response below.';
    }catch(e){if(version===importVersion)error.textContent='File not loaded. '+e.message;}
  };
  const code=el('input');code.type='password';code.autocomplete='off';
  code.setAttribute('aria-label','Original review code');
  const mailbox=el('div');
  if(pending.offer.codeHash && location.protocol!=='file:'){
    const collect=button('Check inbox',async()=>{
      if(collect.disabled || !pending.offer)return;
      if(input.value.trim()&&!confirm('Replace the current text with the latest valid inbox reply?'))return;
      const version=++importVersion;
      const secret=code.value;
      collect.disabled=true;error.textContent='Checking for encrypted replies…';
      try{
        const text=await inbox(pending.offer,null,secret);
        if(!collect.isConnected || ledger?.pending!==pending || pending.response || version!==importVersion)return;
        if(code.value!==secret){error.textContent='Code changed. Check again.';return;}
        input.value=text;error.textContent='Latest verified inbox reply loaded. Select Check response to inspect the choices.';
      }catch(e){if(version===importVersion)error.textContent=e.message;}
      finally{collect.disabled=false;}
    });
    mailbox.append(el('p','Owner offline? Enter the code to retrieve the latest encrypted reply from ntfy.sh within 12 hours. For an encrypted file, enter the code before choosing the file.'),collect);
    if(!identity?.demo)mailbox.append(button('Save pending review',()=>$('save').click()),el('small','Save before closing. Reopen this project from history on the same device.'));
  }
  const apply=button('Check response',async()=>{
    if(ledger.pending!==pending || $('source').value!==result.originalRequest)return;
    try{
      const response=readResponse(input.value,pending.offer);
      if(pending.offer.codeHash){
        const raw=input.value;
        await authenticate(pending.offer,response,code.value,JSON.parse(raw).proof);
        if(!apply.isConnected || ledger?.pending!==pending || pending.response || raw!==input.value || $('source').value!==result.originalRequest)return;
        response.verified=true;
      }
      if(JSON.stringify(pending.offer)!==JSON.stringify({version:1,id:pending.offer.id,...offerContents()}))throw Error('The checklist changed. Restore it or create a new link.');
      pending.response=response;
      pending.changes.forEach((change,i)=>{
        const position=pending.offer.order?pending.offer.items.findIndex(item=>item.index===i):i;
        change.declined=response.votes[position]!=='Approve';
      });
      renderRevision();updateSource();persistDraft();toolsPanel.querySelector('summary').focus();
      if(identity?.demo && pending.pricing?.sample)showStudioSection(pricePanel);
    }catch(e){error.textContent=e.message;}
  });
  const reset=button('Replace link',()=>{
    if(!confirm('Earlier links remain readable, but their responses will no longer match. Continue?'))return;
    delete pending.offer;if(pending.pricing)pending.pricing.number=orderNumber();
    renderRevision();persistDraft();
  });
  toolsPanel.append(actions,el('small',local?'Local preview only. Use the public site to share across devices.':identity?.demo?'Keep this demo tab open until the response returns.': 'Save the project now so you can reopen the same review.'),
    el('p','Check the received reply here, or paste a response or load a file from the client.'),input,file,
    ...(pending.offer.codeHash?[el('small','Enter the original review code before loading an encrypted file or checking the inbox.'),code,mailbox]:[]),apply,reset,error);
  if(location.protocol!=='file:' && typeof BroadcastChannel==='function'){
    previewToken??=crypto.randomUUID();
    const route=new URL(link);
    route.hash+='&preview='+previewToken;
    preview.href=route.href;
    const bus=new BroadcastChannel('briefready:'+pending.offer.id+':'+previewToken);
    channel=bus;
    bus.onmessage=({data})=>{
      if(channel!==bus || ledger?.pending!==pending || pending.response || typeof data!=='string' || $('source').value!==result.originalRequest)return;
      try{readResponse(data,pending.offer);}catch{return;}
      importVersion++;
      input.value=data;
      toolsPanel.open=true;
      error.textContent='Response received from the preview. Select Check response to review the choices.';
      bus.postMessage({received:true});
      if(!$('workspace-main').hidden){
        if(identity?.demo && pending.pricing?.sample){apply.before(error);apply.scrollIntoView({block:'center'});}
        else showStudioSection(toolsPanel);
        apply.focus({preventScroll:true});
      }
    };
  }
}
function renderRevision() {
  syncSampleWork();
  renderPrices();
  showClientTools();
  renderImpact();
  const pending=ledger.pending;
  $('scope-options').hidden = !pending || pending.changes.length < 2;
  $('scope-choices').replaceChildren(...(pending?.changes ?? []).map(change => {
    const label = el('label');
    const box = el('input');
    box.type = 'checkbox';
    box.checked = !change.declined;
    box.onchange = () => {
      change.declined = !box.checked;
      if(pending.pricing)delete pending.pricing.restore;
      renderPrices();
      if(pending.pricing)showClientTools();
      renderImpact();
      persistDraft();
    };
    label.append(box, el('span',describeChange(change)));
    return label;
  }));
  updateExample();
  $('revision-storage').textContent=identity?.demo?'Demo project. Changes clear on refresh or sign-out.':intakeKey && !identity ? 'This draft stays in this tab. Save on this device to keep it after closing.' : identity?'Save the project to keep this revision in your encrypted profile.':'Starting a clarification saves this guest draft unencrypted in this browser. New request clears the draft.';
  $('revision-review').hidden=!pending;
  $('reply').disabled=Boolean(pending) || revisionBusy;
  $('preview-reply').disabled=Boolean(pending) || revisionBusy;
  $('preview-reply').textContent=revisionBusy?'Comparing…':'Preview changes';
  $('revision-text').textContent=pending?.text ?? '';
  $('revision-changes').replaceChildren(...showChanges(pending?.changes ?? []));
  const target=result.questions.find(q=>q.id===questionId);
  $('answer-target').textContent=target?'Answering · '+target.question:'';
  $('cancel-answer').hidden=!target || Boolean(pending);
  const entries=ledger.history.map((entry,i)=>{
    const item=el('details');
    item.append(el('summary','Revision '+(i+1)+' · '+decisionStatus(entry)),decisionRecord(entry,i+1),
      el('blockquote',entry.text),...showChanges(entry.changes));
    if (entry.declined?.length) {
      item.append(el('h4',entry.response?'Declined or awaiting edits':'Deferred for discussion'));
      for (const change of entry.declined) {
        item.append(...showChanges([change]));
        const source = change.after.evidence.at(-1);
        if (source?.verificationStatus === 'VERIFIED' && source.sourceText === entry.text && !pending) {
          item.append(button('Revisit this change', () => {
            if (revisionBusy || busy) return;
            if ($('reply').value.trim() && !confirm('Replace the current clarification with this earlier quote?')) return;
            questionId = null;
            $('reply').value = source.quote;
            renderRevision();
            persistDraft();
            $('reply').focus();
            notice('Review the quoted wording, then preview it against today’s scope.');
          }));
        }
      }
    }
    return item;
  });
  $('revision-history').replaceChildren(...(entries.length?entries.reverse():[el('p','No decisions recorded yet.')]));
}
$('example-reply').onclick=()=>{
  if ($('reply').value) return;
  $('reply').value='Please drop online payments. Add a newsletter signup.';
  $('reply').dispatchEvent(new Event('input',{bubbles:true}));
  $('preview-reply').focus();
};
$('reply').addEventListener('input',()=>{ if (ledger) updateExample(); });
$('cancel-answer').onclick=()=>{questionId=null; renderRevision();persistDraft();};
$('studio').addEventListener('input',persistDraft);
$('checklist').addEventListener('change', () => { if (ledger?.pending) { syncSampleWork(); renderImpact(); } });
$('studio').addEventListener('change',persistDraft);
$('preview-reply').onclick = async () => {
  if (busy) return;
  await previewReply();
  if (ledger?.pending) revealReview();
};
async function previewReply() {
  if(!ledger || revisionBusy || ledger.pending) return;
  const text=$('reply').value.trim();
  if(!text || text.length>maxLength) return notice('Enter a clarification between 1 and '+maxLength+' characters.');
  if($('source').value!==result.originalRequest) return notice('Reanalyze the changed request before adding a clarification.');
  const startingLedger=ledger;
  const startingQuestion=questionId;
  revisionBusy=true;
  renderRevision();
  try {
    const response=await requestService('/api/analyze',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({originalRequest:text,consent:false})});
    const data=await response.json();
    if(!response.ok) throw Error(data.error || 'Could not analyze clarification.');
    if(ledger!==startingLedger) return;
    if(questionId!==startingQuestion || $('reply').value.trim()!==text || $('source').value!==result.originalRequest)
      return notice('The request or question changed. Preview the reply again.');
    const next=propose(ledger,data,questionId);
    if(!next.pending) return notice('No new evidence found. Use a specific requirement, budget, date or exclusion. Previously reviewed replies are already in history.');
    ledger=next;
    notice('');
    persistDraft();
  } catch(error) { notice(error.message || 'Unable to compare the reply. Try again.'); }
  finally {
    revisionBusy = false;
    if (ledger) {
      renderRevision();
      updateSource();
    }
  }
}
function reviewRevision(approve) {
  if(approve && ledger?.pending?.offer?.codeHash && !ledger.pending.response?.verified)return notice('Verify the client response first.');
  if(!ledger?.pending || busy) return;
  if(approve && reviewExceptions(ledger.pending).length && !$('accept-exception')?.checked)return notice('Check the missing prerequisites before applying.');
  if(approve && ledger.pending.offer?.order && !ledger.pending.response)return notice('Check the client response first.');
  let snapshot;
  if(ledger.pending.pricing){
    try{snapshot=ledger.pending.offer??offerContents();}catch(e){if(approve)return notice(e.message);}
  }
  if(approve && ledger.pending.response && JSON.stringify(ledger.pending.offer)!==JSON.stringify({version:1,id:ledger.pending.offer.id,...offerContents()}))
    return notice('The checklist changed. Restore its completion status or record the response without changing scope.');
  if (approve && $('source').value !== result.originalRequest) return notice('Reanalyze the changed source before approval.');
  const notes=$('notes').value;
  const custom=hasCustomDraft() || !approve ? $('brief').value : undefined;
  const reviewed = decide(ledger,approve);
  if (reviewed === ledger) return;
  if(snapshot)reviewed.history.at(-1).orderSnapshot=snapshot;
  if(approve && reviewExceptions(ledger.pending).length)reviewed.history.at(-1).exceptions=reviewExceptions(ledger.pending);
  if (approve) {
    const next = projectedScope(reviewed);
    const entry = reviewed.history.at(-1);
    entry.receipt = calculateImpact(next,entry);
    entry.receipt.preservedDraft = custom !== undefined;
    result = next;
  }
  ledger=reviewed;
  questionId=null; $('reply').value='';
  const baseline=reviewBaseline;
  render(custom ?? draftWithQuestions(),notes);
  reviewBaseline=baseline;
  notice('');
  persistDraft();
  const latest = $('revision-history').firstElementChild;
  $('revision-history').parentElement.open = latest.open = true;
  latest.querySelector('summary').focus({preventScroll:true});
  showStudioSection(latest);
}
$('approve-reply').onclick=()=>reviewRevision(true);
$('reject-reply').onclick=()=>reviewRevision(false);
try {
  const saved=JSON.parse(draftStorage().getItem(draftKey));
  if(!approvalDemo && saved?.ledger?.version===1 && !busy && (!launchSample || (performance.getEntriesByType('navigation')[0]?.type === 'reload' && saved.result.originalRequest === samples[launchSample]))) {
    walkthrough = null;
    ledger=saved.ledger; result=saved.result; questionId=saved.questionId; savedId=saved.savedId;
    $('source').value=result.originalRequest; $('reply').value=saved.reply ?? '';
    render(saved.brief,saved.notes);
  }
} catch {
  ledger=null;result=null;savedId=null;questionId=null;
  for(const id of ['summary','controls','studio','evidence-wrap','stale-note']) $(id).hidden=true;
  $('studio-empty').hidden=false;
  $('requirements').replaceChildren(...reviewExample.cloneNode(true).childNodes);
  reviewBaseline='';
  $('reply').value='';
  notice('Unable to restore the guest revision. Start a new request.');
}

if (intakeKey && !ledger) {
  try {
    const message = sessionStorage.getItem(intakeKey);
    if (message) {
      $('source').value = message;
      updateSource();
      $('input-form').requestSubmit();
    } else {
      notice('This request belongs to another tab or has expired. Paste the message here to start again.');
    }
  } catch { notice('Tab storage is unavailable. Paste your request here.'); }
}
if (ledger?.pending && !$('workspace-main').hidden && !location.hash) showWorkspaceStart();
if (!ledger && (launchSample === 'web' || launchSample === 'bakery')) {
  $('sample').value = launchSample;
  $('sample').dispatchEvent(new Event('change'));
  $('input-form').requestSubmit();
}
if(approvalDemo && !ledger && !intakeKey)signIn(true);
