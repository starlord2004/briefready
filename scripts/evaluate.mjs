import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import assert from 'node:assert/strict';
import {loadReviews,addresses} from './independent.mjs';
import {analyze} from '../lib/engine.ts';
import {createLedger,propose,decide,currentAnalysis} from '../public/revision.js';

const baseline = execFileSync('git',['show','b962ce7:lib/engine.ts'],{encoding:'utf8'});
const source = Buffer.from(stripTypeScriptTypes(baseline)).toString('base64');
const round2 = await import('data:text/javascript;base64,'+source);
const blind = process.argv[2]==='--blind';
const suite = blind ? loadReviews(process.argv.slice(3)) : JSON.parse(readFileSync(process.argv[2] || new URL('./review-cases.json',import.meta.url),'utf8'));
if(blind) {
  assert.equal(execFileSync('git',['status','--porcelain','--','lib','public/revision.js','scripts/independent.mjs','scripts/evaluate.mjs','docs/review-v1.json','docs/review.js','docs/review.html'],{encoding:'utf8'}).trim(),'','Use a clean, frozen release for a blind evaluation.');
  assert.ok(!suite.synthetic,'Automated QA files cannot be used as independent reviews.');
}
const {requests,events} = suite;
assert.equal(new Set(requests.map(row=>row[0])).size,requests.length);
const percent = (n,d) => d ? Math.round(1000*n/d)/10 : null;

function evaluate(engine) {
  let predicted=0, expected=0, matched=0, valid=0, records=0, hits=0, blockers=0;
  const misses=[];
  for (const [input,labels,criticalCategory] of requests) {
    const result=engine(input);
    const actual=result.checklist.map(item=>item.title.toLowerCase());
    const overlap=new Set(actual.filter(value=>labels.includes(value))).size;
    expected+=labels.length;
    predicted+=actual.length;
    matched+=overlap;
    for (const item of result.requirements.filter(r=>r.status==='CONFIRMED')) {
      records++;
      if (item.evidence.length && item.evidence.every(e=>e.start>=0 && e.end<=input.length &&
          e.end>e.start && input.slice(e.start,e.end)===e.quote)) valid++;
    }
    const hit=!criticalCategory || result.questions.slice(0,3).some(q=>blind?addresses(result,q,criticalCategory):q.category===criticalCategory);
    if (criticalCategory) {
      blockers++;
      if (hit) hits++;
    }
    if (overlap!==labels.length || overlap!==actual.length || !hit) misses.push({input,labels,actual,criticalCategory,hit,
      ...(blind?{topQuestions:result.questions.slice(0,3).map(q=>q.question)}:{})});
  }
  return {expected,predicted,matched,unsupported:predicted-matched,precision:percent(matched,predicted),
    recall:percent(matched,expected),valid,records,spanValidity:percent(valid,records),hits,blockers,topThree:percent(hits,blockers),misses};
}

let correct=0, retained=0;
const errors=[];
for (const [input,reply,label] of events) {
  const before=analyze(input);
  const proposal=propose(createLedger(before),analyze(reply));
  const changes=proposal.pending?.changes ?? [];
  const actual=changes.map(c=>blind && c.after.status!=='CONFIRMED'?'unclear':c.kind);
  if (actual.length===1 && actual[0]===label) correct++;
  else errors.push({input,reply,label,actual});
  const reviewed=JSON.parse(JSON.stringify(decide(proposal,true)));
  const output=currentAnalysis(reviewed);
  if (changes.length && JSON.stringify(reviewed.original)===JSON.stringify(before) &&
    output.originalRequest===input && changes.every(c=>c.after.evidence.every(e=>
      (e.sourceText ?? input).slice(e.start,e.end)===e.quote))) retained++;
}
const round3=evaluate(analyze);
const targets={
  blockerCoverage90:round3.blockers?10*round3.hits>=9*round3.blockers:null,
  revisionAccuracy90:10*correct>=9*events.length,
  sourcePreservedEveryTime:retained===events.length
};
console.log(JSON.stringify({labels:suite.provenance,...(blind?{commit:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),targets}:{}),count:requests.length,round2:evaluate(round2.analyze),
  round3,events:events.length,correct,accuracy:percent(correct,events.length),retained,errors},null,2));
