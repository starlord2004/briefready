import test from 'node:test'
import assert from 'node:assert/strict'
// @ts-expect-error Shared browser module
import {units,calculate,orderText,budgetPlan} from '../public/order.js'
const order={currency:'INR',rate:100000,qa:200,capacity:800,date:'2028-02-28',number:'CO-123456789ABC'}
const items=[{index:0,quote:'Remove payments',label:'Remove payments',hours:300},{index:1,quote:'Add search',label:'Add search',hours:400}]
test('priority optimization respects prerequisites, daily capacity and hard requirements',()=>{
  const choices=[{...items[0]!,completed:true},items[1]!]
  assert.deepEqual(budgetPlan(order,choices,700000,{priority:['high']}).included,[0])
  assert.deepEqual(budgetPlan(order,choices,900000,{days:'1'}).included,[1])
  assert.deepEqual(budgetPlan(order,choices,700000,{requires:['','0']}).included,[0])
  assert.match(budgetPlan(order,choices,700000,{priority:['','required'],requires:['','0']}).issue,/Required/)
  assert.match(budgetPlan(order,choices,700000,{requires:['1','0']}).issue,/Circular/)
  assert.match(budgetPlan(order,[choices[1]],700000,{requires:['','0']}).issue,/deselected/)
  assert.match(budgetPlan(order,choices,700000,{days:'1.5'}).issue,/whole number/)
  assert.equal(budgetPlan(order,choices,900000,{days:'0'}).plan.count,0)
})
test('compares combinations instead of taking a single expensive high priority change',()=>{
  const options=[700,300,300].map((hours,index)=>({...items[0],index,hours}))
  assert.deepEqual(budgetPlan(order,options,900000,{priority:['high','high','high']}).included,[1,2])
  const large=Array.from({length:17},(_,index)=>({...items[0],index}))
  assert.match(budgetPlan(order,large,900000).issue,/16/)
})
test('budget protects completed work and charges shared testing only once',()=>{
  const choices=[{...items[0]!,completed:true},items[1]!]
  const result=budgetPlan(order,choices,700000)
  assert.deepEqual(result.included,[1])
  assert.equal(result.over,200000)
  assert.equal(result.balance,100000)
  assert.equal(result.plan.days,1)
  assert.equal(budgetPlan(order,choices,900000).balance,0)
  assert.deepEqual(budgetPlan(order,choices,499999).included,[])
  assert.equal(budgetPlan(order,choices,0).plan.qa,0)
  assert.equal(budgetPlan({...order,rate:0},choices,0).plan.count,2)
  assert.throws(()=>budgetPlan(order,choices,-1))
})
test('two changes share one testing allowance and roll over leap days',()=>{
  assert.deepEqual(calculate(order,items),{amount:900000,hours:900,days:2,date:'2028-03-01',qa:200,count:2})
  assert.deepEqual(calculate(order,items,['Decline','Approve']),{amount:600000,hours:600,days:1,date:'2028-02-29',qa:200,count:1})
  assert.deepEqual(calculate(order,items,['Decline','Request edits']),{amount:0,hours:0,days:0,date:order.date,qa:0,count:0})
  assert.match(orderText({order,items,title:'Bakery'},['Decline','Approve'],'Draft'),/Excluded from total/)
})
test('exact hundredths and rounding per line handle free work and fractional rates',()=>{
  assert.equal(units('0.05',100),5)
  assert.equal(units('999.9',1000),99990)
  assert.equal(calculate({...order,rate:0},items).amount,0)
  assert.equal(calculate({...order,qa:0,rate:101},items.map(x=>({...x,hours:50}))).amount,102)
})
test('incomplete and out-of-range prices and dates cannot produce an order',()=>{
  for(const invalid of ['-1','', '1.234','NaN','1e3','1001','Infinity'])assert.equal(units(invalid,1000),null)
  for(const patch of [{currency:'ABC'},{date:'2027-02-29'},{capacity:0},{rate:-3},{qa:null}])assert.throws(()=>calculate({...order,...patch},items))
  assert.throws(()=>calculate(order,[]))
  assert.throws(()=>calculate(order,[items[0],items[0]]))
  assert.throws(()=>calculate(order,[{...items[0],open:true}]))
})
