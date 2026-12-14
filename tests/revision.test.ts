import test from 'node:test'
import assert from 'node:assert/strict'
test('context questions resolve only after approval and preserve client evidence',()=>{
  for(const [text,category,answer] of [
    ['Build a landing page.','Budget','INR 25000'],
    ['Create an online store.','Technical constraints','Use Razorpay'],
    ['Design a clean website quickly.','Design','Follow our brand guidelines'],
    ['Design a clean website quickly.','Timeline','2028-05-05']
  ] as const){
    const initial=analyze(text)
    const target=initial.questions.slice(0,3).find(q=>q.category===category)!
    assert.ok(target,text)
    const proposal=propose(createLedger(initial),analyze(answer),target.id)
    assert.equal(proposal.pending.resolvedQuestionId,target.id,category)
    assert.deepEqual(currentAnalysis(decide(proposal,false)).questions,initial.questions)
    const accepted=currentAnalysis(decide(proposal,true))
    assert.ok(!accepted.questions.some((q:{id:string})=>q.id===target.id))
    assert.ok(accepted.generatedBrief.includes(answer))
  }
})
test('explicit checkout exclusions suppress provider questions until scope changes',()=>{
  const first=analyze('Create an online store.')
  const ledger=createLedger(first)
  const after=decide(propose(ledger,analyze('No checkout.')),true)
  assert.ok(!currentAnalysis(after).questions.some((q:{category:string})=>q.category==='Technical constraints'))
  assert.ok(currentAnalysis(decide(propose(after,analyze('Include checkout.')),true)).questions.some((q:{category:string})=>q.category==='Technical constraints'))
})
test('a price inquiry or pause does not authorize a removal, and unrelated additions survive',()=>{
  const ledger=createLedger(analyze('Build a website. Include login and online payments.'))
  for(const text of ['Remove login. Hold on, let me confirm first.','Drop login. Please wait until I sign off.','Remove login. Actually, not yet. Add search.', 'Remove login. How much would that cost?', 'Remove login. Only after I approve the quote.', 'Remove login. Before you do that, send me an estimate.', 'Remove login and add search once I approve.', 'Remove login. That was just a question.', 'Remove login. Wait. Keep it.', 'Remove login. Actually keep it, but add search.']){
    const proposal=propose(ledger,analyze(text))
    const expected=['website','login','online payments']
    if(text.endsWith('add search.')||text.endsWith('Add search.'))expected.push('search')
    assert.deepEqual(currentAnalysis(decide(proposal,true)).checklist.map((x:{title:string})=>x.title),expected,text)
    for(const change of proposal.pending.changes)for(const e of change.after.evidence){
      if(e.sourceText===text)assert.equal(text.slice(e.start,e.end),e.quote)
    }
  }
})
test('approval holds, estimate requests and conditional timing do not authorize removal',()=>{
  const ledger=createLedger(analyze('Build a website. Include login and online payments.'))
  for(const text of ["Remove login. Wait for my confirmation first.", "Add search. Scratch that, keep payments.","Remove login. Don't change anything until I confirm.", "Remove login and add search when finance approves.", "Drop login. Actually just the icon.", "Remove login. Wait, don't.", "Remove login. Not yet.", "Remove login. Can you quote that first?", "Remove login. But don't do it yet.", "Remove login and add search if we get funding.", "Remove login. Wait, leave login alone.", "Drop login. Ignore that. Add search."]){
    const proposal=propose(ledger,analyze(text))
    const expected=['website','login','online payments']
    if(text.endsWith('Add search.'))expected.push('search')
    assert.deepEqual(currentAnalysis(decide(proposal,true)).checklist.map((x:{title:string})=>x.title).sort(),expected.sort(),text)
  }
})
test('partial reversals preserve broad commitments and allow a separate new task',()=>{
  const ledger=createLedger(analyze('Build a website. Include login and online payments.'))
  for(const text of ["Keep everything we agreed on last Tuesday, except the payment integration. Actually, retain UPI but remove international payments. Add WhatsApp ordering only if we can accommodate it within the existing budget without extending delivery.", "Remove payments. Actually, keep UPI but drop card payments.", "Drop login. Actually, I meant only social login.", "Remove payments except UPI.", "Remove payments. Just international payments, not UPI.", "Replace login with search. Actually, keep login too.", "Keep what we agreed last week except login. Add search."]){
    const proposal=propose(ledger,analyze(text))
    const expected=['website','login','online payments']
    if(text.endsWith('Add search.'))expected.push('search')
    assert.deepEqual(currentAnalysis(decide(proposal,true)).checklist.map((x:{title:string})=>x.title),expected,text)
    assert.ok(proposal.pending.changes.some((c:{after:{status:string}})=>c.after.status==='UNCLEAR'))
  }
})
test('late conditions, fallback plans and pauses preserve scope and independent requests',()=>{
  const ledger=createLedger(analyze('Build a website. Include login and online payments.'))
  for(const text of ["We've already paid for checkout, so let's leave that alone. Could we squeeze in WhatsApp ordering instead, provided it doesn't push us past Friday? Otherwise, stick to the original plan.", "Remove login. Only if it fits the budget though.", "Drop login. Otherwise stick to the original plan.", "Remove login and add search so long as we stay under ₹7,000.", "Remove login. Let's sleep on it.", "Remove login. Actually, let's not do that.", "Drop login. Hold off until finance approves.", "Remove login. We already paid for it, so leave it alone.", "Add search. Only if we can ship by Friday. Keep login.", "Remove login and add search assuming it stays under budget."]){
    const proposal=propose(ledger,analyze(text))
    assert.deepEqual(currentAnalysis(decide(proposal,true)).checklist.map((x:{title:string})=>x.title).sort(),['login','online payments','website'],text)
    assert.ok(proposal.pending.changes.some((c:{after:{status:string}})=>c.after.status==='UNCLEAR'))
  }
  const reply='Remove login. Only if the budget allows. Add search.'
  const proposal=propose(ledger,analyze(reply))
  assert.deepEqual(currentAnalysis(decide(proposal,true)).checklist.map((x:{title:string})=>x.title),['website','login','online payments','search'])
})
test('conversational pauses and missing context never silently change the approved scope',()=>{
  const ledger=createLedger(analyze('Build a website. Include login and online payments.'))
  const unchanged=['website','login','online payments']
  for(const reply of ['Remove login. Wait, I need to check with finance.', 'Drop login. Actually, leave it as it is.',
    'Remove login. Actually, can we keep it?', 'Add search and remove login once finance signs off.',
    'Remove login. Sorry, I meant payments instead.', 'Drop login. On second thought, hold off on that. Add search.',
    "Actually, let's park the payment gateway for now unless finance approves it. Keep everything else except what we discussed yesterday, and squeeze in WhatsApp integration if the budget permits."]){
    const proposal=propose(ledger,analyze(reply))
    const expected=reply.endsWith('Add search.')?[...unchanged,'search']:unchanged
    assert.deepEqual(currentAnalysis(decide(proposal,true)).checklist.map((x:{title:string})=>x.title),expected,reply)
    if(reply.includes('WhatsApp'))assert.equal(proposal.pending.changes.length,3)
  }
})
test('late corrections keep prior commitments and independent follow-up work',()=>{
  const ledger=createLedger(analyze('Build a website. Include login and online payments.'))
  const titles=(reply:string)=>currentAnalysis(decide(propose(ledger,analyze(reply)),true)).checklist.map((x:{title:string})=>x.title)
  const unchanged=['website','login','online payments']
  for(const reply of ['Drop login and payments. Actually keep them both.','Remove login. No, keep it.',
    'Replace login with search. On second thought, leave everything as is.',
    'Remove login. Wait, let me check with my team first.','Drop login. Actually make that payments.',
    'Remove login and add search unless the owner objects.', 'Remove login. Wait, that was a mistake.',
    'Remove login. Actually, disregard my previous message.', 'Remove login and add search. Ignore the last message.',
    'Remove login. Correction: keep it.', 'Remove login and add search only after approval.',
    'Remove login and add search pending approval.', 'Remove login and add search as long as it is free.',
    'Remove login. Actually, don’t touch it.', 'Remove login. I meant remove payments.']){
    assert.deepEqual(titles(reply),unchanged)
  }
  assert.deepEqual(titles('Remove login. Actually keep it and add search.'),[...unchanged,'search'])
  for(const reply of ['We need search in place of login.', 'Please remove login and put search in its place.'])
    assert.deepEqual(titles(reply),['website','online payments','search'])
  assert.deepEqual(titles('We want search instead of login.'),['website','online payments','search'])
  assert.deepEqual(titles('We don’t want login anymore.'),['website','online payments'])
})
test('linked replacements wait for a known target and respect later corrections',()=>{
  const ledger=createLedger(analyze('Build a website. Include login.'))
  const titles=(reply:string)=>currentAnalysis(decide(propose(ledger,analyze(reply)),true)).checklist.map((x:{title:string})=>x.title)
  for(const text of ['Drop login. Wait, do not remove it.', 'Remove login. Actually we need it after all.', 'Remove login and replace it with something else.', 'Drop login and replace it with search if feasible.'])
    assert.deepEqual(titles(text),['website','login'])
  for(const text of ['Remove login and replace it with search.', 'Let’s replace login with search instead.'])
    assert.deepEqual(titles(text),['website','search'])
  assert.deepEqual(titles('Get rid of login.'),['website'])
})
test('withdrawals hold the whole preceding sentence, preserving other changes and exact evidence',()=>{
  const ledger=createLedger(analyze('Build a website. Include login.'))
  for(const clause of ['Remove login. Scratch that.', 'Replace login with search. Never mind.', 'Remove login and add search. Ignore that.', 'Remove login... actually leave it in.']){
    const proposal=propose(ledger,analyze(clause+' Add a booking form.'))
    const open=proposal.pending.changes.find((row:{after:{status:string}})=>row.after.status==='UNCLEAR')
    assert.equal(open.after.evidence[0].quote,clause.slice(0,-1))
    assert.deepEqual(currentAnalysis(decide(proposal,true)).checklist.map((x:{title:string})=>x.title),['website','login','booking form'])
  }
})
test('conversational decisions are separated from tentative replacements',()=>{
  const ledger=createLedger(analyze('Build a website. Include login.'))
  const titles=(reply:string)=>currentAnalysis(decide(propose(ledger,analyze(reply)),true)).checklist.map((x:{title:string})=>x.title)
  assert.deepEqual(titles('No need for login anymore.'),['website'])
  assert.deepEqual(titles('Scrap login, add search instead.'),['website','search'])
  assert.deepEqual(titles('We decided against login.'),['website'])
  assert.deepEqual(titles('Can we replace login with search?'),['website','login'])
})
test('passive replacements, corrections and conditional changes preserve the right scope',()=>{
  const ledger=createLedger(analyze('Build a website. Include login.'))
  const applied=(text:string)=>currentAnalysis(decide(propose(ledger,analyze(text)),true)).checklist.map((x:{title:string})=>x.title)
  for(const text of ['Login should be replaced by search.','Use search rather than login.','Go with search in place of login.'])
    assert.deepEqual(applied(text),['website','search'])
  for(const text of ['Remove login. Login stays.','Remove login. We still need login.','Maybe login should be replaced by search.','Login should be replaced by search if affordable.'])
    assert.deepEqual(applied(text),['website','login'])
  assert.deepEqual(applied('Login is out of scope.'),['website'])
})
import { analyze } from '../lib/engine.ts'
// Browser ES module is shared by the portable and server clients.
// @ts-expect-error The browser asset has no TypeScript declaration.
import { createLedger, propose, decide, currentAnalysis } from '../public/revision.js'

test('chat headers and corrections preserve conflicting scope and exact original offsets',()=>{
  const initial=createLedger(analyze('Build a website. Include login and online payments.'))
  for(const text of ['Remove login. Actually keep login.','Drop login. Correction: retain login.',
    '[11:42 AM] Client: Drop login.\n[11:45 AM] Client: Keep login.\nClient: Also add a booking form.']){
    const draft=propose(initial,analyze(text))
    assert.equal(draft.pending.changes[0].kind,'clarification',text)
    const next=currentAnalysis(decide(draft,true))
    assert.ok(next.checklist.some((task:{title:string})=>task.title==='login'))
    if(text.includes('booking'))assert.ok(next.checklist.some((task:{title:string})=>task.title==='booking form'))
    for(const change of draft.pending.changes)for(const e of change.after.evidence){
      assert.equal((e.sourceText??initial.original.originalRequest).slice(e.start,e.end),e.quote)
    }
  }
})

test('greetings, independent clauses and negative lists retain their meaning',()=>{
  const initial=createLedger(analyze('Build a website. Include login and online payments.'))
  const reply='Hi team, please keep login and drop payments. Add search if possible.'
  const view=currentAnalysis(decide(propose(initial,analyze(reply)),true))
  assert.deepEqual(view.checklist.map((task:{title:string})=>task.title),['website','login'])
  const drop=propose(initial,analyze('We no longer need login or online payments.'))
  assert.equal(currentAnalysis(decide(drop,true)).checklist.length,1)
})

test('conversational swaps and short mixed-language replies retain original citations',()=>{
  const initial=createLedger(analyze('Build a website. Include login.'))
  for(const reply of ["Hey, let’s ditch login and go with search.", "Instead of login, use search.",
    "Login hata do aur search add karo.", "Login ki jagah search add karo.", "Login की जगह search जोड़ दो.",
    "Login beda. Search beku.", "Login नहीं चाहिए. Search चाहिए.", "We don’t need login anymore. Please include search."]){
    const pending=propose(initial,analyze(reply))
    assert.equal(pending.pending.changes.length,2,reply)
    const view=currentAnalysis(decide(pending,true))
    assert.deepEqual(view.checklist.map((t:{title:string})=>t.title.toLowerCase()),['website','search'],reply)
    for(const c of pending.pending.changes){
      const e=c.after.evidence.at(-1)
      assert.equal(reply.slice(e.start,e.end),e.quote)
    }
  }
})

test('conditional and tentative requests never trigger the conversational shortcuts',()=>{
  const original=createLedger(analyze('Build a website. Include login.'))
  for(const text of ['Maybe ditch login.', 'Can we scrap login?', 'Agar budget hai toh login hata do.', 'Shayad login nahi chahiye.', 'Leave out login if we run out of time.', 'If possible, swap login for search.']){
    assert.deepEqual(currentAnalysis(decide(propose(original,analyze(text)),true)).checklist,original.original.checklist,text)
  }
  for(const text of ['Hold off on login for now.', 'Login can wait until after launch.', 'Login baad mein.']){
    assert.equal(currentAnalysis(decide(propose(original,analyze(text)),true)).checklist.length,1,text)
  }
})

test('opposite directives cannot replace a commitment, even on approval and reload',()=>{
  const original=analyze('Build a website. Include login and online payments.')
  for(const reply of ['Remove login. Keep login.', 'Keep login. Drop login.', 'No online payments. Add online payments.',
    'Drop login and keep login.', 'Remove payments. Do not remove payments.', 'Move payments to phase 2. Keep online payments.']){
    const proposal=propose(createLedger(original),analyze(reply))
    assert.equal(proposal.pending.changes.length,1,reply)
    const change=proposal.pending.changes[0]
    assert.equal(change.kind,'clarification',reply)
    assert.ok(change.after.evidence.length>=3)
    const saved=JSON.parse(JSON.stringify(decide(proposal,true)))
    const view=currentAnalysis(saved)
    assert.deepEqual(view.checklist,original.checklist,reply)
    assert.equal(view.exclusions.length,0)
    assert.match(view.questions[0].question,/Which instruction/)
    const resolved=propose(saved,analyze(/login/i.test(reply)?'Remove login.':'Remove payments.'),view.questions[0].id)
    assert.equal(resolved.pending.resolvedQuestionId,view.questions[0].id)
    const updated=currentAnalysis(decide(resolved,true))
    assert.equal(updated.checklist.length,2)
    assert.doesNotMatch(updated.generatedBrief,/Conflicting instructions/)
  }
})

test('a conflicting feature stays open alongside unrelated additions and valid financial constraints',()=>{
  const original=analyze('Build a website. Include login. Budget is INR 50000.')
  const reply='Drop login. Keep login. Add search. Budget is INR 60000. Budget is INR 70000.'
  const approved=decide(propose(createLedger(original),analyze(reply)),true)
  const view=currentAnalysis(approved)
  assert.deepEqual(view.checklist.map((t:{title:string})=>t.title),['website','login','search'])
  assert.match(view.generatedBrief,/INR 50000/)
  assert.equal(view.requirements.filter((r:{protectedSubject?:string})=>r.protectedSubject).length,2)
})

test('replacement choices are separate and both quote the exact original directive',()=>{
  const ledger=createLedger(analyze('Build a website. Include online payments.'))
  for(const text of ['Replace online payments with a newsletter signup.', 'Swap payments for a newsletter signup.',
    'Use a newsletter signup instead of payments.', 'Switch from payments to a newsletter signup.']){
    const proposal=propose(ledger,analyze(text))
    const changes=proposal.pending.changes
    assert.equal(changes.length,2)
    assert.equal(changes[0].kind,'removal')
    assert.equal(changes[1].kind,'addition')
    for(const change of changes)assert.equal(change.after.evidence.at(-1).quote,text.slice(0,-1))
    assert.deepEqual(currentAnalysis(decide(proposal,true)).checklist.map((t:{title:string})=>t.title),['website','newsletter signup'])
    changes[0].declined=true
    const partial=decide(proposal,true)
    assert.equal(currentAnalysis(partial).checklist.length,3)
    assert.equal(propose(partial,analyze(text)).pending.changes.length,1)
    assert.deepEqual(currentAnalysis(decide(proposal,false)).checklist,ledger.original.checklist)
  }
  for(const text of ['Maybe replace payments with search.', 'Replace payments with a newsletter signup if possible.', 'Could we swap payments for search?', 'Replace payments with a custom widget.']){
    assert.deepEqual(currentAnalysis(decide(propose(ledger,analyze(text)),true)).checklist,ledger.original.checklist)
  }
})

test('launch-only exclusions and separate commands respect release boundaries',()=>{
  const ledger=createLedger(analyze('Build a website. Include online payments.'))
  for(const text of ['Actually, skip payments for launch.', 'Please leave out payments for the MVP.']){
    const proposal=propose(ledger,analyze(text))
    assert.equal(proposal.pending.changes[0].kind,'modification')
    const view=currentAnalysis(decide(proposal,true))
    assert.equal(view.checklist.length,1)
    assert.equal(view.exclusions[0].title,text.slice(0,-1))
  }
  const change=propose(ledger,analyze('Remove payments and add search.'))
  assert.equal(change.pending.changes.length,2)
})

test('combined removals allow individual decisions and retain the exact joint clause',()=>{
  const ledger=createLedger(analyze('Build a website. Include login and online payments.'))
  for (const reply of ['Remove login and payments.', 'No login or payments are required.', 'Please drop login and online payments.']) {
    const pending=propose(ledger,analyze(reply))
    assert.equal(pending.pending.changes.length,2)
    for (const change of pending.pending.changes) {
      assert.equal(change.kind,'removal')
      assert.equal(change.after.evidence.at(-1).quote,reply.slice(0,-1))
      assert.equal(change.after.evidence.length,2)
    }
    assert.equal(currentAnalysis(decide(pending,true)).checklist.length,1)
    pending.pending.changes[0].declined=true
    const partial=decide(pending,true)
    assert.deepEqual(currentAnalysis(partial).checklist.map((x:{title:string})=>x.title),['website','login'])
    const revisited=propose(partial,analyze(reply))
    assert.equal(revisited.pending.changes.length,1)
    assert.equal(currentAnalysis(decide(revisited,true)).checklist.length,1)
  }
  for (const text of ['Remove login or payments.', 'Maybe drop login and payments.', 'Remove login and payments if costs rise.']) {
    assert.equal(currentAnalysis(decide(propose(ledger,analyze(text)),true)).checklist.length,3)
  }
})

test('impossible deadlines stay open and do not replace a valid commitment',()=>{
  for (const text of ['Launch by 2027-02-29.', 'Deliver by February 30, 2028.', 'Deadline 31 April 2027.']) {
    const result=analyze(text)
    assert.match(result.questions[0]!.question,/valid calendar date/)
    const proposal=propose(createLedger(analyze('Launch by 2028-02-29.')),result)
    const approved=currentAnalysis(decide(proposal,true))
    assert.match(approved.generatedBrief,/2028-02-29/)
  }
  assert.equal(analyze('Launch by 2028-02-29.').requirements.find(r=>r.category==='Timeline')!.status,'CONFIRMED')
})

test('cross-message exclusion requires approval and preserves both source offsets',()=>{
  const original = analyze('Build a website. Include checkout.')
  const ledger = createLedger(original)
  const proposed = propose(ledger,analyze('No checkout.'))
  const change = proposed.pending.changes[0]
  assert.equal(change.kind,'removal')
  assert.equal(change.conflict,true)
  assert.equal(change.before.title.toLowerCase(),'checkout')
  assert.equal(currentAnalysis(proposed).checklist.length,2)
  const accepted = decide(proposed,true)
  const view = currentAnalysis(JSON.parse(JSON.stringify(accepted)))
  assert.equal(view.checklist.length,1)
  assert.equal(view.exclusions.length,1)
  assert.equal(view.exclusions[0].evidence.length,2)
  for (const evidence of view.exclusions[0].evidence) {
    assert.equal((evidence.sourceText ?? view.originalRequest).slice(evidence.start,evidence.end), evidence.quote)
  }
  assert.deepEqual(accepted.original,original)
  assert.equal(decide(accepted,true),accepted)
  assert.equal(propose(accepted,analyze('No checkout!')),accepted)
})

test('decision answer updates rankings only after approval',()=>{
  const ledger = createLedger(analyze('Build a website.'))
  const first = currentAnalysis(ledger)
  const budget = first.questions.find((q:{category:string})=>q.category==='Budget')
  const timeline = first.questions.find((q:{category:string})=>q.category==='Timeline')
  const proposed = propose(ledger,analyze('Budget is USD 5000.'),budget.id)
  assert.equal(proposed.pending.resolvedQuestionId,budget.id)
  const rejected = decide(proposed,false)
  assert.equal(rejected.history[0].status,'rejected')
  assert.deepEqual(currentAnalysis(rejected).questions,first.questions)
  const accepted = currentAnalysis(decide(proposed,true))
  assert.ok(!accepted.questions.some((q:{id:string})=>q.id===budget.id))
  assert.ok(accepted.questions.find((q:{id:string})=>q.id===timeline.id).priority < timeline.priority)
  assert.match(accepted.generatedBrief,/USD 5000/)
})

test('tentative and unrelated statements leave the selected decision open',()=>{
  const ledger = createLedger(analyze('Build a website.'))
  const question = currentAnalysis(ledger).questions.find((q:{category:string})=>q.category==='Budget')
  for (const text of ['Maybe USD 5000.', 'Add a contact form.', 'We have not decided.']) {
    const proposal = propose(ledger,analyze(text),question.id)
    assert.equal(proposal.pending.resolvedQuestionId,null)
    assert.ok(currentAnalysis(decide(proposal,true)).questions.some((q:{id:string})=>q.id===question.id))
  }
})

test('separate budgets are compared against the most recent approved evidence',()=>{
  let ledger = createLedger(analyze('Budget is USD 1000.'))
  for (const amount of [2000,3000]) {
    ledger = propose(ledger,analyze('Budget is USD '+amount+'.'))
    assert.equal(ledger.pending.changes[0].conflict,true)
    ledger = decide(ledger,true)
  }
  const view = currentAnalysis(ledger)
  const active = view.requirements.filter((r:{category:string})=>r.category==='Budget')
  assert.equal(active.length,1)
  assert.equal(active[0].evidence.length,3)
  assert.equal(view.originalRequest,'Budget is USD 1000.')
})


test('explicit removal and short targeted amounts retain exact cited text',()=>{
  let ledger = createLedger(analyze('Build a website. Include checkout.'))
  ledger = propose(ledger,analyze('Remove checkout.'))
  assert.equal(ledger.pending.changes[0].conflict,true)
  ledger = decide(ledger,true)
  const question = currentAnalysis(ledger).questions.find((q:{category:string})=>q.category==='Budget')
  ledger = propose(ledger,analyze('INR 20,000'),question.id)
  assert.equal(ledger.pending.resolvedQuestionId,question.id)
  assert.equal(ledger.pending.changes[0].after.evidence.at(-1).quote,'INR 20,000')
})

test('targeted clarification settles conflicting original budgets with both citations',()=>{
  const ledger = createLedger(analyze('Budget is USD 1000. Budget is USD 2000.'))
  const question = currentAnalysis(ledger).questions.find((q:{category:string})=>q.category==='Budget')
  const proposed = propose(ledger,analyze('Budget is USD 2000.'),question.id)
  assert.equal(proposed.pending.changes[0].conflict,true)
  assert.equal(proposed.pending.resolvedQuestionId,question.id)
  const budgets = currentAnalysis(decide(proposed,true)).requirements.filter((r:{category:string})=>r.category==='Budget')
  assert.equal(budgets.length,1)
  assert.equal(budgets[0].evidence.length,3)
})

test('confirmation of a tentative payment decision closes it; equivalent budgets corroborate',()=>{
  const ledger = createLedger(analyze('Maybe add online payments. Budget is INR 1,000.'))
  const payment = currentAnalysis(ledger).questions.find((q:{category:string})=>q.category==='Functional requirements')
  const proposal = propose(ledger,analyze('Include online payments. Budget: INR 1000.'),payment.id)
  assert.equal(proposal.pending.resolvedQuestionId,payment.id)
  assert.ok(proposal.pending.changes.every((c:{conflict:boolean})=>!c.conflict))
  assert.equal(currentAnalysis(decide(proposal,true)).questions.some((q:{id:string})=>q.id===payment.id),false)
})

test('a reviewer can reconsider a rejection and reverse a later approval',()=>{
  const start = createLedger(analyze('Build a website. Include online payments.'))
  const removal = analyze('Exclude online payments.')
  const rejected = decide(propose(start,removal),false)
  const accepted = decide(propose(rejected,removal),true)
  assert.equal(accepted.history.length,2)
  assert.equal(currentAnalysis(accepted).questions.length,start.original.questions.length)
  const restored = decide(propose(accepted,analyze('Include online payments.')),true)
  assert.ok(propose(restored,removal).pending)
})

test('explicit removal in a mixed reply keeps its own source and conditional requests stay open',()=>{
  const ledger = createLedger(analyze('Build a website. Include online payments.'))
  for (const reply of ['Please remove online payments.', 'We no longer need online payments.', 'Take online payments off the list.', 'Please drop online payments. Add a newsletter signup.']) {
    const proposal = propose(ledger,analyze(reply))
    const removal = proposal.pending.changes[0]
    assert.equal(removal.kind,'removal')
    const span = removal.after.evidence.at(-1)
    assert.equal(reply.slice(span.start,span.end),span.quote)
    if (reply.includes('newsletter')) assert.equal(proposal.pending.changes[1].kind,'addition')
  }
  const tentative = propose(ledger,analyze('Maybe remove online payments.'))
  assert.equal(currentAnalysis(decide(tentative,true)).checklist.length,2)
})

test('later phases retain both quotes and only leave the current checklist on approval',()=>{
  const initial = analyze('Build a website. Include online payments.')
  for(const text of ['Move online payments to phase 2.', 'Payments are for a future phase only.', 'Include online payments in phase two.',
    'Payments should wait until the next phase.', 'Online payments will be added in phase 2.',
    'Online payments: phase two only.', 'Payments are phase 2 only.', 'Include payments, but only in phase 2.']){
    const proposal = propose(createLedger(initial),analyze(text))
    const change = proposal.pending.changes[0]
    assert.equal(change.kind,'modification')
    assert.equal(change.conflict,true)
    assert.equal(change.after.evidence.length,2)
    assert.equal(currentAnalysis(decide(proposal,false)).checklist.length,2)
    const accepted = decide(proposal,true)
    assert.equal(currentAnalysis(accepted).checklist.length,1)
    assert.equal(currentAnalysis(accepted).exclusions[0].evidence[1].sourceText,text)
    const restored = decide(propose(accepted,analyze('Include online payments.')),true)
    assert.equal(currentAnalysis(restored).exclusions.length,0)
  }
  assert.equal(analyze('Include checkout in phase 2.').checklist.length,0)
  for (const ambiguous of ['Maybe move checkout to phase 2.', 'Should we move payments to phase 2?', 'Move them to phase 2.', 'Move payments to phase 1.']) {
    assert.equal(analyze(ambiguous).exclusions.length,0)
  }
})

test('a targeted page list records affected decisions and closes only the intended gap',()=>{
  const original = analyze('Build a website.')
  const target = original.questions.find(q=>q.category==='Project scope')!
  const proposal = propose(createLedger(original),analyze('Home, About and Contact.'),target.id)
  const accepted = decide(proposal,true)
  assert.deepEqual(accepted.history[0].changes[0].affected.sort(),['Acceptance criteria','Content owner','Navigation structure'])
  assert.equal(currentAnalysis(accepted).requirements.find((r:{id:string})=>'q-'+r.id===target.id),undefined)
  assert.match(currentAnalysis(accepted).generatedBrief,/Home, About and Contact/)
  const revision = propose(accepted,analyze('Pages: Home, Services and Contact.'))
  assert.equal(revision.pending.changes[0].kind,'modification')
  const updated = currentAnalysis(decide(revision,true))
  assert.doesNotMatch(updated.generatedBrief,/Home, About and Contact/)
  assert.match(updated.generatedBrief,/Home, Services and Contact/)
})
