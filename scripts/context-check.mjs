import {execFileSync} from 'node:child_process';
import {stripTypeScriptTypes} from 'node:module';
import {analyze} from '../lib/engine.ts';
import {createLedger,currentAnalysis} from '../public/revision.js';
import assert from 'node:assert/strict';
const additional=[
  ['Can you design a landing page for our school fundraiser? We already have the posters.',/budget/i],
  ['Create a single-page site for our music night. We need a quote.',/budget/i],
  ['A local florist needs an online store. Customers will order bouquets.',/provider|checkout/i],
  ['Build a website with a shopping cart and product catalog.',/provider|checkout/i],
  ['Build an online store. No checkout. Our staff handles orders offline.',/which provider/i,true],
  ['I need a clean brochure site for my legal practice.',/visual|style/i],
  ['Our website feels dated. We want a modern look and we need it soon.',/visual|style/i],
  ['We need a marketing website quickly. Photos are ready.',/date|milestone/i],
  ['Build an online store. Budget is USD 6000. Budget is USD 4000.',/budget/i],
  ['Build a landing page. Our budget is USD 900.',/budget range/i,true]
];
const baseline=process.argv.includes('--baseline');
let run=analyze;
if(baseline){
  const prior=execFileSync('git',['show','c14c6fa:lib/engine.ts'],{encoding:'utf8'});
  run=(await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(prior)).toString('base64'))).analyze;
}
const cases=process.argv.includes('--additional')?additional:[
  ['We need a landing page for a dental clinic. We can send the photos.',/budget/i],
  ['Create a campaign landing page for our theatre group by July 12.',/budget/i],
  ['Build a one-page website for our event.',/budget/i],
  ['Our pottery studio needs an online store for handmade mugs.',/payment|checkout/i],
  ['Please build an e-commerce website. We sell books.',/payment|checkout/i],
  ['Build an online store. No online payments. Customers pay on pickup.',/payment provider|are payments|which provider/i,true],
  ['Give our website a clean look. Launch soon.',/visual|style|design/i],
  ['We want a professional portfolio website for a photographer.',/visual|style|design/i],
  ['Design a modern online store. We need it ASAP.',/visual|style|design/i],
  ['A simple website for our dog rescue, please. We need it quickly.',/date|when|milestone/i],
  ['Build a website. We need it ASAP. The venue opens next month.',/date|when|milestone/i],
  ['Build a landing page. Budget is INR 30000.',/budget range/i,true],
  ['Please create an online store. Which checkout is best?',/payment|checkout/i],
  ['Design a clean landing page for a yoga studio.',/visual|style|design/i],
  ['Build a restaurant website. We have no page list yet.',/pages/i],
  ['Create a website. Include login. No login.',/login|conflict|which statement/i]
];
let hits=0;
for(const [input,pattern,absent] of cases){
  const result=run(input);
  const top=result.questions.slice(0,3);
  const pass=absent?!result.questions.some(q=>pattern.test(q.question)):top.some(q=>pattern.test(q.question));
  if(pass)hits++;else console.log('Miss',input,top.map(q=>q.question));
  if(!baseline && process.argv.includes('--check'))assert.deepEqual(currentAnalysis(createLedger(result)).questions.slice(0,3).map(q=>q.id),top.map(q=>q.id));
}
console.log('Developer scenarios passed',hits,'of',cases.length);
if(process.argv.includes('--check'))assert.equal(hits,cases.length);
