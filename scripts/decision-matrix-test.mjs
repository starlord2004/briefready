import {chromium} from 'playwright';
import {createApp} from '../server.ts';
import assert from 'node:assert/strict';
const server=createApp();
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const start=process.env.RELEASE_URL||'http://127.0.0.1:'+server.address().port+'/';
const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH});
const choices=['Approve','Decline','Request edits'];
try{
  for(const first of choices)for(const second of choices){
    const width=second==='Decline'?1440:390;
    const p=await browser.newPage({viewport:{width,height:844}});
    const errors=[];
    p.setDefaultTimeout(30000);
    p.on('pageerror',e=>errors.push(e.message));
    await p.goto(start);
    await p.click('#estimate-demo');
    await p.click('#plan-rules summary');
    await p.selectOption('#plan-requires1','0');
    await p.selectOption('#plan-priority0','required');
    const [c]=await Promise.all([p.waitForEvent('popup'),p.click('#priced-preview')]);
    c.on('pageerror',e=>errors.push(e.message));
    await c.locator('fieldset').first().getByLabel(first).check();
    await c.locator('fieldset').last().getByLabel(second).check();
    const remove=first==='Approve',add=second==='Approve';
    const total=remove?(add?'₹9,000':'₹5,000'):(add?'₹6,000':'₹0');
    assert.ok((await c.innerText('#selected-price')).includes(total));
    await c.fill('#reviewer','QA');
    if([first,second].includes('Request edits')){
      await c.check('#confirm-decisions');
      await c.click('#finish-review');
      assert.ok(await c.isVisible('#client-form'));
    }
    await c.fill('#feedback','Check wording before starting');
    await c.check('#confirm-decisions');
    await c.click('#finish-review');
    await c.getByText('Return to workspace tab',{exact:true}).click();
    await c.getByText(/Response received/).waitFor();
    await p.bringToFront();
    await p.getByText('Check response',{exact:true}).click();
    await p.locator('#scope-price .response-summary').waitFor();
    assert.match(await p.innerText('#scope-price'),/Check wording/);
    assert.ok((await p.innerText('#order-total')).includes(total));
    if(!remove&&add){
      assert.ok(await p.isDisabled('#tour-apply'));
      assert.ok(await p.isDisabled('#approve-reply'));
      assert.match(await p.innerText('#scope-price'),/prerequisite/);
      await p.check('#accept-exception');
      assert.ok(await p.isEnabled('#tour-apply'));
    }
    await p.click(remove||add?'#tour-apply':'#tour-record');
    const scope=await p.innerText('#checklist');
    assert.equal(/payments/i.test(scope),!remove);
    assert.equal(/newsletter/i.test(scope),add);
    const history=await p.innerText('#revision-history');
    assert.ok(history.includes(total));
    if(!remove&&add)assert.match(history,/Owner accepted exceptions/);
    assert.deepEqual(errors,[]);
    console.log(first,second,total,'passed');
    await c.close();await p.close();
  }
}finally{await browser.close();server.closeAllConnections();server.close();}
