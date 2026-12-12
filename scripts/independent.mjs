import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

const digest = value => createHash('sha256').update(value).digest('hex');
export function loadReviews(paths) {
  const file = readFileSync(new URL('../docs/review-v1.json',import.meta.url));
  const {requests,events,blockers} = JSON.parse(file);
  assert.equal(requests.length,50);
  assert.equal(events.length,20);
  assert.ok(paths.length===1 || paths.length===2,'Provide one complete file or both group A and group B.');
  const answers = new Map(), reviewers = new Set(), hashes = [];
  for (const path of paths) {
    const raw = readFileSync(path);
    const data = JSON.parse(raw);
    assert.equal(data.version,1);
    assert.equal(data.attested,true,'Missing reviewer attestation');
    assert.match(data.code,/^[a-zA-Z0-9-]{3,24}$/);
    assert.ok(!reviewers.has(data.code.toLowerCase()),'Duplicate reviewer code');
    reviewers.add(data.code.toLowerCase());
    assert.ok(paths.length===1 ? data.part==='all' : ['A','B'].includes(data.part),'Incomplete or overlapping group');
    const size = data.part==='all'?70:35;
    assert.equal(data.index,size);
    assert.equal(Object.keys(data.answers).length,size);
    assert.ok(Date.parse(data.completedAt)>=Date.parse(data.startedAt));
    for(const [id,row] of Object.entries(data.answers)){
      assert.match(id,/^[RE](0|[1-9]\d?)$/);
      const n=Number(id.slice(1));
      assert.ok(!answers.has(id),'Duplicate response '+id);
      if(data.part!=='all') assert.equal(data.part,n%2?'B':'A');
      if(id.startsWith('R')){
        assert.ok(n<50 && Array.isArray(row.labels) && blockers.includes(row.blocker));
        assert.equal(new Set(row.labels).size,row.labels.length);
        for(const label of row.labels) assert.ok(typeof label==='string' && label.trim() && requests[n].toLowerCase().includes(label));
        if(row.blocker==='Other') assert.ok(typeof row.other==='string' && row.other.trim());
      }else assert.ok(n<20 && ['addition','removal','modification','unclear'].includes(row.operation));
      answers.set(id,row);
    }
    hashes.push({part:data.part,sha256:digest(raw)});
  }
  assert.equal(answers.size,70);
  return {
    synthetic:[...reviewers].some(code=>code.startsWith('qa-')),
    provenance:{method:'Blind review v1. Self-attested independence. Verify provenance separately.',casesSha256:digest(file),files:hashes},
    requests:requests.map((text,i)=>{
      const {labels,blocker}=answers.get('R'+i);
      return [text,labels,blocker==='None'?null:blocker];
    }),
    events:events.map(([text,reply],i)=>[text,reply,answers.get('E'+i).operation])
  };
}

// Use the specific decision that generated the question, never a downstream dependency.
export function addresses(result,question,blocker) {
  if(blocker==='Other') return false;
  const primary=result.requirements.find(r=>r.id===question.relatedRequirementIds?.[0] || question.id==='q-'+r.id);
  return primary?.title===blocker ||
    (blocker==='Delivery deadline' && question.category==='Timeline') ||
    (blocker==='Budget limit' && question.category==='Budget');
}
