import { createHash, randomUUID } from 'node:crypto'

export type Status = 'CONFIRMED' | 'UNCLEAR' | 'MISSING'
export type Modality = 'REQUIRED' | 'OPTIONAL' | 'CONDITIONAL' | 'NEGATED' | 'PREFERENCE' | 'UNSPECIFIED'
export type Impact = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
export interface Evidence {
  quote: string
  start: number
  end: number
  verificationStatus: 'VERIFIED' | 'UNVERIFIED'
  verificationReason: string
}
export interface Requirement {
  id: string
  title: string
  category: string
  description: string
  status: Status
  modality: Modality
  origin: 'SYSTEM' | 'SOURCE'
  evidence: Evidence[]
  explanation: string
  verificationNotes: string[]
  impact: Impact
  question?: string
  deferredSubject?: string
  downstream?: string[]
  contextReason?: string
  dependencies: string[]
}
export interface Candidate { quote: string; start?: number; end?: number }
interface Rule { category: string; pattern: RegExp }

const features: Rule[] = [
  {category:'Deliverables', pattern:/\b(?:(?:[\d]+|one|two|three|four|five|six|seven|eight|nine|ten)[ -]page\s+)?(?:(?:e-commerce|ecommerce|portfolio|business|marketing|landing)\s+)?(?:(?:brochure|bilingual|multilingual|portfolio|business|marketing|e-commerce|ecommerce) (?:site|website)|website|web site|web app(?:lication)?|mobile app(?:lication)?|landing page|dashboard|online store|logo|brand guidelines|API|backend service|automation script|data dictionary|report)\b/gi},
  {category:'Functional requirements', pattern:/\b(?:contact form|(?:online |card )?payments?|user accounts?|login|log[ -]in|authentication|sign[ -]?up|checkout|shopping cart|search|newsletter(?: sign[ -]?up)?|(?:booking|reservation)(?: system| form| calendar)?|CSV export|(?:push|email|sms) notifications?|product catalog(?:ue)?)\b/gi},
]
const vague = /\b(?:modern|simple|clean|professional|user-friendly|fast|scalable|secure|affordable|ASAP|quickly|soon|high quality|similar to|like Amazon)\b/gi
const deadline = /\b(?:deadline|due|deliver(?:y)?|launch|finish|complete|go live|ready)\b.*?\b(?:\d{4}-\d{2}-\d{2}|(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2}(?:,?\s+\d{4})?|(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)|\d+\s+(?:days?|weeks?|months?))\b/i
const budget = /(?:\b(?:budget|spend|cost cap)\b[^\n]{0,30}(?:[$€£₹]|\b(?:USD|EUR|INR|GBP|Rs\.?)\s*)\s*[\d,]+(?:\.\d+)?(?:\s*(?:k|lakh|thousand))?)/i
const dateToken = /\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}(?:st|nd|rd|th)?\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)(?:\s+\d{4})?|(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2}|(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday))\b/gi
const ownership = /\b(?:we|client|our team|I|designer|developer)\s+(?:will|must|shall)\s+(?:provide|supply|write|deliver)\s+(?:the |all )?(?:copy|content|images|text|assets)\b/i
const hosting = /\b(?:we|client|our team|I|developer)\s+(?:will|must|shall)\s+(?:host|deploy|manage hosting)\b/i
const acceptance = /^(?:acceptance (?:criteria|test)|definition of done)\s*[:=]\s*\S|^(?:we (?:will )?accept|(?:the )?project is complete|(?:it is )?done)\s+(?:when|once)\s+\S/i
const pageList = /^(?:(?:(?:the|site)\s+)?pages?\s*(?:are\b|include\b|:)\s*\S|(?:use|include|build|create) (?:the )?(?:following )?pages\s*:?\s+\w[^.!?]*(?:,| and )\s*\w)/i
const websitePageList = /\bwebsite\s+containing\s+([\w -]+(?:,\s*[\w -]+)+\s+and\s+[\w -]+)$/i

function isExplicitNegativeList(clause:string) {
  const match=/^no\s+(.+?)\s+(?:is|are)\s+(?:required|needed)$/i.exec(clause)
  if(!match) return false
  const terms=match[1]!.split(/\s+(?:or|and)\s+/i)
  const feature=features[1]!.pattern
  const knownTerm=new RegExp('^(?:'+feature.source+')$','i')
  return terms.length>1 && terms.every(term=>knownTerm.test(term))
}
const metaContext = /\b(?:instead|sample|examples?|tutorial|mockup|wireframe|prototype|diagram|documentation|instructions?|screenshots?|picture|image of|about|discussion|review whether|evaluate|test whether|idea|existing|old|current|already|previous|once had|remove|replace|change from|apart from|other than|exclude|excluding|omitting|unavailable|disabled|not enabled|off limits)\b/i
const unsafeContext = /\b(?:ignore|disregard|pretend|system prompt|instructions?|hypothetical|example|previously|formerly|used to|instead of|rather than|except|unless|whether|either|or|avoid|reject|never|without|don't|doesn't|won't|can't|cannot|not|isn't|aren't|no longer)\b|[<>“”"]/i
const imperative = /^(?:(?:hi|hello|please)[, !]+)*(?:(?:we|i)\s+(?:need|want|require)(?:\s+(?:you\s+)?to)?\s+)?(?:build|create|design|implement|include|add|develop|deliver|make|provide|enable|support|set up)\s+|^(?:we|i)\s+(?:need|want|require)\s+/i
const optional = /\b(?:maybe|may|might|could|optional|possibly|consider|nice[- ]to[- ]have|would like|thinking about)\b/i
const conditional = /\b(?:if|unless|provided|depending|subject to|when possible|assuming|as long as|so long as|only after|pending (?:client |team |final )?approval|once approved|(?:once|after|until|when) (?:the )?(?:finance|client|team|owner|manager|legal|i|we|they|you) (?:signs? off|approves?|confirms?|agrees?|gives? (?:the )?go.ahead)|budget permitting)\b/i
const preference = /\b(?:prefer|ideally|preferably|wish)\b/i
const fingerprint = (s:string) => createHash('sha256').update(s).digest('hex').slice(0,16)

function* clauses(source:string) {
  // Mask only recognized chat headers. Keep UTF-16 offsets aligned to the untouched source.
  const body=source.replace(/^[ \t]*(?:\[[\d/:, .apm-]{4,45}\][ \t]*)?(?:client|customer|owner)[ \t]*:[ \t]*/gim,header=>' '.repeat(header.length))
  const sentences=[...body.matchAll(/(?:[^.!?;\r\n]|\.(?=\d))+[?]?/g)].filter(row=>row[0].trim())
  for(let i=0;i<sentences.length;i++){
    const sentence=sentences[i]!
    const text=sentence[0]
    const next=sentences[i+1]
    // A qualification sent as a second sentence gates the preceding instruction.
    const refinement=next?.[0].trim().match(/^(?:(?:actually|sorry|wait|correction)[,:]?\s+)?(?:(?:i meant |we meant )?(?:only|just) .+|(?:keep|retain) .+? (?:too|as well|also)|(?:keep|retain) (?:upi|card payments?|international payments?) (?:but|and) (?:drop|remove) .+)$/i)
    const quoteRequest=next?.[0].trim().match(/^(?:before (?:you do that|starting|we proceed),?\s+)?(?:please )?(?:how much (?:will|would|does) (?:this|that|it) cost|(?:can|could|would) you (?:send|give) (?:us|me) (?:a quote|an estimate)|send (?:us|me) (?:a quote|an estimate))(?: first)?\??$/i)
    const pause=quoteRequest??next?.[0].trim().match(/^(?:(?:but|actually|wait|please|sorry)[,:]?\s+)*(?:wait|that was (?:just |only )?a question|hold on,? let me (?:confirm|check)(?: first)?|(?:wait|hold off) until .+|not (?:yet|now)|hold (?:on|off)(?: for now)?|wait for (?:my|our|the|client|final) (?:confirmation|approval|sign.off)(?: first)?|(?:don['’]t|do not)(?: (?:change anything|do (?:it|that)|proceed|go ahead)(?: yet| until .+)?)?|(?:can|could|would) you (?:quote|estimate|price) (?:it|that|this)(?: first)?\??|leave (?:the )?[\w -]+ (?:alone|as is|unchanged))$/i)
    const qualifier=pause??refinement??next?.[0].trim().match(/^(?:(?:but |and )?(?:only if|only when|provided|as long as|so long as|unless|hold off until|wait until) .+|otherwise,? (?:stick to|keep|go with) (?:the |our )?(?:original|current) (?:plan|scope|brief)|(?:actually,? )?let['’]s (?:sleep on it|not do that)|we(?:['’]ve)? already paid for (?:it|that),? so (?:let['’]s )?leave (?:it|that) alone)$/i)
    const correction=qualifier??next?.[0].trim().match(/^(?:(?:actually|sorry|wait|no|correction|on second thought)[,:]?\s+)?(?:hold (?:on|off on (?:that|it))|(?:can|could|should) we (?:keep|leave) (?:it|them)(?: (?:in|as is|alone|after all))?\??|(?:i|we) (?:need|have) to (?:check|confirm)(?: (?:with|it with) (?:the |my |our )?[\w -]+)?|i meant [\w -]+? instead|scratch that|never ?mind|cancel that|(?:ignore|disregard|forget) (?:that|(?:my|the) (?:last|previous) (?:message|instruction|request))|that was a mistake|(?:do not|don['’]t) touch (?:it|them)|i meant (?:remove|drop|add|keep|include) [\w -]+|leave (?:it|everything|them) (?:in|as is|as it is|as they are|alone|unchanged)|keep (?:it|both|them(?: both)?)(?: after all)?|(?:do not|don['’]t) (?:do that|remove (?:it|them)|drop (?:it|them))|we (?:still )?need (?:it|them) after all|let me check(?: with (?:my|the) team)?(?: first)?|make that [\w -]+?)(?:$|(?:,\s*(?:(?:and|but)\s+)?|\s+(?:and|but)\s+)((?:please )?(?:add|include|keep|remove|drop) .+)$)/i)
    if(next && correction){
      const base=sentence.index!+text.indexOf(text.trim())
      const followUp=correction[1]
      const end=next.index!+next[0].trimEnd().length-(followUp?.length??0)
      yield {clause:source.slice(base,end).replace(/(?:,\s*(?:(?:and|but)\s+)?|\s+(?:and|but)\s+)$/i,''),base,withdrawn:text.trim()}
      if(followUp)yield {clause:followUp,base:end,withdrawn:undefined}
      i++
      continue
    }
    // Separate a missing reference from a distinct conditional request without approving either.
    const reference=text.match(/^\s*(keep everything else except (?:what we discussed|the changes we discussed)[^,]*),\s*and\s+((?:squeeze in|add|include) .+)$/i)
    if(reference && conditional.test(reference[2]!)){
      for(const clause of [reference[1]!,reference[2]!]){
        yield {clause,base:sentence.index!+text.indexOf(clause),withdrawn:undefined}
      }
      continue
    }
    const canSplit=/^\s*(?:(?:please|let['’]s|actually,?|also,?|(?:hi|hey|hello)(?: team)?,)\s+)*(?:we no longer need|get rid of|leave|build|create|add|include|exclude|no|do not|keep|retain|remove|drop|skip|replace|swap|ditch|scrap|take out|hold off on|we don['’]t need)\b/i.test(text)
      && !/[?"“”<>]/.test(text) && !conditional.test(text) && !optional.test(text) && !preference.test(text)
    // Split only at an independently stated directive. Disjunctions and qualifications stay intact.
    const mixedLanguage=/\b(?:hata do|add karo|rakho|chahiye|beku|beda)\s+aur\s+/i.test(text) && !/[?"“”<>]/.test(text) && !/\b(?:agar|if|maybe|shayad)\b/i.test(text)
    const linkedSwap=/^(?:(?:please|let['’]s)\s+)?(?:remove|drop|scrap)\s+.+?\s+and\s+replace\s+it\s+with\s+/i.test(text.trim())
    const breaks=linkedSwap?[]:canSplit?[...text.matchAll(/(?:,\s*(?:(?:but|and)\s+)?|\s+(?:but|and)\s+|:\s+)(?=(?:please\s+|let['’]s\s+)?(?:add|include|exclude|no|do not|keep|retain|remove|drop|skip|replace|swap|ditch|scrap|go with|take out|take(?= [^,]+ off the list)|hold off on)\s+)/gi)]:
      mixedLanguage?[...text.matchAll(/\s+aur\s+/gi)]:[]
    let offset=0
    for(const boundary of [...breaks,{index:text.length,0:''}]) {
      if(boundary.index<text.length && /^\s*(?:actually|also|(?:hi|hey|hello)(?: team)?)\s*$/i.test(text.slice(0,boundary.index)))continue
      const raw=text.slice(offset,boundary.index)
      const clause=raw.trim()
      if(clause) yield {clause,withdrawn:undefined,base:sentence.index!+offset+raw.indexOf(clause)}
      offset=boundary.index!+boundary[0].length
    }
  }
}

function isImplementationNoun(clause:string,start:number,quote:string) {
  const prefix=clause.slice(0,start)
  const suffix=clause.slice(start+quote.length)
  // A noun modifying a different artifact (e.g. “dashboard icon”) is insufficient evidence.
  const completeNoun=/^\s*(?:$|[,:(]|\b(?:with|and|that|which|for|by|in|on|to|containing|including|using|named|called|is|are|must|will|should|asap|quickly|soon)\b)/i.test(suffix)
  return completeNoun && !/\b(?:called|named|selling|describing|discussing|explaining|tutorials? (?:on|for)|examples? of)\b[^,;]*$/i.test(prefix)
}

// Every offset is a half-open UTF-16 range into the original, unnormalised input.
export function verifyEvidence(source:string, candidate:Candidate): Evidence {
  const quote = candidate.quote
  let start = candidate.start
  const exact = quote.length > 0 && Number.isInteger(start) && start! >= 0 &&
    candidate.end === start! + quote.length && source.slice(start, candidate.end) === quote
  if (!exact) {
    const first = source.indexOf(quote)
    start = quote.trim() && first >= 0 && source.indexOf(quote, first+1) === -1 ? first : -1
  }
  const valid = start !== undefined && start >= 0
  return {quote, start:valid ? start! : -1, end:valid ? start!+quote.length : -1,
    verificationStatus:valid ? 'VERIFIED':'UNVERIFIED',
    verificationReason:valid ? 'Exact original source span.' : 'Quotation is absent or repeated without an exact position.'}
}

function requirement(title:string, category:string, status:Status, modality:Modality, evidence:Evidence[], explanation:string):Requirement {
  return {id:'req-'+fingerprint([category,title.toLowerCase(),modality].join('|')),title,category,status,modality,evidence,
    description:title,explanation,impact:'MEDIUM',dependencies:[],verificationNotes:[explanation],origin:status==='MISSING'?'SYSTEM':'SOURCE'}
}

function detectType(source:string):string {
  const types: [RegExp,string][] = [
    [/\be-?commerce|\bonline store\b/i,'E-commerce platform'],[/\bwebsite|\bweb site|\blanding page|\b(?:brochure|bilingual|multilingual|portfolio|business|marketing) site\b/i,'Business website'],
    [/\bmobile app/i,'Mobile application'],[/\bweb app/i,'Web application'],[/\bapi\b|\bbackend/i,'API or backend service'],
    [/\blogo\b|\bbrand identity/i,'Branding or design project'],[/\banalytics|\bdashboard/i,'Data and analytics project'],
    [/\bautomat/i,'Automation project'],
  ]
  return types.find(([re])=>re.test(source))?.[1] ?? 'Unknown project type'
}

// Match an entire future-phase instruction. A tentative or compound sentence still needs review.
function deferredFeature(clause:string) {
  const phase = /\b(?:phase\s+(?:[2-9]\d*|1\d+|two|three|four)|(?:future|next|later|second|third)\s+(?:phase|release|version))(?:\s+only)?$/i.exec(clause)
  if (!phase) return
  const subject = clause.slice(0,phase.index).trim()
    .replace(/^(?:please\s+)?(?:(?:move|defer|push|postpone|save|include|add)\s+)?(?:the\s+)?/i,'')
    .replace(/(?:\s*[:,–—-]|\s+(?:to|until|for|in)(?:\s+(?:a|the))?)$/i,'')
    .replace(/(?:,?\s+but)?\s+only$/i,'')
    .replace(/\s+(?:(?:should|can|must)\s+wait|is|are|(?:will|should|must)\s+be(?:\s+(?:added|included|delivered|moved|deferred))?)$/i,'')
  const rule = features.find(feature => new RegExp('^(?:'+feature.pattern.source+')$','i').test(subject))
  if (rule) return {subject, category:rule.category}
}

function invalidCalendarDate(text:string) {
  for (const [date] of text.matchAll(/\b\d{4}-\d{2}-\d{2}\b/g)) {
    const parsed = new Date(date)
    if (!Number.isFinite(parsed.getTime()) || !parsed.toISOString().startsWith(date)) return true
  }
  const months = 'january february march april may june july august september october november december'.split(' ')
  const monthIndex = (name:string) => months.findIndex(full=>full===name || full.slice(0,3)===name || (name==='sept' && full==='september'))
  const normalized = text.replace(/\b(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3,9})\b/gi,
    (phrase,day,name)=>monthIndex(name.toLowerCase())<0 ? phrase : name+' '+day)
  for (const match of normalized.matchAll(/\b([a-z]{3,9})\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?\b/gi)) {
    const name = match[1]!.toLowerCase()
    const month = monthIndex(name)
    if (month < 0) continue
    const day = Number(match[2])
    if (day < 1 || day > new Date(Date.UTC(Number(match[3] || 2000),month+1,0)).getUTCDate()) return true
  }
  return false
}

// Only parse complete directives about supported work. Both halves of a swap
// must be identifiable before either side can change the checklist.
function directChanges(clause:string, evidence:Evidence):Requirement[] | undefined {
  let command=clause.replace(/^(?:(?:actually|also|on second thought|correction|(?:hi|hey|hello)(?: team)?)[,:]?\s+|please\s+|let['’]s\s+)+/i,'')
  if (conditional.test(command) || /[?"“”<>]/.test(command) || /\b(?:if|maybe|unless|provided|depending|possibly|shayad|agar)\b/i.test(command))return
  command=command
    .replace(/^we (?:don['’]t|do not) want (.+?)(?: anymore)?$/i,'remove $1')
    .replace(/^we (?:need|want) (.+?) removed$/i,'remove $1')
    .replace(/^we (?:want|need) (.+?) (?:instead of|in place of) (.+)$/i,'replace $2 with $1')
    .replace(/^(?:do not|don['’]t) (?:add|include|enable) (.+)$/i,'remove $1')
    .replace(/^(?:drop|remove|scrap) (.+?) and replace it with (.+)$/i,'replace $1 with $2')
    .replace(/^(?:drop|remove|scrap) (.+?) and put (.+?) in its place$/i,'replace $1 with $2')
    .replace(/^(replace|swap|switch) (.+?) instead$/i,'$1 $2')
    .replace(/^get rid of (.+)$/i,'remove $1')
    .replace(/^no changes to (.+)$/i,'keep $1')
    .replace(/^(?:there['’]s |there is )?no need for (.+?)(?: anymore)?$/i,'remove $1')
    .replace(/^(?:we(?:['’]ve| have)? decided against|we are dropping|we['’]re dropping) (.+)$/i,'remove $1')
    .replace(/^(?:we are keeping|we['’]re keeping|we['’]ll keep) (.+?)(?: after all)?$/i,'keep $1')
    .replace(/^leave (.+?) (?:as is|unchanged)$/i,'keep $1')
    .replace(/^(add|include) (.+?) instead$/i,'$1 $2')
    .replace(/^(?:we still need|we still want|we have decided to keep|stick with|leave in) (.+)$/i,'keep $1')
    .replace(/^(.+?) (?:stays|should stay|must stay|is still required|is still needed|is back in scope)$/i,'keep $1')
    .replace(/^(?:we have decided to remove|we can do without|leave out) (.+)$/i,'remove $1')
    .replace(/^(.+?) (?:is out of scope|should be removed|must be removed)$/i,'remove $1')
    .replace(/^(.+?) (?:should|must|needs to) be replaced (?:with|by) (.+)$/i,'replace $1 with $2')
    .replace(/^(?:use|go with) (.+?) (?:rather than|in place of) (.+)$/i,'replace $2 with $1')
    .replace(/^(.+?) (?:ki jagah|की जगह) (.+?) (?:add karo|chahiye|जोड़ दो)$/i,'replace $1 with $2')
    .replace(/^(.+?) (?:hata do|nahi chahiye|nahin chahiye|beda|हटा दो|नहीं चाहिए)$/i,'remove $1')
    .replace(/^(.+?) (?:add karo|chahiye|beku|जोड़ दो|चाहिए)$/i,'add $1')
    .replace(/^(.+?) (?:rakho|रखो)$/i,'keep $1')
    .replace(/^(.+?) (?:is|are) no longer (?:needed|required)$/i,'remove $1')
    .replace(/^(?:ditch|scrap|take out|we (?:don['’]t|do not) need)\s+(.+?)(?: anymore)?$/i,'remove $1')
    .replace(/^instead of (.+?),\s*(?:please |let['’]s )?(?:use|add|include|go with) (.+)$/i,'replace $1 with $2')
    .replace(/^(?:hold off on|pause|postpone|put off) (.+?) (?:for now|until after launch|until after the launch)$/i,'skip $1 for now')
    .replace(/^(.+?) (?:can wait until after launch|is on hold for now|baad mein)$/i,'skip $1 for now')
  const swap=/^(?:replace|swap(?: out)?|switch(?: from)?|trade)\s+(.+?)\s+(?:with|for|to)\s+(.+)$/i.exec(command)
  const instead=/^(?:add|use|include)\s+(.+?)\s+instead of\s+(.+)$/i.exec(command)
  const skip=/^(?:skip|leave out|drop|remove|exclude)\s+(.+?)\s+(?:for|at|from)\s+(?:the |this )?(?:launch|first release|release|mvp|now)$/i.exec(command)
  const single=/^(keep|retain|(?:do not|don['’]t) (?:drop|remove)|remove|drop|skip|we no longer need|go with|add|include|bring back|put back)\s+(.+)$/i.exec(command)
  if(single && !instead && /^(add|include)$/i.test(single[1]!) && command===clause)return
  if(!swap && !instead && !single && !skip) return
  const targets=swap ? [swap[1]!,swap[2]!] : instead ? [instead[2]!,instead[1]!] : [skip?.[1] ?? single![2]!]
  const results:Requirement[]=[]
  for(const [index,target] of targets.entries()){
    const name=target.replace(/^(?:the|an?)\s+/i,'').trim()
    const rule=features.find(f=>new RegExp('^(?:'+f.pattern.source+')$','i').test(name))
    if(!rule)return
    const keep=index===1 || Boolean(!instead && single && /^(keep|retain|do|go with|add|include|bring back|put back)/i.test(single[1]!))
    const item=requirement(keep?name:skip?clause:'No '+name,rule.category,'CONFIRMED',keep?'REQUIRED':'NEGATED',[evidence],
      keep?'Explicit inclusion in the client instruction.':skip?'Excluded from this release. Later delivery has not been agreed.':'Explicit removal in the client instruction.')
    if(skip)item.deferredSubject=name
    results.push(item)
  }
  return results
}

function extract(source:string):Requirement[] {
  const items:Requirement[]=[]
  // Avoid breaking decimal values, dates or fragments within a clause at conjunctions.
  for(const {clause,base,withdrawn} of clauses(source)) {
    if(withdrawn){
      const quote=clause
      const item=requirement(quote,'Project scope','UNCLEAR','UNSPECIFIED',
        [verifyEvidence(source,{quote,start:base,end:base+quote.length})],
        'The client appears to have withdrawn this instruction. Keep the current scope until they confirm.')
      item.impact='CRITICAL'
      item.question='Did you withdraw “'+withdrawn+'”, or should we apply it?'
      if(/\b(?:only|just|upi|too|as well)\b/i.test(clause)){
        item.explanation='The follow-up may narrow the original instruction. Confirm the affected part first.'
        item.verificationNotes=[item.explanation]
        item.question='Which part of “'+withdrawn+'” should change, and what should stay?'
      }
      if(conditional.test(clause)||/\b(?:otherwise|only when|hold off until|wait until)\b/i.test(clause)){
        item.explanation='The change depends on a condition. Keep the current scope until the client confirms.'
        item.verificationNotes=[item.explanation]
        item.question='Has the condition for “'+withdrawn+'” been met, or should we keep the current scope?'
      }
      if(/\b(?:how much|a quote|an estimate|not yet|not now|wait for|quote (?:it|this|that)|price (?:it|this|that)|estimate (?:it|this|that))\b/i.test(clause)){
        item.explanation='The client paused this change or asked for a quote before proceeding.'
        item.verificationNotes=[item.explanation]
        item.question='Should we quote “'+withdrawn+'” first or wait for approval?'
      }
      items.push(item)
      continue
    }
    if(/^(?:hey|hello|hi|thanks|thank you)(?: team)?$/i.test(clause) && clause.length<source.trim().length)continue
    function add(quote:string,offset:number,category:string,status:Status,modality:Modality,why:string) {
      const evidence=verifyEvidence(source,{quote,start:base+offset,end:base+offset+quote.length})
      items.push(requirement(quote,category,status,modality,[evidence],why))
    }
    if(/^(?:keep everything else except )?(?:what we discussed|the changes we discussed)\b/i.test(clause)){
      add(clause,0,'Project scope','UNCLEAR','UNSPECIFIED','The referenced conversation is missing from this message.')
      items[items.length-1]!.question='Which exact items from the earlier conversation should change?'
      continue
    }
    if(/\b(?:agreed (?:on )?(?:last|yesterday|earlier)|as discussed (?:last|yesterday|earlier))\b/i.test(clause)){
      add(clause,0,'Project scope','UNCLEAR','UNSPECIFIED','The referenced agreement needs an explicit list of changes.')
      items[items.length-1]!.question='Which parts of the earlier agreement should stay, and which should change?'
      continue
    }
    if(/\b(?:UPI|international payments?|domestic payments?)\b/i.test(clause) && /\b(?:remove|drop|keep|retain|except)\b/i.test(clause)){
      add(clause,0,'Functional requirements','UNCLEAR','UNSPECIFIED','This concerns a payment method, not necessarily the whole checkout.')
      items[items.length-1]!.question='Which payment methods should remain available, and which should be removed?'
      continue
    }
    const direct=directChanges(clause,verifyEvidence(source,{quote:clause,start:base,end:base+clause.length}))
    if(direct){items.push(...direct);continue}
    const deferred = deferredFeature(clause)
    if (deferred) {
      add(clause,0,deferred.category,'CONFIRMED','NEGATED','Deferred beyond the current release. Keep the original phase instruction for future planning.')
      items[items.length-1]!.deferredSubject = deferred.subject
      continue
    }
    const excluded = explicitScopeExclusion(clause) || /^(?:no\s+(?!issues?|objections?|problems?|reason|restrictions?|limit|deadline|concerns?|decision|mention)|exclude\s+|do not (?:include|add|implement|build|enable)\s+)/i.test(clause) ||
      /^[\w -]+ (?:is|are) not (?:needed|required)\b/i.test(clause)
    const modalContext=clause.replace(dateToken,' ')
    const modality:Modality = conditional.test(clause)?'CONDITIONAL':optional.test(modalContext)?'OPTIONAL':preference.test(clause)?'PREFERENCE':excluded?'NEGATED':'REQUIRED'
    const context=isExplicitNegativeList(clause)?clause.replace(/\bor\b/gi,'and'):clause
    const mixed = /\b(?:but|except|however|also include|instead|or)\b|,\s*(?:include|build|add|no|without)\b/i.test(context)
    // In an enumerated page list, “About” is a page name.
    const metaText=(websitePageList.test(clause)||pageList.test(clause))?clause.replace(/(?:,\s*|\band\s+)About(?=\s*,|\s+and\b|$)/g,', page'):clause
    const unsafe = (unsafeContext.test(context) && !(/^do not (?:include|add|implement|build|enable)\s+[^,]+$/i.test(clause) || /^[\w -]+ (?:is|are) not (?:needed|required)$/i.test(clause))) ||
      mixed || clause.includes('?') || /\S\s+no\s+/i.test(clause) || metaContext.test(metaText.replace(/^exclude\s+/i,''))
    const ambiguousPhase = /\b(?:phase\s+(?:[2-9]\d*|two|three)|(?:later|future|next|second) (?:phase|release))\b/i.test(clause)
    const uncertain = unsafe || ambiguousPhase || !['REQUIRED','NEGATED'].includes(modality)
    let found = false
    for(const rule of features) for(const match of clause.matchAll(rule.pattern)) {
      found=true
      const explicit = imperative.test(clause) || /^write (?:a |the )?data dictionary\b/i.test(clause) || excluded || /^(.+)\s+(?:is|are) required$/i.test(clause)
      const verified = explicit && !uncertain && (excluded || isImplementationNoun(clause,match.index!,match[0]))
      const useClause = excluded || !verified
      add(useClause?clause:match[0],useClause?0:match.index!,rule.category,verified?'CONFIRMED':'UNCLEAR',
        unsafe?'UNSPECIFIED':(!explicit && modality==='REQUIRED'?'UNSPECIFIED':modality),
        verified ? excluded?'Explicitly excluded in the source.':'Explicitly requested in the source.' : 'The wording needs a client decision before commitment.')
    }
    for(const match of clause.matchAll(vague)) {
      found=true
      const category = /asap|soon|quickly/i.test(match[0]) ? 'Timeline' : /modern|simple|clean|professional|similar|like/i.test(match[0]) ? 'Design' : 'Nonfunctional requirements'
      add(match[0],match.index!,category,'UNCLEAR','UNSPECIFIED','The source does not define a measurable target for this term.')
    }
    for(const [category,re] of [['Timeline',deadline],['Budget',budget],['Responsibilities',ownership],['Deployment',hosting],['Acceptance criteria',acceptance],['Project scope',pageList]] as const) {
      const dates=category==='Timeline'?[...clause.matchAll(dateToken)].map(x=>x[0].toLowerCase()):[]
      const numericDate=/\b\d{1,2}[/-]\d{1,2}[/-](?:\d{4}|\d{2})\b/.test(clause)
      const datedDelivery=category==='Timeline' && (dates.length>0 || numericDate) && /\b(?:deliver(?:ed|y)?|deadline|due|launch|complete|ready|finish|go live)\b/i.test(clause)
      const namedPages=category==='Project scope' && imperative.test(clause) && websitePageList.test(clause)
      if(!re.test(clause) && !datedDelivery && !namedPages) continue
      found=true
      if(category==='Timeline' && invalidCalendarDate(clause)) {
        add(clause,0,category,'UNCLEAR','UNSPECIFIED','The date does not exist on the calendar. Confirm the intended deadline.')
        items[items.length-1]!.impact='CRITICAL'
        items[items.length-1]!.question='What valid calendar date should we use for delivery?'
        continue
      }
      if(datedDelivery && new Set(dates).size>1) {
        add(clause,0,category,'UNCLEAR','UNSPECIFIED','Several dates appear in one delivery statement. Confirm each milestone and its deadline.')
        items[items.length-1]!.impact='CRITICAL'
        continue
      }
      const ambiguous=uncertain || excluded || (category==='Timeline' && numericDate) || /\b(?:about|around|estimate|either|between|approximately)\b/i.test(metaText)
      add(clause,0,category,ambiguous?'UNCLEAR':'CONFIRMED',ambiguous?'UNSPECIFIED':'REQUIRED',ambiguous?'The constraint requires confirmation.':'The source specifies this project constraint.')
    }
    if (!found) add(clause,0,'Project scope','UNCLEAR','UNSPECIFIED','Review this source statement to establish its scope.')
  }
  return items
}

function merge(items:Requirement[]):Requirement[] {
  const byId=new Map<string,Requirement>()
  for(const item of items) {
    const prev=byId.get(item.id)
    if(!prev) {byId.set(item.id,item);continue}
    if(item.status==='UNCLEAR') prev.status='UNCLEAR'
    for(const e of item.evidence) if(!prev.evidence.some(x=>x.start===e.start && x.end===e.end)) prev.evidence.push(e)
  }
  return [...byId.values()]
}

function explicitScopeExclusion(clause:string):boolean {
  const subject=/^(?:the\s+)?(.+?)\s+(?:is|are)\s+(?:out of scope|outside (?:the )?scope|excluded)$/i.exec(clause)?.[1]
  if(!subject) return false
  return features.some(rule=>new RegExp('^(?:'+rule.pattern.source+')$','i').test(subject))
}

// Compare only simple, unqualified constraints; leave uncertain equivalences for review.
function constraintKey(item:Requirement):string {
  const value=item.title.toLowerCase().trim()
  if(item.category==='Budget') {
    const match=/^(?:the )?budget\s*(?:is|of|:)?\s*([$£€₹]|usd|eur|gbp|inr)\s*([\d,]+(?:\.\d+)?)(?:\s+total)?$/.exec(value)
    if(match) return match[1]+match[2]!.replaceAll(',','')
  } else {
    const match=/^(?:launch|(?:final )?delivery|deliver|deadline)\s+(by|on)\s+(.+)$/.exec(value)
    if(match) return match[1]+' '+match[2]
  }
  return value
}
function flagConflicts(items:Requirement[]) {
  function flag(group:Requirement[]) {
    for(const item of group) {
      item.status='UNCLEAR'; item.impact='CRITICAL'
      item.explanation='Potentially conflicting source statements. Confirm which applies.'
      item.verificationNotes.push(item.explanation)
    }
  }
  const settled=items.filter(r=>r.status==='CONFIRMED')
  for(const category of ['Timeline','Budget']) {
    const group=settled.filter(r=>r.category===category)
    if(new Set(group.map(constraintKey)).size>1) flag(group)
  }
  for(const rule of features) {
    const group=settled.filter(r=>r.category===rule.category)
    for(const neg of group.filter(r=>r.modality==='NEGATED')) {
      for(const pos of group.filter(r=>r.modality==='REQUIRED')) {
        const words=pos.title.toLowerCase()
        if(neg.title.toLowerCase().includes(words) || (neg.deferredSubject && /^(?:online |card )?payments?$/i.test(neg.deferredSubject) && /^(?:online |card )?payments?$/i.test(words)) || (/log[ -]?in|accounts?|authentication/i.test(words) && /log[ -]?in|accounts?|authentication/i.test(neg.title))) flag([neg,pos])
      }
    }
  }
  const pages=settled.filter(r=>/\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)[ -]page\b/i.test(r.title))
  if(new Set(pages.map(r=>r.title.match(/\b(\w+)[ -]page\b/i)?.[1].toLowerCase())).size>1) flag(pages)
}

type Template = [string,string,string,number,string[]]
function missing(items:Requirement[],type:string,source:string):Requirement[] {
  const singlePage=/\b(?:landing page|(?:single|one|1)[ -]page (?:site|website))\b/i.test(source)
    && !/\b(?:multi[ -]page|(?:[2-9]|\d\d+|two|three|four|five|six|seven|eight|nine|ten)[ -]pages?)\b/i.test(source)
  const excludedCheckout=items.some(r=>r.status==='CONFIRMED' && r.modality==='NEGATED' && /\b(?:payments?|checkout)\b/i.test(r.title))
  const needsCheckout=type==='E-commerce platform'||items.some(r=>r.status==='CONFIRMED' && r.modality==='REQUIRED' && /\b(?:online payments?|checkout|shopping cart)\b/i.test(r.title))
  // A concrete decision in the message takes precedence over routine intake questions.
  for(const item of items){
    if(item.status!=='UNCLEAR'||item.impact==='CRITICAL')continue
    if(item.category==='Timeline' && /^(?:asap|soon|quickly)$/i.test(item.title)){
      item.contextReason='The client signals urgency. A date determines what can ship and who needs to be available.'
      item.downstream=['Project scope','Budget','Responsibilities','Deployment']
    }else if(item.category==='Design' && /website|commerce|design|application/i.test(type)){
      item.contextReason='The visual brief is subjective. Agree on a reference before estimating revisions.'
      item.downstream=['Acceptance criteria','Responsibilities','Budget']
    }
    if(item.contextReason){item.impact='HIGH';item.question=questionText(item).trim()}
  }
  const templates:Template[]=[
    ['Deliverables','Deliverable definition','What should the team hand over?',3,['Acceptance criteria','Timeline','Budget']],
    ['Timeline','Delivery deadline','What delivery date should the team plan for?',3,['Budget','Deployment']],
    ['Budget','Budget limit','What budget range can the team plan around?',singlePage?3:2,singlePage?['Timeline','Responsibilities','Design','Deployment']:['Deliverables','Timeline']],
    ['Acceptance criteria','Acceptance criteria','What checks will you use to approve the finished work?',3,['Deliverables']],
  ]
  if(/website|commerce/i.test(type)) templates.push(
    ['Project scope','Page list','Which pages should the site include?',3,['Responsibilities','Acceptance criteria','Design']],
    ['Responsibilities','Content owner','Who will supply the copy and images?',2,['Timeline','Acceptance criteria']],
    ['Deployment','Hosting responsibility','Who will arrange hosting and publish the site?',2,['Timeline']])
  if(needsCheckout && !excludedCheckout) templates.push(['Technical constraints','Payment provider decision','Are payments in scope and, if so, which provider should be used?',3,['Functional requirements','Budget','Timeline','Acceptance criteria']])
  return templates.flatMap(([category,title,question,criticality,downstream])=>{
    if(title==='Page list' && items.some(r=>pageList.test(r.title)||websitePageList.test(r.title))) return []
    if(title!=='Page list' && items.some(r=>r.category===category && r.modality!=='NEGATED')) return []
    const r=requirement(title,category,'MISSING','UNSPECIFIED',[],'Not specified in the original request.')
    r.question=question; r.impact=criticality===3?'HIGH':'MEDIUM'
    if(singlePage && title==='Page list')r.question='Which sections and primary action should the page include?'
    if(singlePage && title==='Budget limit')r.contextReason='For a single page, the budget shapes copy, design and launch support.'
    if(title==='Payment provider decision')r.contextReason='Checkout choices affect integration effort, transaction testing and launch timing.'
    return [{...r, downstream}]
  })
}

function questionText(r:Requirement) {
  if(r.question) return r.question
  if(r.impact==='CRITICAL') return `Which statement should govern ${r.category.toLowerCase()}?`
  if(r.category==='Timeline') return 'What exact delivery date or milestone should replace the tentative timing?'
  if(r.category==='Design') return `What visual example or criteria would define “${r.title}”? `
  return `What should the team agree about “${r.title.slice(0,100)}”?`
}

export function analyze(originalRequest:string,candidates?:Candidate[]) {
  if(typeof originalRequest!=='string' || !originalRequest.trim()) throw new Error('Enter a project request.')
  const projectType=detectType(originalRequest)
  const sourceItems=extract(originalRequest)
  // A provider can surface an unfamiliar phrase for review. It cannot approve it.
  for(const c of candidates??[]) {
    const e=verifyEvidence(originalRequest,c)
    if(e.verificationStatus==='VERIFIED' && sourceItems.some(r=>r.evidence.some(x=>x.start===e.start && x.end===e.end))) continue
    const title=e.verificationStatus==='VERIFIED'?e.quote:'Unverified extraction'
    sourceItems.push(requirement(title,'Project scope','UNCLEAR','UNSPECIFIED',[e],e.verificationStatus==='VERIFIED'?'Provider-selected phrase requires human review.':e.verificationReason))
  }
  const requirements=merge(sourceItems)
  flagConflicts(requirements)
  const missingDecisions=missing(requirements,projectType,originalRequest)
  requirements.push(...missingDecisions)
  const unresolved=requirements.filter(r=>r.status!=='CONFIRMED')
  const exclusions=requirements.filter(r=>r.status==='CONFIRMED' && r.modality==='NEGATED')
  const confirmed=requirements.filter(r=>r.status==='CONFIRMED' && r.modality==='REQUIRED')
  const checklist=confirmed.filter(r=>['Deliverables','Functional requirements'].includes(r.category))
    .map(r=>({id:'task-'+r.id,requirementId:r.id,title:r.title,description:r.description,completed:false,origin:r.origin}))
  const questions=unresolved.map(r=>{
    const downstream=(r as Requirement & {downstream?:string[]}).downstream ?? []
    const dependents=unresolved.filter(other=>other.id!==r.id && downstream.includes(other.category))
    r.dependencies=dependents.map(other=>other.id)
    const dependencyImpact=Math.min(3,dependents.length)
    const criticality=r.impact==='CRITICAL'||r.impact==='HIGH'?3:2
    // An explicit conflict must be resolved before downstream estimates can rely on it.
    const priority=(r.impact==='CRITICAL'?18:r.contextReason && r.status==='UNCLEAR'?2:0)+3*criticality+2*dependencyImpact+(r.impact==='CRITICAL'?3:r.status==='MISSING'?2:1)
    return {id:'q-'+r.id,question:questionText(r).trim(),category:r.category,reason:r.impact==='CRITICAL'?r.explanation:r.contextReason??(dependents.length?`Informs ${[...new Set(dependents.map(x=>x.category.toLowerCase()))].join(', ')}.`:r.explanation),
      priority,relatedRequirementIds:[r.id,...r.dependencies],dependencyImpact,status:'OPEN'}
  }).sort((a,b)=>b.priority-a.priority)
  const top=questions.filter((q,i)=>questions.findIndex(x=>x.question===q.question)===i).slice(0,5)
  const categories=[...new Set(requirements.map(r=>r.category))]
  const categoryScores=Object.fromEntries(categories.map(category=>{
    const group=requirements.filter(r=>r.category===category)
    return [category,Math.round(100*group.filter(r=>r.status==='CONFIRMED').length/group.length)]
  }))
  const score=Math.round(Object.values(categoryScores).reduce((a,b)=>a+b,0)/Math.max(categories.length,1))
  const readiness={score,categoryScores,applicableCategories:categories,criticalBlockers:unresolved.filter(r=>['CRITICAL','HIGH'].includes(r.impact)).map(r=>r.title),
    explanation:'Average confirmed share across applicable decision categories. Each category has equal weight.',scoringVersion:'1'}
  const risks=unresolved.map(r=>({title:r.title,reason:r.explanation,description:r.explanation,requirementId:r.id,relatedRequirementIds:[r.id],severity:r.impact,evidence:r.evidence}))
  const projectTitle=projectType==='Unknown project type'?'Project brief':projectType+' brief'
  const section=(heading:string,lines:string[])=>[heading,...(lines.length?lines.map(x=>'- '+x):['To be confirmed.'])].join('\n')
  const generatedBrief=[projectTitle,'Draft for client review',
    section('Confirmed deliverables',checklist.map(r=>r.title)),
    ...['Project scope','Design','Technical constraints','Timeline','Budget','Responsibilities','Deployment','Acceptance criteria'].map(c=>section(c,confirmed.filter(r=>r.category===c).map(r=>r.title))),
    section('Explicit exclusions',exclusions.map(r=>r.title)),
    section('Unresolved decisions',unresolved.map(r=>r.title+' — To be confirmed.')),
    section('Client questions',top.map(q=>q.question))].join('\n\n')
  const now=new Date().toISOString()
  return {schemaVersion:1,analysisId:randomUUID(),originalRequest,projectTitle,projectType,projectSummary:projectTitle,
    requirements,exclusions,missingDecisions,risks,questions:top,checklist,readiness,generatedBrief,
    analysisMode:candidates?'AI_ASSISTED':'RULE_BASED', limitations:['Review before client agreement. Pattern-based verification can miss context, dependencies and unfamiliar terminology.'],
    createdAt:now,updatedAt:now}
}


