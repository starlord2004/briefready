// Local audit trail. Only accepted revisions participate in the current brief.
const copy = value => JSON.parse(JSON.stringify(value))
const normalize = value => value.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[.!]+$/, '')
const sameSubject = (left, right) => {
  if (left.category !== right.category) return false
  if (['Budget', 'Timeline'].includes(left.category)) return true
  const pages = /^pages?(?:\s*:| are | include )/i
  if (left.category === 'Project scope' && pages.test(left.title) && pages.test(right.title)) return true
  const subject = title => normalize(title)
    .replace(/^(?:maybe |possibly |optionally |consider )(?:add(?:ing)? |includ(?:e|ing) |enable |implement )?/, '')
    .replace(/^(?:no |exclude |do not (?:include|add|implement|build|enable) )/, '')
    .replace(/ (?:is|are) (?:excluded|out of scope|not required|not needed)$/, '')
    .replace(/^(?:log[ -]?in|authentication|user accounts?)$/, 'login')
    .replace(/^(?:online |card )?payments?$/, 'payment')
    .replace(/^(?:\w+[ -]page )(?=.*website)/, '')
  return subject(left.protectedSubject ?? left.deferredSubject ?? left.title) === subject(right.protectedSubject ?? right.deferredSubject ?? right.title)
}

function differentCommitment(before, after) {
  if (before.modality !== after.modality) return true
  if (before.id === after.id) return false
  const constraint = r => {
    const title = normalize(r.title)
    if (r.category === 'Budget') {
      const amount = /^(?:the )?budget\s*(?:is|of|:)?\s*([$£€₹]|usd|eur|gbp|inr)\s*([\d,]+(?:\.\d+)?)$/.exec(title)
      if (amount) return amount[1]+amount[2].replaceAll(',','')
    }
    if (r.category === 'Timeline') return title.replace(/^(?:launch|delivery|deadline|deliver) (by|on) /, '$1 ')
    return title
  }
  return constraint(before) !== constraint(after)
}
export function createLedger(analysis) {
  return {version:1, original:copy(analysis), history:[], pending:null}
}

function applied(ledger) {
  const items = new Map(copy(ledger.original.requirements).map(r => [r.id,r]))
  for (const entry of ledger.history.filter(row => row.status === 'approved')) {
    for (const change of entry.changes) {
      if (change.after.status !== 'CONFIRMED' && (items.get(change.after.id)?.status === 'CONFIRMED' ||
          items.get(change.before?.id)?.status === 'CONFIRMED')) continue
      if (change.before) items.delete(change.before.id)
      for (const prior of change.superseded || []) items.delete(prior.id)
      items.set(change.after.id,copy(change.after))
    }
  }
  const active=[...items.values()]
  if(active.some(r=>r.status==='CONFIRMED' && r.modality==='NEGATED' && /\b(?:payments?|checkout)\b/i.test(r.title)))return active.filter(r=>r.title!=='Payment provider decision'||r.status!=='MISSING')
  return active
}

function contextualReply(text, target, current) {
  const phrase = text.trim().replace(/[.!]$/, '').trim()
  const names = phrase.split(/,\s*(?:and\s+)?|\s+and\s+/i)
  const pageName = /^(?:home|about(?: us)?|contact(?: us)?|services|pricing|portfolio|shop|blog|faq|products|gallery|team|menu|careers|testimonials|bookings?|news|support)$/i
  if (target?.title === 'Page list' && names.length > 1 && names.every(name => pageName.test(name))) {
    const start = text.indexOf(phrase)
    return {...target,id:'answer-'+target.id,title:'Pages: '+phrase,description:phrase,origin:'SOURCE',
      modality:'REQUIRED',status:'CONFIRMED',question:undefined,explanation:'Explicit page list supplied for the selected decision.',
      evidence:[{quote:phrase,start,end:start+phrase.length,verificationStatus:'VERIFIED',verificationReason:'Exact answer span.'}]}
  }
  const removed = /^(?:(?:please |let['’]s )?(?:remove|drop)|we no longer need) (?:the )?([\w -]+)$/i.exec(phrase)
  const takeOff = /^(?:please )?take (?:the )?([\w -]+) off (?:the |our )?(?:list|checklist|scope|brief)$/i.exec(phrase)
  const subject = removed?.[1] ?? takeOff?.[1]
  const removedItem = subject && current.find(r => r.status === 'CONFIRMED' && r.modality === 'REQUIRED' &&
    sameSubject(r,{title:subject,category:r.category}) && ['Functional requirements','Deliverables'].includes(r.category))
  const providerAnswer=target?.title==='Payment provider decision' &&
    /^(?:(?:use|go with|we chose|we will use) )?(?:stripe|razorpay|paypal|square|payu|cashfree)(?: for (?:checkout|payments))?$/i.test(phrase)
  const visualAnswer=target?.category==='Design' &&
    /^(?:use|follow|match) (?:the |our )?(?:existing |current )?(?:brand guide(?:lines)?|design system|style guide|approved mockup)$/i.test(phrase)
  const budgetAnswer = target?.category === 'Budget' && /^(?:[$£€₹]|(?:USD|EUR|GBP|INR)\s+)\s*\d[\d,]*(?:\.\d{1,2})?(?:\s+(?:total|maximum))?$/i.test(phrase)
  const dateAnswer = target?.category === 'Timeline' && /^\d{4}-\d{2}-\d{2}$/.test(phrase) &&
    !Number.isNaN(Date.parse(phrase)) && new Date(phrase).toISOString().startsWith(phrase)
  if (!removedItem && !budgetAnswer && !dateAnswer && !providerAnswer && !visualAnswer) return null
  const base = removedItem || target
  const title = removedItem ? 'No '+removedItem.title : providerAnswer?'Payment provider: '+phrase:visualAnswer?'Design: '+phrase:(budgetAnswer ? 'Budget: ' : 'Delivery deadline: ')+phrase
  const explanation = removedItem ? 'The client explicitly requested removal of an existing item.' : 'Explicit answer to the selected decision.'
  const start = text.indexOf(phrase)
  return {...base,id:removedItem ? 'exclusion-'+base.id : 'answer-'+base.id,title,description:title,origin:'SOURCE',
    modality:removedItem ? 'NEGATED' : 'REQUIRED',status:'CONFIRMED',question:undefined,explanation,verificationNotes:[explanation],
    evidence:[{quote:phrase,start,end:start+phrase.length,verificationStatus:'VERIFIED',verificationReason:'Exact reply span.'}]}
}
export function downstreamTitles(requirement, requirements) {
  if (!requirement) return []
  const titles = requirements.filter(item => item.id !== requirement.id && item.status !== 'CONFIRMED' &&
    requirement.downstream?.includes(item.category)).map(item => item.title)
  if (requirement.title === 'Page list') titles.unshift('Navigation structure')
  return [...new Set(titles)]
}

function groupedRemoval(row,current) {
  const span = row.evidence[0]
  if (row.evidence.length !== 1 || span.verificationStatus !== 'VERIFIED') return [row]
  const text = span.quote.trim()
  const list = /^(?:please )?(?:remove|drop|exclude|we no longer need) (.+)$/i.exec(text)?.[1]
    ?? /^no (.+?) (?:is|are) (?:required|needed)$/i.exec(text)?.[1]
  if (!list) return [row]
  const terms = list.split(/^(?:no |we no longer need )/i.test(text) ? /,\s*(?:and |or )?|\s+(?:and|or)\s+/i : /,\s*(?:and )?|\s+and\s+/i)
  if (terms.length < 2 || terms.length > current.length) return [row]
  const matches = terms.map(term=>contextualReply('Remove '+term.trim(),null,current))
  if (matches.some(item=>!item) || new Set(matches.map(item=>item.id)).size !== terms.length) return [row]
  return matches.map(item=>({...item,evidence:[copy(span)]}))
}

export function propose(ledger, replyAnalysis, questionId = null) {
  const text = replyAnalysis?.originalRequest
  const lastAccepted = ledger.history.findLast(row => row.status === 'approved')
  if (!text?.trim() || ledger.pending) return ledger
  const current = applied(ledger)
  if (lastAccepted) {
    const sameReply = normalize(lastAccepted.text) === normalize(text)
    const deferred = (lastAccepted.declined ?? []).filter(change=>{
      const quote = change.after.evidence.at(-1)?.quote
      return (sameReply || (quote && normalize(quote) === normalize(text))) &&
        (!change.before || current.some(item=>item.id===change.before.id)) &&
        !current.some(item=>item.id===change.after.id)
    })
    if (deferred.length) {
      const changes = deferred.map(change=>({...copy(change),declined:false}))
      return {...ledger,pending:{text:lastAccepted.text,questionId:null,resolvedQuestionId:null,changes}}
    }
    if (sameReply) return ledger
  }
  const target = current.find(r => 'q-'+r.id === questionId && r.status !== 'CONFIRMED')
  const changes = []
  const contextual = contextualReply(text,target,current)
  const sourceRows = contextual ? [contextual] : replyAnalysis.requirements.filter(r => r.origin === 'SOURCE')
    .flatMap(row=>groupedRemoval(row,current))
  const rows = sourceRows.map(row=>{
    const span = row.evidence[0]
    if (!contextual && row.impact!=='CRITICAL' && row.status === 'UNCLEAR' && row.evidence.length === 1 && span.verificationStatus === 'VERIFIED') {
      const removal = contextualReply(span.quote, null, current)
      if (removal) return {...removal, evidence:[copy(span)]}
    }
    return row
  })
  // Resolve collisions before matching any one claim to the approved scope.
  // One open question retains both quotes and has a separate ID from the baseline.
  const handled=new Set()
  for (const row of rows) {
    if(handled.has(row))continue
    let after = copy(row)
    const group=rows.filter(other=>sameSubject(row,other))
    const competing=group.length>1 && (group.some(other=>other.impact==='CRITICAL') ||
      group.some(other=>other.modality==='NEGATED') && group.some(other=>other.modality==='REQUIRED') ||
      group.filter(other=>other.status==='CONFIRMED').some(other=>row.status==='CONFIRMED' && differentCommitment(row,other)))
    if(competing){
      group.forEach(item=>handled.add(item))
      const baseline=current.find(item=>item.status==='CONFIRMED' && sameSubject(row,item))
      const subject=['Budget','Timeline','Project scope'].includes(row.category)?row.category.toLowerCase():
        (baseline?.deferredSubject ?? baseline?.title ?? group.find(item=>item.modality==='REQUIRED')?.title ?? row.title).replace(/^No /i,'')
      const question='Which instruction should apply to '+subject+'?'
      after={...after,id:'clarify-'+(ledger.history.length+1)+'-'+row.id,title:'Conflicting instructions for '+subject,
        description:question,question,status:'UNCLEAR',impact:'CRITICAL',modality:'UNSPECIFIED',protectedSubject:subject,
        deferredSubject:undefined,explanation:'The reply gives incompatible instructions. Current scope stays unchanged until clarified.',
        evidence:group.flatMap(item=>copy(item.evidence))}
    }
    after.evidence = after.evidence.map(e => ({...e, sourceText:text, sourceId:'reply-'+(ledger.history.length+1)}))
    if (!after.evidence.length || after.evidence.some(e => e.verificationStatus !== 'VERIFIED' || e.quote !== text.slice(e.start,e.end))) {
      after.status = 'UNCLEAR'
      after.explanation = 'The reply does not supply a verified source span.'
    }
    if(after.status==='CONFIRMED')delete after.protectedSubject
    const confirmed = after.status === 'CONFIRMED'
    const candidates = current.filter(r => sameSubject(r,after) && r.status !== 'MISSING')
    const existing = current.find(r => r.id === after.id && (confirmed || r.status!=='CONFIRMED'))
    const baseline=candidates.find(r=>r.status==='CONFIRMED')
    const missing = current.find(r => r.status === 'MISSING' && r.category === after.category &&
      (r.title !== 'Page list' || /\bpages?\b/i.test(after.title)))
    const targeted = target?.category === after.category && (contextual && after.id==='answer-'+target.id || (target.status === 'MISSING' ? target === missing : sameSubject(target,after)))
    let previous = existing || (confirmed && (baseline || (candidates.length === 1 ? candidates[0] : targeted ? target : missing))) || null
    const duplicate=previous && changes.find(change => change.before?.id === previous.id)
    if(duplicate && previous.status==='MISSING')previous=null
    else if(duplicate){
      duplicate.after.evidence.push(...after.evidence)
      continue
    }
    const superseded = confirmed ? candidates.filter(r => r.id !== previous?.id && r.impact === 'CRITICAL' && r.status === 'UNCLEAR' && (targeted || r.protectedSubject)) : []
    const conflict = superseded.length > 0 || Boolean(previous && previous.status === 'CONFIRMED' && differentCommitment(previous,after)) || row.impact === 'CRITICAL'
    const kind = after.status!=='CONFIRMED' ? 'clarification' : after.deferredSubject && previous ? 'modification' : after.modality === 'NEGATED' && confirmed ? 'removal' : previous ? 'modification' : 'addition'
    const reason = after.status === 'UNCLEAR' && after.question ? after.explanation :
      after.deferredSubject && conflict ? 'Phase conflict. '+after.explanation :
      conflict ? 'The reply conflicts with earlier scope. Compare both source statements before approving.' :
      after.status !== 'CONFIRMED' ? 'Retain the wording as an open decision.' :
      previous?.status === 'MISSING' ? 'The reply supplies a previously missing decision.' :
      existing ? 'The reply supplies additional evidence for this decision.' :
      kind === 'removal' ? 'Record an explicit scope exclusion.' : 'The reply adds a source-backed requirement.'
    if (previous) after.evidence.unshift(...copy(previous.evidence))
    if (competing && baseline) after.evidence.unshift(...copy(baseline.evidence))
    if (confirmed && baseline?.modality==='REQUIRED' && after.modality==='REQUIRED' &&
        /^(?:please )?(?:keep|retain|do not remove|don['’]t remove) /i.test(after.evidence.at(-1)?.quote??'') && baseline.id!==after.id) {
      after={...copy(baseline),evidence:after.evidence}
    }
    for (const prior of superseded) after.evidence.unshift(...copy(prior.evidence))
    const affected = previous && previous.status !== 'CONFIRMED' && after.status === 'CONFIRMED'
      ? downstreamTitles(previous,current) : []
    changes.push({kind,title:after.title,before:previous,after,reason,conflict,superseded,affected})
  }
  if (!changes.length) return ledger
  const resolvedQuestionId = target && changes.some(c => (c.before?.id === target.id || c.superseded.some(r => r.id === target.id)) && c.after.status === 'CONFIRMED') ? questionId : null
  return {...ledger,pending:{text,questionId,resolvedQuestionId,changes}}
}

export function decide(ledger, approve) {
  if (!ledger.pending || typeof approve !== 'boolean') return ledger
  const changes = ledger.pending.changes.filter(change => !approve || !change.declined)
  if (!changes.length) return ledger
  const declined = approve ? ledger.pending.changes.filter(change => change.declined) : []
  const resolvedQuestionId = changes.some(change => change.after.status==='CONFIRMED' && [change.before,...(change.superseded||[])].some(r=>r && 'q-'+r.id===ledger.pending.questionId))
    ? ledger.pending.resolvedQuestionId : null
  const entry = {...ledger.pending,changes,declined,resolvedQuestionId,
    status:approve?'approved':'rejected',decidedAt:new Date().toISOString()}
  return {...ledger,pending:null,history:[...ledger.history,entry]}
}

export function currentAnalysis(ledger) {
  const result = copy(ledger.original)
  const requirements = applied(ledger)
  const unresolved = requirements.filter(r => r.status !== 'CONFIRMED')
  const confirmed = requirements.filter(r => r.status === 'CONFIRMED' && r.modality === 'REQUIRED')
  const exclusions = requirements.filter(r => r.status === 'CONFIRMED' && r.modality === 'NEGATED')
  const questions = unresolved.map(r => {
    const dependents = unresolved.filter(other => other.id !== r.id && r.downstream?.includes(other.category))
    r.dependencies = dependents.map(other => other.id)
    const impact = Math.min(3, dependents.length)
    const original = result.questions.find(q => q.id === 'q-'+r.id)
    return {id:'q-'+r.id,category:r.category,question:r.question || original?.question || (r.impact==='CRITICAL'?'Which statement should govern '+r.category.toLowerCase()+'?':'What should the team agree about “'+r.title.slice(0,100)+'”?'),
      reason:r.impact==='CRITICAL'?r.explanation:r.contextReason??(dependents.length ? 'Informs '+[...new Set(dependents.map(x=>x.category.toLowerCase()))].join(', ')+'.' : r.explanation),
      priority:(r.impact==='CRITICAL'?18:r.contextReason && r.status==='UNCLEAR'?2:0)+(['HIGH','CRITICAL'].includes(r.impact)?9:6)+2*impact+(r.impact==='CRITICAL'?3:r.status==='MISSING'?2:1),
      relatedRequirementIds:[r.id,...r.dependencies],dependencyImpact:impact,status:'OPEN'}
  }).sort((a,b)=>b.priority-a.priority)
    .filter((q,index,all)=>all.findIndex(other=>other.question===q.question)===index).slice(0,5)
  const checklist = confirmed.filter(r=>['Functional requirements','Deliverables'].includes(r.category))
    .map(r=>({id:'task-'+r.id,requirementId:r.id,title:r.title,description:r.description,completed:false,origin:r.origin}))
  const categories = [...new Set(requirements.map(r=>r.category))]
  const categoryScores = Object.fromEntries(categories.map(c=>{
    const group = requirements.filter(r=>r.category===c)
    return [c,Math.round(100*group.filter(r=>r.status==='CONFIRMED').length/group.length)]
  }))
  const section = (label, lines) => [label,...(lines.length?lines.map(line=>'- '+line):['To be confirmed.'])].join('\n')
  const generatedBrief = [result.projectTitle,'Draft for client review',section('Confirmed deliverables',checklist.map(r=>r.title)),
    ...categories.filter(c=>!['Functional requirements','Deliverables'].includes(c)).map(c=>section(c,confirmed.filter(r=>r.category===c).map(r=>r.title))),
    section('Explicit exclusions',exclusions.map(r=>r.title)),section('Unresolved decisions',unresolved.map(r=>r.title)),
    section('Client questions',questions.slice(0,5).map(q=>q.question))].join('\n\n')
  return {...result,requirements,exclusions,questions,checklist,generatedBrief,missingDecisions:unresolved.filter(r=>r.status==='MISSING'),
    risks:unresolved.map(r=>({title:r.title,reason:r.explanation,description:r.explanation,requirementId:r.id,relatedRequirementIds:[r.id],severity:r.impact,evidence:r.evidence})),
    updatedAt:ledger.history.at(-1)?.decidedAt || result.updatedAt,
    readiness:{...result.readiness,categoryScores,applicableCategories:categories,score:Math.round(Object.values(categoryScores).reduce((a,b)=>a+b,0)/Math.max(1,categories.length)),
      criticalBlockers:unresolved.filter(r=>['CRITICAL','HIGH'].includes(r.impact)).map(r=>r.title)}}
}




