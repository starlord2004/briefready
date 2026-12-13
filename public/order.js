// All money is stored in minor units, effort in hundredths of an hour.
export function units(input,max){
  const raw=String(input).trim();
  if(!/^\d{1,7}(?:\.\d{1,2})?$/.test(raw))return null;
  const [whole,fraction='']=raw.split('.');
  const value=Number(whole)*100+Number(fraction.padEnd(2,'0'));
  return value<=max*100?value:null;
}
export function money(currency,value){
  return new Intl.NumberFormat(currency==='INR'?'en-IN':'en-US',{style:'currency',currency,minimumFractionDigits:value%100?2:0}).format(value/100);
}
export function cost(rate,hours){return Math.floor((rate*hours+50)/100);}
export function calculate(order,items,votes){
  const valid=(n,limit)=>Number.isSafeInteger(n)&&n>=0&&n<=limit;
  if(!order || !/^CO-[A-F0-9]{12}$/.test(order.number) || !['INR','USD','EUR','GBP'].includes(order.currency) ||
    !valid(order.rate,100000000)||!valid(order.qa,100000)||!valid(order.capacity,2400)||order.capacity<100 ||
    typeof order.date!=='string'||(order.date && (!/^(?:19|20|21)\d\d-\d\d-\d\d$/.test(order.date)||
    !Number.isFinite(Date.parse(order.date))||new Date(order.date).toISOString().slice(0,10)!==order.date))||
    !items.length || items.length>100 || items.some(item=>item.open||!valid(item.hours,100000)||typeof item.quote!=='string'||
      !item.quote.trim() || !valid(item.index,12000))||new Set(items.map(i=>i.index)).size!==items.length)
    throw Error('Check the hours, rate, delivery date and selected changes.');
  const accepted=items.filter((item,i)=>!votes||votes[i]==='Approve');
  const qa=accepted.length?order.qa:0;
  const hours=accepted.reduce((n,item)=>n+item.hours,qa);
  const amount=accepted.reduce((n,item)=>n+cost(order.rate,item.hours),cost(order.rate,qa));
  const days=Math.ceil(hours/order.capacity);
  const date=order.date?new Date(Date.parse(order.date)+days*86400000).toISOString().slice(0,10):'';
  return {hours,amount,days,date,qa,count:accepted.length};
}
// Enumerate subsets only for small quotes. Never silently drop a prerequisite.
export function budgetPlan(order,items,limit,{priority=[],requires=[],days=''}={}){
  const full=calculate(order,items);
  if(!Number.isSafeInteger(limit)||limit<0)throw Error('Enter a valid budget.');
  const over=Math.max(0,full.amount-limit);
  if(items.length>16)return {over,issue:'Select up to 16 changes for comparison.'};
  if(days!==''&&!/^\d{1,4}$/.test(String(days)))return {over,issue:'Enter a whole number of extra days from 0 to 9999.'};
  const maxHours=days===''?Infinity:Number(days)*order.capacity;
  const late=full.hours>maxHours;
  const lines=items.map(item=>{
    const dep=requires[item.index];
    return {item,price:cost(order.rate,item.hours),rank:priority[item.index],
      dependency:dep==null||dep===''?null:items.findIndex(other=>other.index===Number(dep))};
  });
  let required=0;
  for(const [i,line] of lines.entries()){
    if(line.rank==='required')required|=1<<i;
    const seen=new Set();
    for(let j=i;j!==null;j=lines[j].dependency){
      if(j<0)return {over,issue:'A prerequisite is deselected. Reselect it or change the dependency.'};
      if(seen.has(j))return {over,issue:'Circular dependency. Change one of the prerequisites.'};
      seen.add(j);
    }
  }
  let best=null;
  for(let mask=1;mask<1<<lines.length;mask++){
    if((mask&required)!==required)continue;
    let amount=cost(order.rate,order.qa),hours=order.qa,high=0,fresh=0,count=0,valid=true;
    for(let i=0;i<lines.length;i++){
      if(!(mask&(1<<i)))continue;
      const {item,price,rank,dependency}=lines[i];
      if(dependency!==null&&!(mask&(1<<dependency))){valid=false;break;}
      amount+=price;hours+=item.hours;
      if(amount>limit||hours>maxHours){valid=false;break;}
      if(rank==='high')high++;
      if(!item.completed)fresh++;
      count++;
    }
    if(!valid)continue;
    const score=[high,fresh,count,-amount,-hours];
    const diff=best?score.findIndex((v,i)=>v!==best.score[i]):-1;
    if(!best||(diff>=0&&score[diff]>best.score[diff]))best={score,mask};
  }
  const included=items.filter((_,i)=>best?.mask&(1<<i)).map(item=>item.index);
  const votes=items.map(item=>included.includes(item.index)?'Approve':'Decline');
  const plan=calculate(order,items,votes);
  return {included,plan,balance:limit-plan.amount,over,late,issue:!best&&required?'Required work cannot fit. Adjust the limits or priorities.':''};
}
export function totals(order,items,votes){
  const t=calculate(order,items,votes);
  return money(order.currency,t.amount)+' · '+t.hours/100+' h · +'+t.days+' calendar day'+(t.days===1?'':'s')+
    (t.date?' · '+order.date+' → '+t.date:'');
}
export function linePrice(order,hours){
  return hours/100+' h · '+money(order.currency,cost(order.rate,hours));
}
export function orderText(offer,votes,status,reviewer){
  const {order,items}=offer;
  const t=calculate(order,items,votes);
  return ['CHANGE ORDER   /   '+order.number,offer.title,status,'',
    'Estimate   '+money(order.currency,order.rate)+'/h   ·   '+order.capacity/100+' h per calendar day',
    ...items.flatMap((item,i)=>['', (votes?.[i]||'Proposed')+'   /   '+item.label,
      '“'+item.quote+'”',...(item.completed?['Previously completed work']:[]),
      (votes && votes[i]!=='Approve'?'Excluded from total   ·   ':'')+linePrice(order,item.hours)]),
    '', 'Shared testing   '+linePrice(order,t.qa),
    'Additional scope   '+totals(order,items,votes),
    ...(reviewer?['', 'Client response   '+reviewer.name+'   ·   '+reviewer.at,
      reviewer.verified?'Review code verified':'Self-reported identity',reviewer.comment]:[]),
    '', 'Estimates only. Testing applies once if any item is accepted. Costs are rounded per line. Delivery assumes consecutive calendar days.'].join('\n');
}
export function downloadOrder(offer,votes,status,reviewer){
  const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const {order,items}=offer;
  const total=calculate(order,items,votes);
  const rows=items.map((item,i)=>{
    const skip=votes && votes[i]!=='Approve';
    return '<article><div><small>'+escape(votes?.[i]||'Proposed')+(item.completed?' · Previously completed work':'')+'</small>'+
      '<h3>'+escape(item.label)+'</h3><q>'+escape(item.quote)+'</q></div><aside>'+linePrice(order,item.hours)+
      (skip?'<small>Excluded from total</small>':'')+'</aside></article>';
  }).join('');
  const html='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+
    '<title>'+order.number+'</title><style>@page{margin:17mm}body{max-width:740px;margin:5% auto;padding:0 5%;color:#173f37;font:16px/1.5 system-ui;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}header,article{display:flex;justify-content:space-between;gap:1em;flex-wrap:wrap;border-bottom:1px solid #b9c8bd;padding:1em 0;break-inside:avoid}header{font-weight:bold;border-color:#173f37}article div{flex:1 1 54%}aside{font-weight:600}small{display:block;color:#883b22}h1{font:2.3em Georgia;margin:.7em 0 .2em}h2{font:1.6em Georgia}h3{margin:.2em 0}q{color:#426459}section{break-inside:avoid}footer{margin-top:2em;border-top:1px solid;padding-top:1em;font-size:90%}@media print{body{margin:0;padding:0;font-size:10.5pt}}</style>'+
    '<header>BriefReady <span>Change order &nbsp; / &nbsp; '+order.number+'</span></header><h1>'+escape(offer.title)+'</h1><small>'+escape(status)+'</small>'+
    '<p>'+money(order.currency,order.rate)+' per hour · '+order.capacity/100+' hours per calendar day</p>'+rows+
    '<section><article>Shared testing<aside>'+linePrice(order,total.qa)+'</aside></article><h2>'+totals(order,items,votes)+'</h2></section>'+
    (reviewer?'<section><h3>Client response</h3>'+escape(reviewer.name)+' · '+escape(reviewer.at)+'<small>'+(reviewer.verified?'Review code verified':'Self-reported identity')+'</small><p>'+escape(reviewer.comment)+'</p></section>':'')+
    '<footer>Estimated additional work. Testing applies once for accepted changes. Fees are rounded per line. Dates assume consecutive calendar days. This document is not an invoice.</footer></html>';
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}));
  link.download=offer.order.number+'.html';
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
