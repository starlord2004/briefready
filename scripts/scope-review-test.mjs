import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch(process.env.BROWSER_PATH?{executablePath:process.env.BROWSER_PATH}:{});
const start=process.env.RELEASE_URL || new URL('../Start.html',import.meta.url).href;
const examples=[
  ['Include login.','Remove login. Keep login.','login','conflict'],
  ['Include online payments.','No online payments. Add online payments.','online payments','conflict'],
  ['Include online payments.','Replace online payments with a newsletter signup.','newsletter signup','swap'],
  ['Include online payments.','Actually, skip payments for launch.','skip payments for launch','delay'],
  ['Include checkout.','Move checkout to phase 2.','phase 2','delay'],
  ['Include login.','Remove login. Add a booking form.','booking form','swap'],
  ['Budget is INR 50000.','Budget is INR 60000. Budget is INR 70000.','INR 50000','conflict'],
  ['Launch by 2027-04-10.','Launch by 2027-02-30.','2027-04-10','invalid'],
  ['Include search.','Retain search. Drop search. Add CSV export.','search','mixed'],
  ['Include login.','Use a booking form instead of login.','booking form','swap'],
  ['Include online payments.','Maybe swap payments for search.','online payments','tentative'],
  ['Include login.','Remove login and add search.','search','swap']
];
async function trial([original,reply,expected,kind],width){
  const page=await browser.newPage({viewport:{width,height:844}});
  page.setDefaultTimeout(18000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  try{
    await page.goto(start);
    await page.locator('#client-text').fill('Build a website. '+original);
    await page.getByRole('button',{name:'Build my brief'}).click();
    await page.locator('#brief').waitFor();
    await page.getByRole('button',{name:'Review priority questions'}).click();
    assert.equal(await page.evaluate(()=>document.activeElement.id),'client-questions');
    const old=await page.locator('#checklist').innerText();
    const completed=page.locator('#checklist input').last();
    await completed.check();
    await page.locator('#review-shortcut').click();
    await page.locator('#reply').fill(reply);
    await page.locator('#preview-reply').click();
    const approve=page.locator('#approve-reply');
    await approve.waitFor();
    assert.equal(await page.locator('#checklist').innerText(),old);
    if(kind==='conflict'||kind==='mixed'){
      assert.match(await page.locator('#impact-preview').innerText(),/Conflicting instructions/);
      assert.ok(await page.locator('#revision-changes button').count()>=3);
      if(kind==='conflict')assert.equal(await approve.innerText(),'Save for clarification');
    }
    if(kind==='swap'){
      assert.equal(await page.locator('#scope-choices input').count(),2);
      assert.match(await page.locator('#impact-preview').innerText(),/Remove completed work/);
      await page.locator('#scope-choices input').first().uncheck();
      assert.doesNotMatch(await page.locator('#impact-preview').innerText(),/Remove completed work/);
      await page.locator('#scope-choices input').first().check();
    }
    await approve.click();
    await page.reload();
    await page.locator('#brief').waitFor();
    const draft=await page.locator('#brief').inputValue();
    const tasks=await page.locator('#checklist').innerText();
    assert.ok(draft.includes(expected),reply);
    if(kind==='conflict'||kind==='invalid'||kind==='tentative'){
      assert.equal(tasks,old);
      assert.equal(await completed.isChecked(),true);
    }
    if(kind==='delay')assert.equal(await page.locator('#checklist input').count(),1);
    if(kind==='swap'){
      assert.ok(tasks.includes(expected));
      assert.doesNotMatch(tasks,/online payments|login/i);
    }
    if(kind==='mixed')assert.match(tasks,/search[\s\S]*CSV export/i);
    if(kind==='conflict' && original.startsWith('Include')){
      await page.locator('#questions .answer-question').first().click();
      await page.locator('#reply').fill('Remove '+expected+'.');
      await page.locator('#preview-reply').click();
      await approve.click();
      assert.equal(await page.locator('#checklist input').count(),1);
      assert.doesNotMatch(await page.locator('#brief').inputValue(),/Conflicting instructions/);
    }
    assert.deepEqual(errors,[]);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    console.log(width,reply,'passed');
  }finally{await page.close();}
}
try{
  for(let i=0;i<examples.length;i+=3){
    await Promise.all(examples.slice(i,i+3).map((example,j)=>trial(example,(i+j)%2?1440:390)));
  }
}finally{await browser.close();}
